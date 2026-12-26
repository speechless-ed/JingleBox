create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  game_type text not null check (game_type in ('emoji', 'hot_takes')),
  status text not null default 'question' check (status in ('question', 'results', 'finished')),
  current_round integer not null default 1 check (current_round >= 1),
  total_rounds integer not null default 8 check (total_rounds >= 1),
  round_started_at timestamptz not null default now(),
  round_ends_at timestamptz,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  check (current_round <= total_rounds)
);

create index game_sessions_room_id_idx on public.game_sessions (room_id, started_at desc);
create unique index game_sessions_one_active_idx on public.game_sessions (room_id) where ended_at is null;

-- No client access at all: state is read and changed only through functions.
alter table public.game_sessions enable row level security;
revoke all on public.game_sessions from anon, authenticated;

-- Only the emoji game is timed.
create function private.round_deadline(p_game text)
returns timestamptz language sql stable set search_path = '' as $$
  select case when p_game = 'emoji' then now() + interval '20 seconds' end;
$$;

-- A timed round whose deadline has passed counts as showing results, with no write needed.
create function private.round_phase(p_status text, p_ends_at timestamptz)
returns text language sql stable set search_path = '' as $$
  select case when p_status = 'question' and p_ends_at <= now() then 'results' else p_status end;
$$;

-- Locks the room and refuses anyone who is not its current host.
create function private.require_host(p_room_id uuid)
returns public.rooms language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found or not exists (
    select 1 from public.players
    where id = v_room.host_player_id and room_id = p_room_id
      and user_id = auth.uid() and left_at is null
  ) then
    raise exception 'NOT_HOST';
  end if;
  if v_room.status = 'closed' or v_room.expires_at <= now() then raise exception 'ROOM_CLOSED'; end if;
  return v_room;
end;
$$;
revoke all on function private.require_host(uuid) from public;

create function public.start_game(p_room_id uuid, p_game text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  v_room := private.require_host(p_room_id);
  if p_game is null or p_game not in ('emoji', 'hot_takes') then raise exception 'INVALID_GAME'; end if;
  if v_room.status <> 'lobby' then return; end if; -- a double tap

  insert into public.game_sessions (room_id, game_type, round_ends_at)
    values (p_room_id, p_game, private.round_deadline(p_game));
  update public.rooms set status = 'playing', current_game = p_game, updated_at = clock_timestamp()
    where id = p_room_id;
end;
$$;

-- The caller says which round and phase it is looking at, so a repeated tap cannot skip a round.
create function public.advance_game(p_room_id uuid, p_round integer, p_phase text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session public.game_sessions;
  v_phase text;
begin
  perform private.require_host(p_room_id);
  select * into v_session from public.game_sessions
    where room_id = p_room_id and ended_at is null for update;
  if not found then return; end if;

  v_phase := private.round_phase(v_session.status, v_session.round_ends_at);
  if p_round is distinct from v_session.current_round or p_phase is distinct from v_phase then return; end if;

  if v_phase = 'question' then
    update public.game_sessions set status = 'results' where id = v_session.id;
  elsif v_session.current_round < v_session.total_rounds then
    update public.game_sessions set
      status = 'question',
      current_round = current_round + 1,
      round_started_at = now(),
      round_ends_at = private.round_deadline(game_type)
      where id = v_session.id;
  else
    update public.game_sessions set status = 'finished', ended_at = now() where id = v_session.id;
    update public.rooms set status = 'finished' where id = p_room_id;
  end if;
  update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

create function public.end_game(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  v_room := private.require_host(p_room_id);
  if v_room.status <> 'playing' then return; end if;
  update public.game_sessions set status = 'finished', ended_at = now()
    where room_id = p_room_id and ended_at is null;
  update public.rooms set status = 'finished', updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

create function public.return_to_lobby(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_host(p_room_id);
  update public.game_sessions set status = 'finished', ended_at = now()
    where room_id = p_room_id and ended_at is null;
  update public.rooms set status = 'lobby', current_game = null, updated_at = clock_timestamp()
    where id = p_room_id;
end;
$$;

create function public.reset_scores(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  v_room := private.require_host(p_room_id);
  if v_room.status = 'playing' then raise exception 'GAME_IN_PROGRESS'; end if;
  update public.players set score = 0 where room_id = p_room_id;
  update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

-- Now also returns the game, and hands the host role on after 30 seconds without the host.
create or replace function public.get_room_state(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me public.players;
  v_host uuid;
  v_stale boolean;
  v_host_gone boolean;
begin
  select * into v_me from public.players
    where room_id = p_room_id and user_id = auth.uid() and left_at is null;
  if not found then raise exception 'NOT_IN_ROOM'; end if;

  select host_player_id into v_host from public.rooms where id = p_room_id;
  v_stale := v_me.last_seen_at <= now() - interval '20 seconds';
  v_host_gone := v_host is distinct from v_me.id and not exists (
    select 1 from public.players
    where id = v_host and left_at is null and last_seen_at > now() - interval '30 seconds'
  );

  -- Room first, then player: the same lock order as joining and leaving.
  if v_stale or v_host_gone then
    select host_player_id into v_host from public.rooms where id = p_room_id for update;
  end if;
  update public.players set last_seen_at = now() where id = v_me.id;

  if v_host_gone and not exists (
    select 1 from public.players
    where id = v_host and left_at is null and last_seen_at > now() - interval '30 seconds'
  ) then
    update public.rooms set
      host_player_id = (
        select id from public.players
        where room_id = p_room_id and left_at is null and last_seen_at > now() - interval '20 seconds'
        order by joined_at, id limit 1
      ),
      updated_at = clock_timestamp()
      where id = p_room_id;
  elsif v_stale then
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
      'serverNow', now(),
      'game', (
        select jsonb_build_object(
          'type', s.game_type,
          'round', s.current_round,
          'totalRounds', s.total_rounds,
          'phase', private.round_phase(s.status, s.round_ends_at),
          'endsAt', s.round_ends_at
        )
        from public.game_sessions s
        where s.room_id = r.id and r.status in ('playing', 'finished')
        order by s.ended_at is null desc, s.started_at desc
        limit 1
      ),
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

revoke all on function public.start_game(uuid, text), public.advance_game(uuid, integer, text),
  public.end_game(uuid), public.return_to_lobby(uuid), public.reset_scores(uuid) from public, anon;
grant execute on function public.start_game(uuid, text), public.advance_game(uuid, integer, text),
  public.end_game(uuid), public.return_to_lobby(uuid), public.reset_scores(uuid) to authenticated;
