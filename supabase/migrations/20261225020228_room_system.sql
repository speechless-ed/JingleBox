create schema if not exists private;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  host_player_id uuid,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished', 'closed')),
  current_game text check (current_game in ('emoji', 'hot_takes')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  updated_at timestamptz not null default now()
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 20),
  score integer not null default 0 check (score >= 0),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  unique (room_id, user_id)
);

alter table public.rooms
  add constraint rooms_host_player_fk foreign key (host_player_id) references public.players (id) on delete set null;

create index players_user_id_idx on public.players (user_id);
create index rooms_host_player_id_idx on public.rooms (host_player_id);
create unique index players_seated_name_idx on public.players (room_id, lower(display_name)) where left_at is null;

-- Clients may only read rooms they sit in. Every write goes through the functions below.
alter table public.rooms enable row level security;
alter table public.players enable row level security;
revoke all on public.rooms, public.players from anon, authenticated;
grant select on public.rooms to authenticated;

create function private.is_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.players
    where room_id = p_room_id and user_id = (select auth.uid()) and left_at is null
  );
$$;
revoke all on function private.is_room_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_room_member(uuid) to authenticated;

create policy "Members can read their room" on public.rooms
  for select to authenticated using (private.is_room_member(id));

create function private.clean_name(p_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v_name text;
begin
  v_name := regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g');
  v_name := regexp_replace(v_name, '[\u0001-\u001F\u007F-\u009F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g');
  v_name := btrim(v_name);
  if char_length(v_name) < 1 or char_length(v_name) > 20 then
    raise exception 'INVALID_NAME';
  end if;
  return v_name;
end;
$$;

create function public.create_room(p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_user uuid := auth.uid();
  v_name text;
  v_bytes bytea;
  v_code text;
  v_room uuid;
  v_player uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_name := private.clean_name(p_display_name);
  if (select count(*) from public.players
      where user_id = v_user and joined_at > now() - interval '1 hour') >= 30 then
    raise exception 'TOO_MANY_ROOMS';
  end if;

  for attempt in 1..10 loop
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(c_alphabet, get_byte(v_bytes, i) % length(c_alphabet) + 1, 1);
    end loop;
    insert into public.rooms (room_code) values (v_code)
      on conflict (room_code) do nothing returning id into v_room;
    exit when v_room is not null;
  end loop;
  if v_room is null then raise exception 'NO_CODE_AVAILABLE'; end if;

  insert into public.players (room_id, user_id, display_name)
    values (v_room, v_user, v_name) returning id into v_player;
  update public.rooms set host_player_id = v_player where id = v_room;
  return v_room;
end;
$$;

create function public.join_room(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_name text;
  v_room public.rooms;
  v_seated boolean;
  v_player uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_name := private.clean_name(p_display_name);

  -- The row lock makes simultaneous joins take turns, so the 12-player limit holds.
  select * into v_room from public.rooms
    where room_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
    for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.status = 'closed' or v_room.expires_at <= now() then raise exception 'ROOM_CLOSED'; end if;

  v_seated := exists (select 1 from public.players
    where room_id = v_room.id and user_id = v_user and left_at is null);
  if not v_seated and (select count(*) from public.players
      where room_id = v_room.id and left_at is null) >= 12 then
    raise exception 'ROOM_FULL';
  end if;
  if exists (select 1 from public.players
      where room_id = v_room.id and left_at is null and user_id <> v_user
        and lower(display_name) = lower(v_name)) then
    raise exception 'NAME_TAKEN';
  end if;

  insert into public.players (room_id, user_id, display_name)
    values (v_room.id, v_user, v_name)
    on conflict (room_id, user_id) do update set
      display_name = excluded.display_name,
      joined_at = case when public.players.left_at is null then public.players.joined_at else now() end,
      last_seen_at = now(),
      left_at = null
    returning id into v_player;

  update public.rooms
    set host_player_id = coalesce(host_player_id, v_player), updated_at = clock_timestamp()
    where id = v_room.id;
  return v_room.id;
end;
$$;

-- Also the heartbeat: a player counts as connected if this ran for them in the last 20 seconds.
create function public.get_room_state(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me public.players;
begin
  select * into v_me from public.players
    where room_id = p_room_id and user_id = auth.uid() and left_at is null;
  if not found then raise exception 'NOT_IN_ROOM'; end if;

  update public.players set last_seen_at = now() where id = v_me.id;
  if v_me.last_seen_at <= now() - interval '20 seconds' then
    update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
  end if;

  return (
    select jsonb_build_object(
      'room', jsonb_build_object(
        'id', r.id,
        'code', r.room_code,
        'status', case when r.expires_at <= now() then 'closed' else r.status end
      ),
      'me', v_me.id,
      'players', (
        select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'name', p.display_name,
          'score', p.score,
          'isHost', p.id is not distinct from r.host_player_id,
          'isConnected', p.last_seen_at > now() - interval '20 seconds'
        ) order by p.joined_at, p.id)
        from public.players p
        where p.room_id = r.id and p.left_at is null
      )
    )
    from public.rooms r where r.id = p_room_id
  );
end;
$$;

create function public.leave_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_player uuid;
  v_next uuid;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  update public.players set left_at = now()
    where room_id = p_room_id and user_id = auth.uid() and left_at is null
    returning id into v_player;
  if v_player is null then return; end if;

  if v_room.host_player_id = v_player then
    select id into v_next from public.players
      where room_id = p_room_id and left_at is null
      order by (last_seen_at > now() - interval '20 seconds') desc, joined_at, id
      limit 1;
    update public.rooms
      set host_player_id = v_next,
          status = case when v_next is null then 'closed' else status end
      where id = p_room_id;
  end if;
  update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

revoke all on function public.create_room(text), public.join_room(text, text),
  public.get_room_state(uuid), public.leave_room(uuid) from public, anon;
grant execute on function public.create_room(text), public.join_room(text, text),
  public.get_room_state(uuid), public.leave_room(uuid) to authenticated;

alter publication supabase_realtime add table public.rooms;
