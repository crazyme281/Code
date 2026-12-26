-- Applied as migration super_admin_role. Create the super admin account outside source control, then:
-- update profiles set role='super_admin' where id=(select id from auth.users where email='<email>');
alter table profiles drop constraint profiles_role_check, add constraint profiles_role_check check(role in('student','instructor','admin','super_admin'));
create unique index one_super_admin on profiles(role) where role='super_admin';
create or replace function is_staff() returns boolean language sql stable security definer set search_path=public as $$ select mfa_ok() and exists(select 1 from profiles where id=auth.uid() and role in('instructor','admin','super_admin')) $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path=public as $$ select mfa_ok() and exists(select 1 from profiles where id=auth.uid() and role in('admin','super_admin')) $$;
create or replace function owns_course(c uuid) returns boolean language sql stable security definer set search_path=public as $$ select is_staff() and exists(select 1 from courses where id=c and (author_id=auth.uid() or is_admin())) $$;
create or replace function admin_set_role(p_user uuid,p_role text) returns void language plpgsql security definer set search_path=public as $$
declare me text; old text;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_user=auth.uid() then raise exception 'You cannot change your own role'; end if;
  if p_role not in('student','instructor','admin') then raise exception 'Invalid role'; end if;
  select role into me from profiles where id=auth.uid();
  select role into old from profiles where id=p_user;
  if old='super_admin' or ((p_role='admin' or old='admin') and me<>'super_admin') then raise exception 'Only the super admin can manage admins'; end if;
  update profiles set role=p_role where id=p_user;
  insert into audit_logs(user_id,event) values(auth.uid(),'role of '||p_user||' set to '||p_role);
end $$;
