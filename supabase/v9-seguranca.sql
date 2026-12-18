-- v9: reforço de segurança e proteção contra perda de dados (17/12/2026)
-- Pode rodar mais de uma vez sem problema. Rode tudo de uma vez no SQL Editor do Supabase.

-- 1) Visitante do site não lê mais a tabela de condomínios (só id e foto dos marcados para o site, pela função)
create or replace function public.site_condominios() returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'dados', jsonb_build_object('foto', c.dados->'foto'))), '[]'::jsonb)
   from public.condominios c where c.mostrar_no_site $$;
revoke all on function public.site_condominios() from public;
grant execute on function public.site_condominios() to anon, authenticated;
drop policy if exists cond_site on public.condominios;
revoke select on public.condominios from anon;

-- 2) Configurações: só quem é da equipe lê (antes, qualquer conta criada lia)
drop policy if exists cfg_ver on public.config;
create policy cfg_ver on public.config for select to authenticated using (public.meu_papel() is not null);

-- 3) Só a Administração geral pode APAGAR um condomínio (apagar leva junto moradores e documentos)
drop policy if exists cond_editar on public.condominios;
drop policy if exists cond_inserir on public.condominios;
drop policy if exists cond_alterar on public.condominios;
drop policy if exists cond_apagar on public.condominios;
create policy cond_inserir on public.condominios for insert to authenticated with check (public.meu_papel() in ('admin','gestor'));
create policy cond_alterar on public.condominios for update to authenticated using (public.meu_papel() in ('admin','gestor')) with check (public.meu_papel() in ('admin','gestor'));
create policy cond_apagar on public.condominios for delete to authenticated using (public.sou_admin());

-- 4) Foto da equipe: só imagem
create or replace function public.meus_dados(p jsonb) returns void language plpgsql security definer set search_path = public as
$$ begin
  if p ? 'foto' and length(coalesce(p->>'foto','')) > 250000 then raise exception 'foto grande demais'; end if;
  if p ? 'foto' and coalesce(p->>'foto','') <> '' and (p->>'foto') !~ '^data:image/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$' then raise exception 'foto inválida'; end if;
  update public.equipe set
    foto = case when p ? 'foto' then nullif(p->>'foto','') else foto end,
    whatsapp = case when p ? 'whatsapp' then left(nullif(p->>'whatsapp',''),40) else whatsapp end
  where user_id = auth.uid();
end $$;
revoke all on function public.meus_dados(jsonb) from public;
grant execute on function public.meus_dados(jsonb) to authenticated;

-- 5) Conversas do site: confere o formato e o tamanho do que chega (evita código malicioso e enxurrada)
create or replace function public.atendimento_salvar(p jsonb) returns void language plpgsql security definer set search_path = public as
$$ declare novas jsonb := coalesce(p->'novas','[]'::jsonb); m jsonb; begin
  if coalesce(p->>'id','') !~ '^c[0-9]{13}[a-z0-9]{1,8}$' then raise exception 'id inválido'; end if;
  if jsonb_typeof(novas) <> 'array' or jsonb_array_length(novas) > 30 then raise exception 'mensagens inválidas'; end if;
  for m in select * from jsonb_array_elements(novas) loop
    if jsonb_typeof(m) <> 'object' or coalesce(m->>'f','') not in ('me','bot') or length(coalesce(m->>'x','')) > 4000 or length(m::text) > 6000 then
      raise exception 'mensagem inválida'; end if;
  end loop;
  if (select count(*) from public.conversas where atualizado_em > now() - interval '1 minute') > 120 then raise exception 'muitas mensagens agora, tente em instantes'; end if;
  if exists (select 1 from public.conversas where id = p->>'id' and jsonb_array_length(mensagens) + jsonb_array_length(novas) > 600) then raise exception 'conversa longa demais'; end if;
  insert into public.conversas (id, nome, condominio, unidade, status, setor, os_numero, mensagens, atualizado_em)
  values (p->>'id', left(p->>'nome',80), left(p->>'cond',160), left(p->>'un',80), 'IA', left(p->>'setor',40),
          case when coalesce(p->>'os','') ~ '^[0-9]{1,9}$' then (p->>'os')::bigint end, novas, now())
  on conflict (id) do update set nome = coalesce(nullif(excluded.nome,''), conversas.nome),
    condominio = coalesce(nullif(excluded.condominio,''), conversas.condominio), unidade = coalesce(nullif(excluded.unidade,''), conversas.unidade),
    setor = coalesce(excluded.setor, conversas.setor), os_numero = coalesce(conversas.os_numero, excluded.os_numero),
    mensagens = conversas.mensagens || excluded.mensagens, atualizado_em = now();
end $$;
revoke all on function public.atendimento_salvar(jsonb) from public;
grant execute on function public.atendimento_salvar(jsonb) to anon, authenticated;

