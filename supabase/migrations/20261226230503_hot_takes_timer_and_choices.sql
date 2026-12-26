-- Hot Takes gets a 20 second timer and up to four choices. In both games a player can change
-- their pick until the round closes.

create or replace function private.round_deadline(p_game text)
returns timestamptz language sql stable set search_path = '' as $$
  select now() + interval '20 seconds';
$$;

alter table public.votes drop constraint votes_option_check;
alter table public.votes add constraint votes_option_check check (option between 0 and 3);

create or replace function public.submit_answer(p_room_id uuid, p_round integer, p_option integer)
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

  -- 100 for a right answer, plus up to 50 for speed. A changed answer is timed from the change,
  -- so tapping early and switching later earns nothing extra. Repeating a pick keeps its time.
  v_left := least(20, greatest(0, extract(epoch from v_session.round_ends_at - clock_timestamp())));
  insert into public.answers as a (session_id, player_id, round_number, answer, points_awarded)
    values (v_session.id, v_player, v_session.current_round, p_option,
      case when p_option = v_correct then 100 + floor(50 * v_left / 20)::integer else 0 end)
    on conflict (session_id, round_number, player_id) do update
      set answer = excluded.answer, points_awarded = excluded.points_awarded, submitted_at = excluded.submitted_at
      where a.answer <> excluded.answer;
  if found then
    update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
  end if;
end;
$$;

create or replace function public.submit_vote(p_room_id uuid, p_round integer, p_option integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_player uuid;
  v_session public.game_sessions;
  v_options integer;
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
     or v_session.current_round is distinct from p_round
     or v_session.round_ends_at <= clock_timestamp() then
    raise exception 'ROUND_CLOSED';
  end if;

  select jsonb_array_length(options) into v_options from public.questions
    where id = v_session.question_ids[v_session.current_round];
  if not found or p_option is null or p_option < 0 or p_option >= v_options then
    raise exception 'INVALID_ANSWER';
  end if;

  insert into public.votes as v (session_id, player_id, round_number, option)
    values (v_session.id, v_player, v_session.current_round, p_option)
    on conflict (session_id, round_number, player_id) do update
      set option = excluded.option, submitted_at = excluded.submitted_at
      where v.option <> excluded.option;
  if found then
    update public.rooms set updated_at = clock_timestamp() where id = p_room_id;
  end if;
end;
$$;

-- The team's multiple choice questions. One replaces an earlier two-choice version.
insert into public.questions (game_type, prompt, options)
select 'hot_takes', prompt, options::jsonb from (values
  ('Best Christmas meal?', '["Jollof and chicken", "Fried rice and chicken", "Fufu and soup", "Waakye"]'),
  ('Best Christmas drink?', '["Sobolo", "Malt", "Soft drinks", "Fresh juice"]'),
  ('What makes Christmas food special?', '["The taste", "Eating with family", "Cooking together", "Having more than usual"]'),
  ('Which deserves the biggest portion?', '["Rice", "Chicken", "Salad", "Plantain"]'),
  ('Best kind of Secret Santa gift?', '["Funny", "Useful", "Personalised", "Expensive"]'),
  ('What would you rather receive?', '["Cash", "Clothes", "Gadgets", "A surprise gift"]'),
  ('What''s the best way to give a gift?', '["A surprise delivery", "Wrapped beautifully", "Hand it over personally", "Give it anonymously"]'),
  ('What''s the worst Christmas gift?', '["Something you already own", "Something you cannot use", "A gift you don''t like", "No gift at all"]'),
  ('How would you spend Christmas Day?', '["At home with family", "Out with friends", "Travelling", "At a party"]'),
  ('Best Christmas entertainment?', '["Music and dancing", "Movies", "Games", "Going out"]'),
  ('Where would you rather spend Christmas?', '["Accra", "Your hometown", "At the beach", "Outside Ghana"]'),
  ('What''s the most exciting part of Christmas?', '["Christmas Eve", "Christmas morning", "Christmas lunch", "Christmas night"]'),
  ('What''s the most stressful part of Christmas in Ghana?', '["Buying gifts", "Preparing food", "Travelling", "Traffic"]'),
  ('Which Christmas experience would you choose?', '["A big family gathering", "A beach party", "A street carnival", "A quiet day at home"]'),
  ('What''s the best part of Detty December?', '["Concerts", "Parties", "Visiting new places", "Meeting people"]'),
  ('Which Christmas tradition should never disappear?', '["Family gatherings", "Church celebrations", "Gift exchanges", "Christmas meals"]'),
  ('If Santa gave you one extra gift, what would you choose?', '["A new phone", "A laptop", "GH₵10,000", "A free holiday"]'),
  ('Who is most likely to finish the Christmas food first?', '["Dad", "Mum", "The children", "The person who didn''t cook"]'),
  ('If you could cancel one Christmas responsibility, what would it be?', '["Shopping", "Cooking", "Cleaning", "Visiting relatives"]'),
  ('What would you do with an unexpected Christmas bonus?', '["Save it", "Spend it", "Invest it", "Travel"]')
) as team (prompt, options)
on conflict (game_type, prompt) do update set options = excluded.options;
