-- v8b: visitante do site vê só id e foto dos condomínios marcados para o site (nada de e-mails, contratos etc.)
create or replace function public.site_condominios() returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'dados', jsonb_build_object('foto', c.dados->'foto'))), '[]'::jsonb)
   from public.condominios c where c.mostrar_no_site $$;
revoke all on function public.site_condominios() from public;
grant execute on function public.site_condominios() to anon, authenticated;
drop policy if exists cond_site on public.condominios;
