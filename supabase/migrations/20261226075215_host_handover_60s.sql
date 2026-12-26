-- The host role now passes on after 60 seconds away, not 30, so a host can switch apps to share the invite.

do $$
declare
  v_old constant text := 'interval ''30 seconds''';
  v_definition text := pg_get_functiondef('public.get_room_state(uuid)'::regprocedure);
begin
  if position(v_old in v_definition) = 0 then raise exception 'get_room_state is not the expected version'; end if;
  execute replace(v_definition, v_old, 'interval ''60 seconds''');
end;
$$;
