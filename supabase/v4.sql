-- v4: número da próxima OS para toda a equipe (financeiro e manutenção não veem todas)
create or replace function public.os_maximo() returns bigint language sql stable security definer set search_path = public as
$$ select coalesce(max(numero),1000) from public.ordens_servico $$;
revoke all on function public.os_maximo() from public;
grant execute on function public.os_maximo() to authenticated;
select 'ok' as v4;
