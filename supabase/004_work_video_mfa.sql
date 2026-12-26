-- Applied as migration assignments_video_upload_mfa
create table assignments(id uuid primary key default gen_random_uuid(), course_id uuid not null references courses on delete cascade, title text not null, instructions text not null default '', due_at timestamptz not null, allow_late boolean not null default true);
create table submissions(id uuid primary key default gen_random_uuid(), assignment_id uuid not null references assignments on delete cascade, user_id uuid not null default auth.uid() references profiles on delete cascade, version int not null default 1, body text not null default '', file_path text, late boolean not null default false, created_at timestamptz not null default now(), grade int check(grade between 0 and 100), feedback text, unique(assignment_id,user_id,version));
create index on assignments(course_id); create index on submissions(user_id);
alter table assignments enable row level security;
alter table submissions enable row level security;
create policy r on assignments for select to authenticated using(enrolled(course_id) or owns_course(course_id));
create policy w on assignments for all to authenticated using(owns_course(course_id)) with check(owns_course(course_id));
create policy r on submissions for select to authenticated using(user_id=auth.uid() or owns_course((select course_id from assignments where id=assignment_id)));
create policy i on submissions for insert to authenticated with check(user_id=auth.uid() and enrolled((select course_id from assignments where id=assignment_id)));
create policy g on submissions for update to authenticated using(owns_course((select course_id from assignments where id=assignment_id)));
revoke all on assignments,submissions from anon;
revoke update,truncate,references,trigger on submissions from authenticated;
grant update(grade,feedback) on submissions to authenticated;
create function prepare_submission() returns trigger language plpgsql security definer set search_path=public as $$
declare a assignments;
begin
  select * into a from assignments where id=new.assignment_id;
  perform pg_advisory_xact_lock(hashtext(new.assignment_id::text||auth.uid()::text));
  new.user_id:=auth.uid(); new.created_at:=now(); new.late:=now()>a.due_at; new.grade:=null; new.feedback:=null;
  if new.late and not a.allow_late then raise exception 'Deadline has passed'; end if;
  if new.file_path is not null and not starts_with(new.file_path,new.assignment_id||'/'||auth.uid()||'/') then raise exception 'Invalid file path'; end if;
  select coalesce(max(version),0)+1 into new.version from submissions where assignment_id=new.assignment_id and user_id=auth.uid();
  return new;
end $$;
create trigger prepare before insert on submissions for each row execute function prepare_submission();
revoke execute on function prepare_submission() from public,anon,authenticated;
create policy p_staff on profiles for select to authenticated using(exists(select 1 from enrollments e where e.user_id=profiles.id and owns_course(e.course_id)));
alter table videos alter column url drop not null, add column path text, add check(url is not null or path is not null);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('submissions','submissions',false,10485760,array['application/pdf','text/plain','image/png','image/jpeg','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document']),('videos','videos',false,52428800,array['video/mp4','video/webm']);
create policy sub_add on storage.objects for insert to authenticated with check(bucket_id='submissions' and (storage.foldername(objects.name))[2]=auth.uid()::text and exists(select 1 from public.assignments a where a.id::text=(storage.foldername(objects.name))[1] and public.enrolled(a.course_id)));
create policy sub_read on storage.objects for select to authenticated using(bucket_id='submissions' and exists(select 1 from public.assignments a where a.id::text=(storage.foldername(objects.name))[1] and ((storage.foldername(objects.name))[2]=auth.uid()::text or public.owns_course(a.course_id))));
create policy vid_write on storage.objects for all to authenticated using(bucket_id='videos' and exists(select 1 from public.courses c where c.id::text=(storage.foldername(objects.name))[1] and public.owns_course(c.id))) with check(bucket_id='videos' and exists(select 1 from public.courses c where c.id::text=(storage.foldername(objects.name))[1] and public.owns_course(c.id)));
create policy vid_read on storage.objects for select to authenticated using(bucket_id='videos' and exists(select 1 from public.courses c where c.id::text=(storage.foldername(objects.name))[1] and public.enrolled(c.id)));
create function mfa_ok() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(auth.jwt()->>'aal','')='aal2' or not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified') $$;
revoke execute on function mfa_ok() from public,anon;
create or replace function is_staff() returns boolean language sql stable security definer set search_path=public as $$ select mfa_ok() and exists(select 1 from profiles where id=auth.uid() and role in('instructor','admin')) $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path=public as $$ select mfa_ok() and exists(select 1 from profiles where id=auth.uid() and role='admin') $$;
