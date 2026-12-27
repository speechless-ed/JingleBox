-- Say "closed" for a deleted room, and drop a leaver's vote from the open round.

CREATE OR REPLACE FUNCTION public.get_room_state(p_room_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me public.players;
  v_host uuid;
  v_stale boolean;
  v_host_gone boolean;
  v_unscored uuid;
begin
  select * into v_me from public.players
    where room_id = p_room_id and user_id = auth.uid() and left_at is null;
  if not found then
    -- Expired rooms get deleted, and their players with them.
    if not exists (select 1 from public.rooms where id = p_room_id) then raise exception 'ROOM_CLOSED'; end if;
    raise exception 'NOT_IN_ROOM';
  end if;

  select host_player_id into v_host from public.rooms where id = p_room_id;
  v_stale := v_me.last_seen_at <= now() - interval '20 seconds';
  v_host_gone := v_host is distinct from v_me.id and not exists (
    select 1 from public.players
    where id = v_host and left_at is null and last_seen_at > now() - interval '60 seconds'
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
    where id = v_host and left_at is null and last_seen_at > now() - interval '60 seconds'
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
                  select v.player_id, v.points_awarded from public.votes v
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
$function$;

CREATE OR REPLACE FUNCTION public.leave_room(p_room_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- A vote in a round that is still open leaves with the player, so it can't sway the bonus.
  delete from public.votes v using public.game_sessions s
    where s.id = v.session_id and s.room_id = p_room_id and s.ended_at is null
      and v.round_number = s.current_round and v.player_id = v_player
      and private.round_phase(s.status, s.round_ends_at) = 'question';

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
$function$;
