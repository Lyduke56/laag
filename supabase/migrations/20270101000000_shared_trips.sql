-- Shared trips, for one group of friends with one shared login.
--
-- BEFORE RUNNING: create that login under Authentication > Users. Every account that exists when this file runs is let in;
-- accounts made later can sign in but reach nothing, even if sign-ups are left on by mistake.
--
-- The login can create trips, open them and change them. It cannot delete one: do that in the dashboard, by deleting its row in `trips`. Tables cannot be written directly. Everything goes through the functions below,
-- which save all or nothing and answer with the whole trip as it now is.
-- Errors the app knows: LG404 (no such trip). Others: LG401 (not the group's login), LG400 (too big or malformed).

do $$ begin
  if not exists (select 1 from auth.users) then raise exception 'Create the shared login under Authentication > Users first, then run this again.'; end if;
end $$;

-- Helpers live in a schema the API does not serve.
create schema private;
revoke all on schema private from public;
create table private.friends (user_id uuid primary key references auth.users (id) on delete cascade);
insert into private.friends select id from auth.users;
create function private.is_friend() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.friends where user_id = (select auth.uid()))
$$;

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  -- The secret in the invite link: 122 random bits.
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 4000),
  -- Goes up with every change. Open pages listen for it, then load the trip again.
  rev integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.trip_items (
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('people', 'stops', 'expenses', 'stays', 'spots')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 16000),
  -- Keeps items in the order they were added, which decides people's colours.
  seq bigint generated always as identity,
  primary key (trip_id, kind, id)
);

-- The login may read trip rows, because live updates are sent only to those who could read them. Nothing else is open.
alter table public.trips enable row level security;
alter table public.trip_items enable row level security;
revoke all on public.trips, public.trip_items from public, anon, authenticated;
grant select on public.trips to authenticated;
create policy "The group sees trips" on public.trips for select to authenticated using ((select private.is_friend()));

create function private.snapshot(p_trip uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'token', t.token, 'rev', t.rev, 'trip', t.data,
    'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'id', i.id, 'data', i.data) order by i.seq) from public.trip_items i where i.trip_id = t.id), '[]'::jsonb))
  from public.trips t where t.id = p_trip
$$;

create function private.require_friend() returns void language plpgsql stable set search_path = '' as $$
begin
  if not private.is_friend() then raise exception 'This login is not allowed' using errcode = 'LG401'; end if;
end $$;

-- p_items is a list of { kind, id, data }.
create function private.put_items(p_trip uuid, p_items jsonb) returns void language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Items must be a list' using errcode = 'LG400'; end if;
  insert into public.trip_items as old (trip_id, kind, id, data)
    select p_trip, x.item ->> 'kind', x.item ->> 'id', x.item -> 'data' from jsonb_array_elements(p_items) with ordinality as x (item, n) order by x.n
  -- Votes change only through vote(), so editing a place cannot undo a vote that arrived meanwhile.
  on conflict (trip_id, kind, id) do update
    set data = case when old.kind = 'stays' then excluded.data || jsonb_build_object('votes', coalesce(old.data -> 'votes', '[]'::jsonb)) else excluded.data end;
  if (select count(*) from public.trip_items where trip_id = p_trip) > 2000 then raise exception 'This trip is full' using errcode = 'LG400'; end if;
end $$;

-- Starts sharing a trip.
create function public.create_trip(p_data jsonb, p_items jsonb default '[]') returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_trip uuid;
begin
  perform private.require_friend();
  if (select count(*) from public.trips) >= 200 then raise exception 'Too many trips' using errcode = 'LG400'; end if;
  insert into public.trips (data) values (p_data) returning id into v_trip;
  perform private.put_items(v_trip, p_items);
  return private.snapshot(v_trip);
end $$;

-- Opens an invite link.
create function public.join_trip(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_trip uuid;
begin
  perform private.require_friend();
  select id into v_trip from public.trips where token = p_token;
  if v_trip is null then raise exception 'No such trip' using errcode = 'LG404'; end if;
  return private.snapshot(v_trip);
end $$;

create function public.load_trip(p_trip uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_friend();
  if not exists (select 1 from public.trips where id = p_trip) then raise exception 'No such trip' using errcode = 'LG404'; end if;
  return private.snapshot(p_trip);
end $$;

-- Saves several changes at once. p_data is the trip itself, or null to leave it; p_put as in put_items; p_del is a list of { kind, id }.
create function public.save_trip(p_trip uuid, p_data jsonb default null, p_put jsonb default '[]', p_del jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_friend();
  -- This also locks the trip, so saves happen one after another.
  update public.trips set rev = rev + 1, data = coalesce(p_data, data) where id = p_trip;
  if not found then raise exception 'No such trip' using errcode = 'LG404'; end if;
  delete from public.trip_items i using jsonb_array_elements(p_del) as x (item) where i.trip_id = p_trip and i.kind = x.item ->> 'kind' and i.id = x.item ->> 'id';
  perform private.put_items(p_trip, p_put);
  return private.snapshot(p_trip);
end $$;

-- Adds or removes one vote, leaving everyone else's alone.
create function public.vote(p_trip uuid, p_stay text, p_person text, p_on boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_friend();
  update public.trips set rev = rev + 1 where id = p_trip;
  if not found then raise exception 'No such trip' using errcode = 'LG404'; end if;
  update public.trip_items set data = jsonb_set(data, '{votes}',
      (coalesce(data -> 'votes', '[]'::jsonb) - p_person) || case when p_on then jsonb_build_array(p_person) else '[]'::jsonb end)
    where trip_id = p_trip and kind = 'stays' and id = p_stay;
  return private.snapshot(p_trip);
end $$;

-- New functions are open to everyone by default.
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_friend() to authenticated;
revoke all on function public.create_trip(jsonb, jsonb), public.join_trip(text), public.load_trip(uuid), public.save_trip(uuid, jsonb, jsonb, jsonb),
  public.vote(uuid, text, text, boolean) from public, anon;
grant execute on function public.create_trip(jsonb, jsonb), public.join_trip(text), public.load_trip(uuid), public.save_trip(uuid, jsonb, jsonb, jsonb),
  public.vote(uuid, text, text, boolean) to authenticated;

alter publication supabase_realtime add table public.trips;
