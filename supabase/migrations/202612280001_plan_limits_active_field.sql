-- Corrige retail_private.enforce_plan_limits (202611060004): leía new.active también en sucursales,
-- personas e invitaciones, que no tienen ese campo, y rechazaba el alta con
-- «record "new" has no field "active"». Crear un comercio fallaba por el mismo motivo.
-- Solo reemplaza la función: conserva disparadores, permisos, límites y mensajes. No modifica datos.
begin;

create or replace function retail_private.enforce_plan_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cap integer; used integer; label text;
begin
 -- Condición anidada: PL/pgSQL resuelve todos los campos de una expresión, y solo retail_registers tiene «active».
 if tg_table_name = 'retail_registers' then
  if not new.active or (tg_op = 'UPDATE' and old.active) then return new; end if;
 end if;
 cap := retail_private.plan_limit(new.store_id, case tg_table_name when 'retail_branches' then 'branches' when 'retail_registers' then 'registers' else 'users' end);
 if cap is null then return new; end if;
 -- Dos altas simultáneas no pasan juntas el límite.
 perform pg_advisory_xact_lock(hashtextextended('plan-limit:' || new.store_id::text || tg_table_name, 0));
 if tg_table_name = 'retail_branches' then
  select count(*) into used from public.retail_branches where store_id = new.store_id; label := 'sucursales';
 elsif tg_table_name = 'retail_registers' then
  select count(*) into used from public.retail_registers where store_id = new.store_id and active and id <> new.id; label := 'cajas activas';
 elsif tg_table_name = 'retail_members' then
  select count(*) into used from public.retail_members where store_id = new.store_id; label := 'personas con acceso';
 else
  select (select count(*) from public.retail_members where store_id = new.store_id)
   + (select count(*) from public.retail_invitations where store_id = new.store_id) into used;
  label := 'personas con acceso (contando invitaciones pendientes)';
 end if;
 if used >= cap then
  raise exception 'Tu plan permite hasta % %. Para agregar más, pedí un cambio de plan', cap, label using errcode = 'P0001';
 end if;
 return new;
end;
$$;

commit;
