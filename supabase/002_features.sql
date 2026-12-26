create table videos(id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade, title text not null, url text not null check(url like 'https://%'));
create table live_classes(id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade, title text not null, starts_at timestamptz not null, join_url text not null check(join_url like 'https://%'));
create table exams(id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade, title text not null, minutes int not null default 30 check(minutes between 1 and 180), pass_mark int not null default 60 check(pass_mark between 1 and 100));
create table exam_keys(exam_id uuid primary key references exams on delete cascade, questions jsonb not null default '[]');
create table exam_attempts(id uuid primary key default gen_random_uuid(), exam_id uuid not null references exams on delete cascade, user_id uuid not null references profiles on delete cascade, started_at timestamptz not null default now(), submitted_at timestamptz, score int);
create table certificates(code uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, course_id uuid not null references courses on delete cascade, issued_at timestamptz not null default now(), unique(user_id,course_id));
create table audit_logs(id bigint generated always as identity primary key, user_id uuid, event text not null, created_at timestamptz not null default now());
create function is_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from profiles where id=auth.uid() and role='admin') $$;
do $$ declare t text; begin
  foreach t in array array['videos','live_classes','exams'] loop
    execute format('alter table %I enable row level security',t);
    execute format('create policy r on %I for select using(enrolled(course_id) or owns_course(course_id))',t);
    execute format('create policy w on %I for all using(owns_course(course_id)) with check(owns_course(course_id))',t);
  end loop;
end $$;
alter table exam_keys enable row level security;
alter table exam_attempts enable row level security;
alter table certificates enable row level security;
alter table audit_logs enable row level security;
create policy w on exam_keys for all using(owns_course((select course_id from exams where id=exam_id))) with check(owns_course((select course_id from exams where id=exam_id)));
create policy r on exam_attempts for select using(user_id=auth.uid() or owns_course((select course_id from exams where id=exam_id)));
create policy r on certificates for select using(user_id=auth.uid());
create policy r on audit_logs for select using(is_admin());

create function start_exam(p_exam uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare e exams; a exam_attempts; q jsonb;
begin
  select * into e from exams where id=p_exam;
  if not coalesce(enrolled(e.course_id),false) then raise exception 'Not enrolled'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text||p_exam::text));
  select jsonb_agg(jsonb_build_object('prompt',x->'prompt','options',x->'options') order by n) into q
    from exam_keys k, jsonb_array_elements(k.questions) with ordinality as t(x,n) where k.exam_id=p_exam;
  if q is null then raise exception 'Exam has no questions'; end if;
  select * into a from exam_attempts where exam_id=p_exam and user_id=auth.uid() and submitted_at is null and started_at+make_interval(mins=>e.minutes)>now();
  if a.id is null then
    if (select count(*) from exam_attempts where exam_id=p_exam and user_id=auth.uid())>=3 then raise exception 'No attempts left'; end if;
    insert into exam_attempts(exam_id,user_id) values(p_exam,auth.uid()) returning * into a;
  end if;
  return jsonb_build_object('attempt',a.id,'deadline',a.started_at+make_interval(mins=>e.minutes),'questions',q);
end $$;

create function submit_exam(p_attempt uuid,p_answers jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare a exam_attempts; e exams; pct int;
begin
  select * into a from exam_attempts where id=p_attempt and user_id=auth.uid() and submitted_at is null for update;
  if a.id is null then raise exception 'No open attempt'; end if;
  select * into e from exams where id=a.exam_id;
  if now()>a.started_at+make_interval(mins=>e.minutes,secs=>30) then raise exception 'Time is up'; end if;
  select (100*count(*) filter(where p_answers->>(n-1)::text=x->>'answer'))/greatest(count(*),1) into pct
    from exam_keys k, jsonb_array_elements(k.questions) with ordinality as t(x,n) where k.exam_id=a.exam_id;
  update exam_attempts set submitted_at=now(),score=pct where id=a.id;
  if pct>=e.pass_mark then insert into certificates(user_id,course_id) values(auth.uid(),e.course_id) on conflict do nothing; end if;
  insert into audit_logs(user_id,event) values(auth.uid(),'exam '||e.title||': '||pct||'%');
  return jsonb_build_object('score',pct,'passed',pct>=e.pass_mark);
end $$;

create function verify_certificate(p_code uuid) returns table(student text,course text,issued_at timestamptz) language sql stable security definer set search_path=public as $$
select p.name,c.title,z.issued_at from certificates z join profiles p on p.id=z.user_id join courses c on c.id=z.course_id where z.code=p_code $$;
create function admin_users() returns table(id uuid,name text,role text) language sql stable security definer set search_path=public as $$ select id,name,role from profiles where is_admin() order by name $$;
create function admin_set_role(p_user uuid,p_role text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_user=auth.uid() then raise exception 'You cannot change your own role'; end if;
  update profiles set role=p_role where id=p_user;
  insert into audit_logs(user_id,event) values(auth.uid(),'role of '||p_user||' set to '||p_role);
end $$;
revoke execute on function new_user(),get_quiz(uuid),submit_quiz(uuid,jsonb),start_exam(uuid),submit_exam(uuid,jsonb),admin_users(),admin_set_role(uuid,text) from public,anon;
grant execute on function get_quiz(uuid),submit_quiz(uuid,jsonb),start_exam(uuid),submit_exam(uuid,jsonb),admin_users(),admin_set_role(uuid,text) to authenticated;
