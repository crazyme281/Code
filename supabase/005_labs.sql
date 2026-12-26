-- Applied as migration cyber_lab_sessions
create table lab_templates(id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade, name text not null, provisioner_ref text not null check(provisioner_ref ~ '^[a-z0-9-]{1,40}$'), minutes int not null default 120 check(minutes between 15 and 180));
create table lab_sessions(id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, template_id uuid not null references lab_templates on delete cascade, status text not null default 'provisioning' check(status in('provisioning','active','ended','failed')), created_at timestamptz not null default now(), expires_at timestamptz not null);
create unique index one_live_lab on lab_sessions(user_id) where status in('provisioning','active');
create index on lab_templates(course_id); create index on lab_sessions(template_id); create index on lab_sessions(user_id);
alter table lab_templates enable row level security;
alter table lab_sessions enable row level security;
create policy r on lab_templates for select to authenticated using(enrolled(course_id) or owns_course(course_id));
create policy w on lab_templates for all to authenticated using(owns_course(course_id)) with check(owns_course(course_id));
create policy r on lab_sessions for select to authenticated using(user_id=auth.uid() or owns_course((select course_id from lab_templates where id=template_id)));
revoke all on lab_templates,lab_sessions from anon;
revoke insert,update,delete,truncate,references,trigger on lab_sessions from authenticated;
create function claim_lab(p_template uuid,p_user uuid,p_capacity int) returns lab_sessions language plpgsql security definer set search_path=public as $$
declare t lab_templates; s lab_sessions;
begin
  perform pg_advisory_xact_lock(hashtext('claim_lab'));
  select * into t from lab_templates where id=p_template;
  if not exists(select 1 from enrollments where user_id=p_user and course_id=t.course_id) then raise exception 'Not enrolled'; end if;
  update lab_sessions set status='ended' where status in('provisioning','active') and expires_at<now();
  if exists(select 1 from lab_sessions where user_id=p_user and status in('provisioning','active')) then raise exception 'You already have a running lab'; end if;
  if (select count(*) from lab_sessions where status in('provisioning','active'))>=p_capacity then raise exception 'All lab places are in use'; end if;
  insert into lab_sessions(user_id,template_id,expires_at) values(p_user,p_template,now()+make_interval(mins=>t.minutes)) returning * into s;
  insert into audit_logs(user_id,event) values(p_user,'lab started: '||t.name);
  return s;
end $$;
revoke execute on function claim_lab(uuid,uuid,int) from public,anon,authenticated;
grant execute on function claim_lab(uuid,uuid,int) to service_role;
