-- Rooms expire after 24 hours. They, their players and their games are now deleted when someone next creates a room.

create function private.purge_expired_rooms()
returns void language sql security definer set search_path = '' as $$
  delete from public.rooms where id in (
    select id from public.rooms where expires_at <= now() limit 50 for update skip locked
  );
$$;
revoke all on function private.purge_expired_rooms() from public;

create or replace function public.create_room(p_display_name text)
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
  perform private.purge_expired_rooms();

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
