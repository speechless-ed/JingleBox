-- Hot Takes scoring: 10 points for voting, plus 10 for being on the more popular side.
-- A tie counts as popular for both sides.

alter table public.votes
  add column points_awarded integer not null default 0 check (points_awarded in (0, 10, 20));

-- Rounds already scored under the old rule earned 10.
update public.votes v set points_awarded = 10
  from public.game_sessions s
  where s.id = v.session_id and v.round_number <= s.scored_round;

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

  with tally as (
    select option, count(*) as total from public.votes
    where session_id = v_session.id and round_number = v_session.current_round
    group by option
  )
  update public.votes v
    set points_awarded = case when tally.total = (select max(total) from tally) then 20 else 10 end
    from tally
    where v.session_id = v_session.id and v.round_number = v_session.current_round and v.option = tally.option;
  update public.players p set score = p.score + v.points_awarded
    from public.votes v
    where v.session_id = v_session.id and v.round_number = v_session.current_round and v.player_id = p.id;

  update public.game_sessions set scored_round = current_round where id = v_session.id;
end;
$$;

-- get_room_state reported a fixed 10 per voter. Change just that line so it reports the stored points.
do $$
declare
  v_old constant text := 'select v.player_id, 10 from public.votes v';
  v_definition text := pg_get_functiondef('public.get_room_state(uuid)'::regprocedure);
begin
  if position(v_old in v_definition) = 0 then raise exception 'get_room_state is not the expected version'; end if;
  execute replace(v_definition, v_old, 'select v.player_id, v.points_awarded from public.votes v');
end;
$$;
