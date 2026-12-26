create table profiles(id uuid primary key references auth.users on delete cascade, name text not null default '', role text not null default 'student' check(role in('student','instructor','admin')));
create table courses(id uuid primary key default gen_random_uuid(), title text not null, level int not null check(level between 1 and 5), description text not null default '', published boolean not null default false, author_id uuid not null default auth.uid() references profiles);
create table modules(id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade, title text not null, position int not null default 1);
create table lessons(id uuid primary key default gen_random_uuid(), module_id uuid not null references modules on delete cascade, title text not null, content text not null default '', video_url text, estimated_minutes int not null default 15, position int not null default 1);
create table questions(id uuid primary key default gen_random_uuid(), lesson_id uuid not null references lessons on delete cascade, prompt text not null, options jsonb not null, answer int not null, explanation text not null default '');
create table enrollments(user_id uuid default auth.uid() references profiles on delete cascade, course_id uuid references courses on delete cascade, primary key(user_id,course_id));
create table completions(user_id uuid default auth.uid() references profiles on delete cascade, lesson_id uuid references lessons on delete cascade, primary key(user_id,lesson_id));
create table attempts(id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, lesson_id uuid not null references lessons on delete cascade, score int not null, total int not null, created_at timestamptz not null default now());

create function new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,name) values(new.id,coalesce(new.raw_user_meta_data->>'name','')); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

create function is_staff() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and role in('instructor','admin')) $$;
create function owns_course(c uuid) returns boolean language sql stable security definer set search_path=public as
$$ select is_staff() and exists(select 1 from courses where id=c and (author_id=auth.uid() or exists(select 1 from profiles where id=auth.uid() and role='admin'))) $$;
create function enrolled(c uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from enrollments where course_id=c and user_id=auth.uid()) $$;
create function module_course(m uuid) returns uuid language sql stable security definer set search_path=public as
$$ select course_id from modules where id=m $$;
create function lesson_course(l uuid) returns uuid language sql stable security definer set search_path=public as
$$ select m.course_id from lessons x join modules m on m.id=x.module_id where x.id=l $$;

alter table profiles enable row level security;
alter table courses enable row level security;
alter table modules enable row level security;
alter table lessons enable row level security;
alter table questions enable row level security;
alter table enrollments enable row level security;
alter table completions enable row level security;
alter table attempts enable row level security;

create policy p_read on profiles for select using(id=auth.uid());
create policy c_read on courses for select using(published or author_id=auth.uid() or owns_course(id));
create policy c_add on courses for insert with check(is_staff() and author_id=auth.uid());
create policy c_edit on courses for update using(owns_course(id)) with check(owns_course(id));
create policy m_read on modules for select using(exists(select 1 from courses c where c.id=course_id));
create policy m_write on modules for all using(owns_course(course_id)) with check(owns_course(course_id));
create policy l_read on lessons for select using(enrolled(module_course(module_id)) or owns_course(module_course(module_id)));
create policy l_write on lessons for all using(owns_course(module_course(module_id))) with check(owns_course(module_course(module_id)));
-- answers are readable only by the course owner; students use get_quiz()
create policy q_write on questions for all using(owns_course(lesson_course(lesson_id))) with check(owns_course(lesson_course(lesson_id)));
create policy e_read on enrollments for select using(user_id=auth.uid() or owns_course(course_id));
create policy e_add on enrollments for insert with check(user_id=auth.uid() and exists(select 1 from courses c where c.id=course_id and c.published));
create policy d_read on completions for select using(user_id=auth.uid());
create policy d_add on completions for insert with check(user_id=auth.uid() and enrolled(lesson_course(lesson_id)));
create policy a_read on attempts for select using(user_id=auth.uid() or owns_course(lesson_course(lesson_id)));

create function get_quiz(p_lesson uuid) returns table(id uuid,prompt text,options jsonb) language sql stable security definer set search_path=public as
$$ select q.id,q.prompt,q.options from questions q where q.lesson_id=p_lesson and (enrolled(lesson_course(p_lesson)) or owns_course(lesson_course(p_lesson))) order by q.id $$;

create function submit_quiz(p_lesson uuid,p_answers jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare s int; t int; f jsonb;
begin
  if not coalesce(enrolled(lesson_course(p_lesson)),false) then raise exception 'Not enrolled'; end if;
  select count(*) filter(where p_answers->>id::text=answer::text), count(*),
    jsonb_agg(jsonb_build_object('prompt',prompt,'correct',coalesce(p_answers->>id::text=answer::text,false),'explanation',explanation) order by id)
  into s,t,f from questions where lesson_id=p_lesson;
  if t=0 then raise exception 'No quiz'; end if;
  insert into attempts(user_id,lesson_id,score,total) values(auth.uid(),p_lesson,s,t);
  return jsonb_build_object('score',s,'total',t,'feedback',f);
end $$;
