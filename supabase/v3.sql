-- v3: guarda os campos completos da OS (o que o portal usa)
alter table public.ordens_servico add column if not exists extra jsonb not null default '{}'::jsonb;
create or replace function public.atendimento_os(p jsonb) returns bigint language plpgsql security definer set search_path = public as
$$ declare n bigint; o text := case when p->>'o' in ('Site','WhatsApp') then p->>'o' else 'Site' end; begin
  perform setval(pg_get_serial_sequence('public.ordens_servico','numero'), greatest(coalesce((select max(numero) from public.ordens_servico),1000),1000));
  insert into public.ordens_servico (titulo, setor, status, prioridade, condominio_id, unidade, origem, comentarios, historico, extra)
  values (left(p->>'t',300), coalesce(p->>'s','Administrativo'), 'Aberta', 'Média',
          (select id from public.condominios where nome = p->>'c' limit 1), left(p->>'un',80), o, '[]'::jsonb,
          jsonb_build_array(jsonb_build_object('t', to_char(now() at time zone 'America/Sao_Paulo','DD/MM HH24:MI'), 'x', 'OS aberta via ' || o)),
          jsonb_build_object('c', left(p->>'c',160), 'r', left(p->>'r',80)))
  returning numero into n;
  return n;
end $$;
revoke all on function public.atendimento_os(jsonb) from public;
grant execute on function public.atendimento_os(jsonb) to anon, authenticated;
select 'ok' as v3;
