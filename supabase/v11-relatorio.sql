-- v11: relatório de ACESSOS a cada 3 dias (quem da equipe entrou no painel e quando).
-- Grava no banco (o que também evita a pausa do plano grátis). Só a Administração geral lê.
-- Funciona sozinho (não depende da v9/v10). Pode rodar mais de uma vez.
create table if not exists public.relatorios (
  id bigint generated always as identity primary key,
  gerado_em timestamptz not null default now(),
  origem text not null default 'automático',
  dados jsonb not null
);
alter table public.relatorios add column if not exists manter boolean not null default false;
alter table public.relatorios enable row level security;
drop policy if exists rel_ver on public.relatorios;
create policy rel_ver on public.relatorios for select to authenticated using (public.sou_admin());
revoke all on public.relatorios from anon, authenticated;
grant select on public.relatorios to authenticated;

-- Chamada pela rotina automática (sem login). No máximo 1 por dia. Não devolve nada além de 'ok':
-- os nomes ficam só no banco, protegidos.
create or replace function public.gerar_relatorio() returns text language plpgsql security definer set search_path = public, auth as
$$ declare desde timestamptz; begin
  if exists (select 1 from public.relatorios where gerado_em > now() - interval '20 hours') then return 'já gerado hoje'; end if;
  desde := coalesce((select max(gerado_em) from public.relatorios), now() - interval '3 days');
  insert into public.relatorios (dados) values (jsonb_build_object(
    'desde', desde, 'ate', now(),
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object(
        'nome', e.nome, 'email', e.email, 'papel', e.papel,
        'ultimo_login', u.last_sign_in_at,
        'ultima_atividade', greatest(u.last_sign_in_at, (select max(s.updated_at) from auth.sessions s where s.user_id = e.user_id)),
        'entradas', (select count(*) from auth.audit_log_entries a where a.created_at >= desde and a.payload->>'actor_id' = e.user_id::text and a.payload->>'action' = 'login'))
      order by e.nome) from public.equipe e left join auth.users u on u.id = e.user_id), '[]'::jsonb),
    'entradas', coalesce((select jsonb_agg(jsonb_build_object('nome', e.nome, 'quando', a.created_at) order by a.created_at desc)
      from (select * from auth.audit_log_entries where created_at >= desde and payload->>'action' = 'login' order by created_at desc limit 300) a
      join public.equipe e on e.user_id::text = a.payload->>'actor_id'), '[]'::jsonb),
    'conversas_site', (select count(*) from public.conversas where atualizado_em >= desde),
    'os_site', (select count(*) from public.ordens_servico where origem in ('Site','WhatsApp') and criado_em >= desde)));
  -- guarda os 10 mais recentes; os marcados "manter" nunca são apagados sozinhos
  delete from public.relatorios where not manter and id not in (select id from public.relatorios order by gerado_em desc limit 10);
  return 'ok';
end $$;
revoke all on function public.gerar_relatorio() from public;
grant execute on function public.gerar_relatorio() to anon, authenticated;

-- Para a tela "Relatórios" do painel (só Administração geral)
create or replace function public.painel_relatorios() returns jsonb language sql stable security definer set search_path = public as
$$ select case when public.sou_admin() then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'em', gerado_em, 'manter', manter, 'd', dados) order by gerado_em desc)
          from public.relatorios r), '[]'::jsonb) end $$;
revoke all on function public.painel_relatorios() from public;
grant execute on function public.painel_relatorios() to authenticated;

-- Administração geral: marcar para manter ou apagar um relatório
create or replace function public.relatorio_manter(p_id bigint, p_manter boolean) returns void language plpgsql security definer set search_path = public as
$$ begin
  if not public.sou_admin() then raise exception 'sem permissão'; end if;
  update public.relatorios set manter = p_manter where id = p_id;
end $$;
create or replace function public.relatorio_apagar(p_id bigint) returns void language plpgsql security definer set search_path = public as
$$ begin
  if not public.sou_admin() then raise exception 'sem permissão'; end if;
  delete from public.relatorios where id = p_id;
end $$;
revoke all on function public.relatorio_manter(bigint, boolean) from public;
revoke all on function public.relatorio_apagar(bigint) from public;
grant execute on function public.relatorio_manter(bigint, boolean) to authenticated;
grant execute on function public.relatorio_apagar(bigint) to authenticated;
select public.gerar_relatorio() as v11;
