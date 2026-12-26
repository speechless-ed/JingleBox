-- Guess the Emoji: questions, private answer keys, answers and server-side scoring.
-- The questions themselves are not in this public repository, because that would publish the answers.

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  game_type text not null check (game_type in ('emoji', 'hot_takes')),
  prompt text not null check (char_length(prompt) between 1 and 200),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  unique (game_type, prompt)
);

-- In the private schema, which the API never serves. The option number counts from 0.
create table private.answer_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  correct_option integer not null check (correct_option between 0 and 3)
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  round_number integer not null check (round_number >= 1),
  answer integer not null check (answer between 0 and 3),
  points_awarded integer not null default 0 check (points_awarded between 0 and 150),
  submitted_at timestamptz not null default now(),
  unique (session_id, round_number, player_id)
);
create index answers_player_id_idx on public.answers (player_id);

alter table public.questions enable row level security;
alter table private.answer_keys enable row level security;
alter table public.answers enable row level security;
revoke all on public.questions, private.answer_keys, public.answers from anon, authenticated;

alter table public.game_sessions
  add column question_ids uuid[] not null default '{}',
  add column scored_round integer not null default 0;

-- Adds a closed round's points to the totals, once. Totals don't move while a round is open,
-- so they can't reveal who was right. Callers must already hold the room lock.
create function private.settle_round(p_session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session public.game_sessions;
begin
  select * into v_session from public.game_sessions where id = p_session_id for update;
  if not found or v_session.scored_round >= v_session.current_round then return; end if;
  if private.round_phase(v_session.status, v_session.round_ends_at) = 'question' then return; end if;

  update public.players p set score = p.score + a.points_awarded
    from public.answers a
    where a.session_id = v_session.id and a.round_number = v_session.current_round and a.player_id = p.id;
  update public.game_sessions set scored_round = current_round where id = v_session.id;
end;
$$;
revoke all on function private.settle_round(uuid) from public;

create function public.submit_answer(p_room_id uuid, p_round integer, p_option integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_player uuid;
  v_session public.game_sessions;
  v_options integer;
  v_correct integer;
  v_left numeric;
begin
  select id into v_player from public.players
    where room_id = p_room_id and user_id = auth.uid() and left_at is null;
  if v_player is null then raise exception 'NOT_IN_ROOM'; end if;

  -- Room first, then session: the same lock order as the host controls.
  perform 1 from public.rooms where id = p_room_id and expires_at > now() for update;
  if not found then raise exception 'ROOM_CLOSED'; end if;
  select * into v_session from public.game_sessions
    where room_id = p_room_id and ended_at is null for update;
  if not found or v_session.game_type <> 'emoji' or v_session.status <> 'question'
     or v_session.current_round is distinct from p_round
     or v_session.round_ends_at <= clock_timestamp() then
    raise exception 'ROUND_CLOSED';
  end if;

  select jsonb_array_length(q.options), k.correct_option into v_options, v_correct
    from public.questions q join private.answer_keys k on k.question_id = q.id
    where q.id = v_session.question_ids[v_session.current_round];
  if not found or p_option is null or p_option < 0 or p_option >= v_options then
    raise exception 'INVALID_ANSWER';
  end if;

  -- 100 for a right answer, plus up to 50 for speed, both worked out here from the server's clock.
  v_left := least(20, greatest(0, extract(epoch from v_session.round_ends_at - clock_timestamp())));
  insert into public.answers (session_id, player_id, round_number, answer, points_awarded)
    values (v_session.id, v_player, v_session.current_round, p_option,
      case when p_option = v_correct then 100 + floor(50 * v_left / 20)::integer else 0 end)
    on conflict (session_id, round_number, player_id) do nothing;
  if not found then raise exception 'ALREADY_ANSWERED'; end if;

  update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

create or replace function public.start_game(p_room_id uuid, p_game text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_questions uuid[] := '{}';
begin
  v_room := private.require_host(p_room_id);
  if p_game is null or p_game not in ('emoji', 'hot_takes') then raise exception 'INVALID_GAME'; end if;
  if v_room.status <> 'lobby' then return; end if; -- a double tap

  if p_game = 'emoji' then
    -- Eight at random, preferring ones this room has seen least.
    select coalesce(array_agg(picked.id), '{}') into v_questions from (
      select q.id from public.questions q join private.answer_keys k on k.question_id = q.id
      where q.game_type = 'emoji'
      order by (select count(*) from public.game_sessions s
                where s.room_id = p_room_id and q.id = any (s.question_ids)), random()
      limit 8
    ) picked;
    if cardinality(v_questions) < 8 then raise exception 'NO_QUESTIONS'; end if;
  end if;

  insert into public.game_sessions (room_id, game_type, round_ends_at, question_ids)
    values (p_room_id, p_game, private.round_deadline(p_game), v_questions);
  update public.rooms set status = 'playing', current_game = p_game, updated_at = clock_timestamp()
    where id = p_room_id;
end;
$$;

create or replace function public.advance_game(p_room_id uuid, p_round integer, p_phase text)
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
    perform private.settle_round(v_session.id);
  else
    perform private.settle_round(v_session.id);
    if v_session.current_round < v_session.total_rounds then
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
  end if;
  update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

-- Ending in the middle of a question drops that question's points. A closed round still counts.
create or replace function public.end_game(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
begin
  v_room := private.require_host(p_room_id);
  if v_room.status <> 'playing' then return; end if;
  perform private.settle_round(id) from public.game_sessions where room_id = p_room_id and ended_at is null;
  update public.game_sessions set status = 'finished', ended_at = now()
    where room_id = p_room_id and ended_at is null;
  update public.rooms set status = 'finished', updated_at = clock_timestamp() where id = p_room_id;
end;
$$;

create or replace function public.return_to_lobby(p_room_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_host(p_room_id);
  perform private.settle_round(id) from public.game_sessions where room_id = p_room_id and ended_at is null;
  update public.game_sessions set status = 'finished', ended_at = now()
    where room_id = p_room_id and ended_at is null;
  update public.rooms set status = 'lobby', current_game = null, updated_at = clock_timestamp()
    where id = p_room_id;
end;
$$;

-- Now also returns the question, who has answered and, once the round closes, the results.
create or replace function public.get_room_state(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me public.players;
  v_host uuid;
  v_stale boolean;
  v_host_gone boolean;
  v_unscored uuid;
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
  -- A round whose timer ran out has no host tap to score it, so the first phone to look does.
  select id into v_unscored from public.game_sessions
    where room_id = p_room_id and ended_at is null and game_type = 'emoji'
      and scored_round < current_round and private.round_phase(status, round_ends_at) = 'results';

  -- Room first, then player: the same lock order as joining and leaving.
  if v_stale or v_host_gone or v_unscored is not null then
    select host_player_id into v_host from public.rooms where id = p_room_id for update;
  end if;
  if v_unscored is not null then perform private.settle_round(v_unscored); end if;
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
  elsif v_stale or v_unscored is not null then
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
          'phase', phase.name,
          'endsAt', s.round_ends_at,
          'question', (
            select jsonb_build_object('prompt', q.prompt, 'options', q.options)
            from public.questions q
            where q.id = s.question_ids[s.current_round] and phase.name <> 'finished'
          ),
          -- Only the caller's own choice. Others only learn who has answered.
          'myAnswer', (
            select a.answer from public.answers a
            where a.session_id = s.id and a.round_number = s.current_round and a.player_id = v_me.id
          ),
          'answered', (
            select coalesce(jsonb_agg(a.player_id), '[]') from public.answers a
            where a.session_id = s.id and a.round_number = s.current_round
          ),
          'reveal', (
            select jsonb_build_object(
              'correct', k.correct_option,
              'picks', (
                select jsonb_agg((
                  select count(*) from public.answers a
                  where a.session_id = s.id and a.round_number = s.current_round and a.answer = choice
                ) order by choice)
                from generate_series(0, jsonb_array_length(q.options) - 1) as choice
              ),
              'points', (
                select coalesce(jsonb_object_agg(a.player_id, a.points_awarded), '{}') from public.answers a
                where a.session_id = s.id and a.round_number = s.current_round
              )
            )
            from public.questions q join private.answer_keys k on k.question_id = q.id
            where q.id = s.question_ids[s.current_round] and phase.name = 'results'
          )
        )
        from public.game_sessions s
        cross join lateral (select private.round_phase(s.status, s.round_ends_at) as name) as phase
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

revoke all on function public.submit_answer(uuid, integer, integer) from public, anon;
grant execute on function public.submit_answer(uuid, integer, integer) to authenticated;
