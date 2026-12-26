-- Applied as migrations security_hardening_and_indexes and scope_policies_to_authenticated
alter table studentdata enable row level security;
revoke all on studentdata from anon;
revoke all on sequence studentdata_student_id_seq from anon;
create function my_confirmed_email() returns text language sql stable security definer set search_path=public as $$ select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null $$;
create policy sd_admin on studentdata for all to authenticated using(is_admin()) with check(is_admin());
create policy sd_own on studentdata for select to authenticated using(lower(email)=my_confirmed_email());
revoke truncate,references,trigger on all tables in schema public from anon,authenticated;
drop policy c_read on courses;
create policy c_public on courses for select to anon using(published);
create policy c_read on courses for select to authenticated using(published or author_id=auth.uid() or owns_course(id));
revoke execute on function is_staff(),is_admin(),owns_course(uuid),enrolled(uuid),module_course(uuid),lesson_course(uuid),my_confirmed_email() from public,anon;
grant execute on function is_staff(),is_admin(),owns_course(uuid),enrolled(uuid),module_course(uuid),lesson_course(uuid),my_confirmed_email() to authenticated;
revoke execute on function new_user() from authenticated;
create index on attempts(lesson_id); create index on attempts(user_id); create index on certificates(course_id); create index on completions(lesson_id); create index on courses(author_id); create index on enrollments(course_id); create index on exam_attempts(exam_id); create index on exam_attempts(user_id); create index on exams(course_id); create index on lessons(module_id); create index on live_classes(course_id); create index on modules(course_id); create index on questions(lesson_id); create index on videos(course_id);
do $$ declare r record; begin
for r in select policyname,tablename from pg_policies where schemaname='public' and policyname not in('c_public','m_read') loop
  execute format('alter policy %I on %I to authenticated',r.policyname,r.tablename);
end loop; end $$;
