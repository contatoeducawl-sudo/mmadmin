-- v6: avisos em tempo real quando algo muda (cada pessoa só recebe o que pode ver)
do $$ begin
  if not exists (select 1 from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if;
end $$;
do $$ declare t text; begin
  foreach t in array array['equipe','condominios','documentos','ordens_servico','conversas','moradores','config'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
