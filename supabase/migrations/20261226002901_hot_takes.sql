-- Christmas Hot Takes: two-choice questions, one vote each, totals only at the reveal.

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  round_number integer not null check (round_number >= 1),
  option integer not null check (option in (0, 1)),
  submitted_at timestamptz not null default now(),
  unique (session_id, round_number, player_id)
);
create index votes_player_id_idx on public.votes (player_id);

alter table public.votes enable row level security;
revoke all on public.votes from anon, authenticated;

create function public.submit_vote(p_room_id uuid, p_round integer, p_option integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_player uuid;
  v_session public.game_sessions;
begin
  select id into v_player from public.players
    where room_id = p_room_id and user_id = auth.uid() and left_at is null;
  if v_player is null then raise exception 'NOT_IN_ROOM'; end if;

  -- Room first, then session: the same lock order as the host controls.
  perform 1 from public.rooms where id = p_room_id and expires_at > now() for update;
  if not found then raise exception 'ROOM_CLOSED'; end if;
  select * into v_session from public.game_sessions
    where room_id = p_room_id and ended_at is null for update;
  if not found or v_session.game_type <> 'hot_takes' or v_session.status <> 'question'
     or v_session.current_round is distinct from p_round then
    raise exception 'ROUND_CLOSED';
  end if;
  if p_option is null or p_option not in (0, 1) then raise exception 'INVALID_ANSWER'; end if;

  insert into public.votes (session_id, player_id, round_number, option)
    values (v_session.id, v_player, v_session.current_round, p_option)
    on conflict (session_id, round_number, player_id) do nothing;
  if not found then raise exception 'ALREADY_ANSWERED'; end if;

  update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
end;
$$;
revoke all on function public.submit_vote(uuid, integer, integer) from public, anon;
grant execute on function public.submit_vote(uuid, integer, integer) to authenticated;

create or replace function private.settle_round(p_session_id uuid)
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
  -- Hot Takes: 10 points for taking part, whichever side.
  update public.players p set score = p.score + 10
    from public.votes v
    where v.session_id = v_session.id and v.round_number = v_session.current_round and v.player_id = p.id;
  update public.game_sessions set scored_round = current_round where id = v_session.id;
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

  -- Eight at random, preferring ones this room has seen least. Quiz questions also need an answer key.
  select coalesce(array_agg(picked.id), '{}') into v_questions from (
    select q.id from public.questions q
    where q.game_type = p_game
      and (p_game <> 'emoji' or exists (select 1 from private.answer_keys k where k.question_id = q.id))
    order by (select count(*) from public.game_sessions s
              where s.room_id = p_room_id and q.id = any (s.question_ids)), random()
    limit 8
  ) picked;
  if cardinality(v_questions) < 8 then raise exception 'NO_QUESTIONS'; end if;

  insert into public.game_sessions (room_id, game_type, round_ends_at, question_ids)
    values (p_room_id, p_game, private.round_deadline(p_game), v_questions);
  update public.rooms set status = 'playing', current_game = p_game, updated_at = clock_timestamp()
    where id = p_room_id;
end;
$$;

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
    where room_id = p_room_id and ended_at is null and scored_round < current_round and private.round_phase(status, round_ends_at) = 'results';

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
          'myAnswer', coalesce(
            (select a.answer from public.answers a
             where a.session_id = s.id and a.round_number = s.current_round and a.player_id = v_me.id),
            (select v.option from public.votes v
             where v.session_id = s.id and v.round_number = s.current_round and v.player_id = v_me.id)
          ),
          'answered', (
            select coalesce(jsonb_agg(a.player_id), '[]') from public.answers a
            where a.session_id = s.id and a.round_number = s.current_round
          ),
          -- Hot Takes only says how many have voted, not who.
          'voteCount', (
            select count(*) from public.votes v join public.players p on p.id = v.player_id and p.left_at is null
            where v.session_id = s.id and v.round_number = s.current_round
          ),
          'reveal', case when phase.name = 'results' then (
            select jsonb_build_object(
              'correct', (select k.correct_option from private.answer_keys k where k.question_id = q.id),
              'picks', (
                select jsonb_agg((
                  select count(*) from public.answers a
                  where a.session_id = s.id and a.round_number = s.current_round and a.answer = choice
                ) + (
                  select count(*) from public.votes v
                  where v.session_id = s.id and v.round_number = s.current_round and v.option = choice
                ) order by choice)
                from generate_series(0, jsonb_array_length(q.options) - 1) as choice
              ),
              'points', (
                select coalesce(jsonb_object_agg(scored.player_id, scored.points), '{}') from (
                  select a.player_id, a.points_awarded as points from public.answers a
                  where a.session_id = s.id and a.round_number = s.current_round
                  union all
                  select v.player_id, 10 from public.votes v
                  where v.session_id = s.id and v.round_number = s.current_round
                ) as scored
              )
            )
            from public.questions q
            where q.id = s.question_ids[s.current_round]
          ) end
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

insert into public.questions (game_type, prompt, options) values
  ('hot_takes', 'Which gift would you rather get?', jsonb_build_array('A surprise present', 'Cash')),
  ('hot_takes', 'When should the tree go up?', jsonb_build_array('As early as November', 'Not until December')),
  ('hot_takes', 'Best part of Christmas dinner?', jsonb_build_array('The main course', 'Dessert')),
  ('hot_takes', 'Which job is worse?', jsonb_build_array('Untangling the lights', 'Wrapping the presents')),
  ('hot_takes', 'Christmas film night:', jsonb_build_array('The same classic every year', 'Something new')),
  ('hot_takes', 'Would you rather…', jsonb_build_array('Give the perfect gift', 'Get the perfect gift')),
  ('hot_takes', 'On Christmas Day, would you rather be…', jsonb_build_array('The cook', 'The dishwasher')),
  ('hot_takes', 'Christmas morning:', jsonb_build_array('Up early to open presents', 'Sleep in until noon')),
  ('hot_takes', 'Which sounds better?', jsonb_build_array('A snowy Christmas', 'A beach Christmas')),
  ('hot_takes', 'Best kind of Secret Santa gift?', jsonb_build_array('Funny', 'Useful')),
  ('hot_takes', 'Christmas music before December?', jsonb_build_array('Yes, bring it on', 'Absolutely not')),
  ('hot_takes', 'Would you rather wear, all day…', jsonb_build_array('An ugly Christmas jumper', 'Reindeer antlers')),
  ('hot_takes', 'Christmas leftovers:', jsonb_build_array('Even better the next day', 'Once was enough')),
  ('hot_takes', 'Which would you give up for a year?', jsonb_build_array('Christmas music', 'Christmas films')),
  ('hot_takes', 'For the family photo:', jsonb_build_array('Matching pyjamas', 'Wear what you like')),
  ('hot_takes', 'When should presents be opened?', jsonb_build_array('Christmas Eve', 'Christmas Day'))
on conflict (game_type, prompt) do nothing;