-- 6) OS abertas pelo site: no máximo 20 a cada 10 minutos (evita enxurrada de OS falsas)
create or replace function public.atendimento_os(p jsonb) returns bigint language plpgsql security definer set search_path = public as
$$ declare n bigint; o text := case when p->>'o' in ('Site','WhatsApp') then p->>'o' else 'Site' end; begin
  if (select count(*) from public.ordens_servico where origem in ('Site','WhatsApp') and criado_em > now() - interval '10 minutes') >= 20 then
    raise exception 'muitas OS agora, tente em instantes'; end if;
  perform setval(pg_get_serial_sequence('public.ordens_servico','numero'), greatest(coalesce((select max(numero) from public.ordens_servico),1000),1000));
  insert into public.ordens_servico (titulo, setor, status, prioridade, condominio_id, unidade, origem, comentarios, historico, extra)
  values (left(p->>'t',300), coalesce(left(p->>'s',40),'Administrativo'), 'Aberta', 'Média',
          (select id from public.condominios where nome = p->>'c' limit 1), left(p->>'un',80), o, '[]'::jsonb,
          jsonb_build_array(jsonb_build_object('t', to_char(now() at time zone 'America/Sao_Paulo','DD/MM HH24:MI'), 'x', 'OS aberta via ' || o)),
          jsonb_build_object('c', left(p->>'c',160), 'r', left(p->>'r',80)))
  returning numero into n;
  return n;
end $$;
revoke all on function public.atendimento_os(jsonb) from public;
grant execute on function public.atendimento_os(jsonb) to anon, authenticated;

-- 7) Histórico (lixeira): guarda a versão anterior de tudo o que for alterado ou apagado
create table if not exists public.historico (
  id bigint generated always as identity primary key,
  tabela text not null,
  operacao text not null,
  antes jsonb not null,
  quem uuid default auth.uid(),
  quem_email text,
  quando timestamptz not null default now()
);
create index if not exists historico_quando on public.historico (quando desc);
alter table public.historico enable row level security;
drop policy if exists hist_ver on public.historico;
create policy hist_ver on public.historico for select to authenticated using (public.sou_admin());
revoke all on public.historico from anon, authenticated;
grant select on public.historico to authenticated;

create or replace function public.guardar_historico() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  insert into public.historico (tabela, operacao, antes, quem_email)
  values (tg_table_name, tg_op, to_jsonb(old), (select email from public.equipe where user_id = auth.uid()));
  if random() < 0.01 then delete from public.historico where quando < now() - interval '180 days'; end if;
  return old;
end $$;
revoke all on function public.guardar_historico() from public;

do $$ declare t text; begin
  foreach t in array array['condominios','moradores','documentos','ordens_servico','equipe','config'] loop
    execute format('drop trigger if exists hist on public.%I', t);
    execute format('create trigger hist after update or delete on public.%I for each row execute function public.guardar_historico()', t);
  end loop;
  -- conversas mudam a cada mensagem: guarda só quando alguém apaga
  drop trigger if exists hist on public.conversas;
  create trigger hist after delete on public.conversas for each row execute function public.guardar_historico();
end $$;

-- 8) Documentos de um condomínio salvos de uma vez só (se der erro no meio, nada se perde)
create or replace function public.documentos_salvar(p_cond text, p_docs jsonb) returns void language plpgsql set search_path = public as
$$ begin
  if public.meu_papel() not in ('admin','gestor','atend') then raise exception 'sem permissão'; end if;
  delete from public.documentos where condominio_id = p_cond;
  insert into public.documentos (condominio_id, titulo, texto, ordem)
  select p_cond, coalesce(nullif(d->>'t',''),'Documento'), coalesce(d->>'x',''), (o - 1)::int
  from jsonb_array_elements(coalesce(p_docs,'[]'::jsonb)) with ordinality as x(d, o);
end $$;
revoke all on function public.documentos_salvar(text, jsonb) from public;
grant execute on function public.documentos_salvar(text, jsonb) to authenticated;

-- 9) Nunca ficar sem nenhuma Administração geral (evita perder o acesso ao painel)
create or replace function public.manter_um_admin() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if old.papel = 'admin' and (tg_op = 'DELETE' or new.papel <> 'admin')
     and (select count(*) from public.equipe where papel = 'admin' and user_id <> old.user_id) = 0 then
    raise exception 'Precisa ficar pelo menos uma pessoa com Administração geral';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.manter_um_admin() from public;
drop trigger if exists um_admin on public.equipe;
create trigger um_admin before update or delete on public.equipe for each row execute function public.manter_um_admin();

-- 10) Funções internas: visitante não usa
revoke execute on function public.meu_papel(), public.meu_setor(), public.sou_admin() from public, anon;
grant execute on function public.meu_papel(), public.meu_setor(), public.sou_admin() to authenticated;

select 'ok' as v9;
