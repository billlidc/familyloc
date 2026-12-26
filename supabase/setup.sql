-- Run in a dedicated FamilyLoc project using the Supabase SQL editor.
begin;
create schema if not exists familyloc;
revoke all on schema familyloc from public, anon, authenticated;
grant usage on schema familyloc to service_role;
create table if not exists familyloc.members (
  id text primary key, family text not null, name text not null,
  access_hash text unique not null, device_hash text unique,
  since bigint not null default 0, stamp bigint not null default 0,
  lat double precision, lng double precision, accuracy double precision,
  check(lat between -90 and 90 and lng between -180 and 180 and accuracy between 0 and 100000)
);
create index if not exists by_family on familyloc.members(family);
alter table familyloc.members enable row level security;
revoke all on familyloc.members from public, anon, authenticated;
grant select, update on familyloc.members to service_role;

-- service_role bypasses RLS. Both functions use the caller's privileges.
create or replace function public.familyloc_read(criteria jsonb)
returns jsonb language sql stable security invoker set search_path = '' as $$
  -- Resolve membership and authorization in the same statement. An arbitrary
  -- family identifier is never sufficient to retrieve the group's locations.
  select case when criteria ? 'device_hash' then
    case when exists (select 1 from familyloc.members where device_hash=criteria->>'device_hash')
      then '[true]'::jsonb else '[]'::jsonb end
  else (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'name',m.name,'lat',m.lat,'lng',m.lng,'is_self',m.id=owner.id,
      'stamp',m.stamp,'accuracy',m.accuracy,'active',m.device_hash is not null
    )), '[]'::jsonb)
    from familyloc.members owner join familyloc.members m on m.family=owner.family
    where owner.access_hash = criteria->>'access_hash'
  ) end;
$$;

create or replace function public.familyloc_update(criteria jsonb, changes jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  sample_time bigint := (changes->>'stamp')::bigint;
begin
  if criteria ? 'device_hash' then
    update familyloc.members set
      lat=(changes->>'lat')::float8, lng=(changes->>'lng')::float8,
      accuracy=(changes->>'accuracy')::float8, stamp=sample_time
    where device_hash=criteria->>'device_hash'
      and stamp < sample_time and since <= sample_time;
  elsif criteria ? 'access_hash' then
    update familyloc.members set
      device_hash=changes->>'device_hash', since=(changes->>'since')::bigint,
      lat=null, lng=null, accuracy=null, stamp=0
    where access_hash=criteria->>'access_hash';
  else
    return false;
  end if;
  return found;
end;
$$;
revoke all on function public.familyloc_read(jsonb), public.familyloc_update(jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.familyloc_read(jsonb), public.familyloc_update(jsonb,jsonb)
  to service_role;
commit;
