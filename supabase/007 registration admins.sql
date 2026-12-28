-- Applied as migration registration_details_and_admin_accounts
alter table profiles add column active boolean not null default true, add column phone text;
create or replace function is_staff() returns boolean language sql stable security definer set search_path=public as $$ select mfa_ok() and exists(select 1 from profiles where id=auth.uid() and active and role in('instructor','admin','super_admin')) $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path=public as $$ select mfa_ok() and exists(select 1 from profiles where id=auth.uid() and active and role in('admin','super_admin')) $$;
create table user_details(user_id uuid primary key references profiles on delete cascade, personal jsonb not null, organization jsonb not null, experience jsonb not null, created_at timestamptz not null default now());
alter table user_details enable row level security;
revoke all on user_details from anon;
revoke insert,update,delete,truncate,references,trigger on user_details from authenticated;
create policy r on user_details for select to authenticated using(user_id=auth.uid() or is_admin());
create or replace function new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare r jsonb:=new.raw_user_meta_data->'registration'; p jsonb; o jsonb; x jsonb; k text;
begin
  insert into profiles(id,name) values(new.id,left(coalesce(new.raw_user_meta_data->>'name',''),200));
  if r is null then return new; end if;
  p:=r->'personal'; o:=r->'organization'; x:=r->'experience';
  if p is null or o is null or x is null or length(r::text)>8000 then raise exception 'Invalid registration'; end if;
  foreach k in array array['first_name','last_name','phone','country','state','city'] loop
    if coalesce(trim(p->>k),'')='' then raise exception 'Missing %',k; end if;
  end loop;
  if p->>'phone' !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Invalid phone'; end if;
  if coalesce(o->>'independent','')<>'true' and (coalesce(trim(o->>'name'),'')='' or coalesce(o->>'type','')='') then raise exception 'Missing organization'; end if;
  if coalesce(x->>'level','') not in('Beginner','Intermediate','Advanced','Professional') or coalesce(trim(x->>'goals'),'')='' then raise exception 'Missing experience'; end if;
  insert into user_details(user_id,personal,organization,experience) values(new.id,p-'password'-'confirm'-'email',o,x);
  update profiles set name=trim(concat_ws(' ',p->>'first_name',nullif(trim(p->>'middle_name'),''),p->>'last_name')), phone=p->>'phone' where id=new.id;
  update auth.users set raw_user_meta_data=raw_user_meta_data-'registration' where id=new.id;
  return new;
end $$;
create function strip_registration() returns trigger language plpgsql set search_path=public as $$ begin new.raw_user_meta_data:=new.raw_user_meta_data-'registration'; return new; end $$;
revoke execute on function strip_registration() from public,anon,authenticated;
create trigger strip_registration before update on auth.users for each row when (new.raw_user_meta_data ? 'registration') execute function strip_registration();