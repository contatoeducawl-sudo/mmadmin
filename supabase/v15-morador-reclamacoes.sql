-- v15: aplicativo do morador (7 dias de cada ambiente pelo QR Code) e reclamações para a administração (01/01/2027)
-- Rode tudo de uma vez no SQL Editor do Supabase, depois da v12, v13 e v14. Pode rodar mais de uma vez.

-- 1) Página do QR Code: passa a mostrar os últimos 7 dias do ambiente (só o primeiro nome, sem fotos nem observações)
create or replace function public.limpeza_publico(p_cod text, p_area text) returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare c record; a jsonb; g jsonb; ex jsonb; ps jsonb; h date := (now() at time zone 'America/Sao_Paulo')::date; begin
  select l.condominio_id as id, k.nome into c from public.limpeza_condominios l join public.condominios k on k.id = l.condominio_id where l.cod = p_cod;
  if not found then raise exception 'Este QR Code não corresponde a nenhuma área cadastrada.'; end if;
  select json into a from public.limpeza_dados where condominio_id = c.id and tipo = 'area' and id = p_area and not apagado;
  if a is null then raise exception 'Este QR Code não corresponde a nenhuma área cadastrada.'; end if;
  select json into g from public.limpeza_dados where condominio_id = c.id and tipo = 'geral' and not apagado;
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'k',d.json->'k','area',d.json->'area','rot',d.json->'rot','data',d.json->'data','slot',d.json->'slot','prazo',d.json->'prazo','por',d.json->'por','ini',d.json->'ini','fim',d.json->'fim','ts',d.json->'ts',
      'itens','[]'::jsonb,'antes','[]'::jsonb,'depois','[]'::jsonb,'obs','','st',d.json->'st')
      || case when d.json ? 'conf' then jsonb_build_object('conf',jsonb_build_object('por',d.json->'conf'->'por','motivo','','nota','','fotos','[]'::jsonb)) else '{}'::jsonb end),'[]'::jsonb) into ex
  from public.limpeza_dados d where d.condominio_id = c.id and d.tipo = 'ex' and not d.apagado and d.json->>'area' = p_area
    and (d.dia >= h - 6 or (d.json->>'st' <> 'ref' and not exists (select 1 from public.limpeza_dados n where n.condominio_id = c.id and n.tipo = 'ex' and not n.apagado
      and n.json->>'rot' = d.json->>'rot' and n.json->>'st' <> 'ref' and (n.dia, n.id) > (d.dia, d.id))));
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'nome',case when (d.json->>'terc') = 'true' then d.json->>'nome' else split_part(d.json->>'nome',' ',1) end,'papel',d.json->'papel','func','')),'[]'::jsonb) into ps
  from public.limpeza_dados d where d.condominio_id = c.id and d.tipo = 'pessoa' and not d.apagado
    and (d.id in (select r->>'resp' from jsonb_array_elements(a->'rots') r) or d.id in (select e->>'por' from jsonb_array_elements(ex) e) or d.id in (select e->'conf'->>'por' from jsonb_array_elements(ex) e));
  return jsonb_build_object('v',2,'off','[]'::jsonb,'inicio',g->'inicio','cond',jsonb_build_object('nome',c.nome,'end','','sind',''),'cfg',jsonb_build_object('reqQR',false),'pessoas',ps,'areas',jsonb_build_array(a),'ex',ex,'oc','[]'::jsonb,'sess',null);
end $$;

-- 2) Reclamações do morador, do zelador e do condomínio. Só a administração lê todas; quem reclamou vê só as próprias.
create table if not exists public.reclamacoes (
  id bigint generated always as identity primary key,
  cod text not null unique default replace(gen_random_uuid()::text,'-',''),   -- senha do morador para acompanhar a resposta
  condominio_id text not null references public.condominios(id) on delete cascade,
  origem text not null check (origem in ('morador','zelador','condominio')),
  user_id uuid references auth.users(id) on delete set null,
  autor text,
  nome text not null default '',
  contato text not null default '',
  area_id text,
  local text not null default '',
  assunto text not null,
  texto text not null,
  status text not null default 'aberta' check (status in ('aberta','andamento','resolvida')),
  resposta text not null default '',
  respondido_por text,
  respondido_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists reclamacoes_cond on public.reclamacoes (condominio_id, criado_em desc);
alter table public.reclamacoes enable row level security;
revoke all on public.reclamacoes from anon, authenticated;
grant select on public.reclamacoes to authenticated;
drop policy if exists recl_ver on public.reclamacoes;
create policy recl_ver on public.reclamacoes for select to authenticated using (public.meu_papel() in ('admin','gestor','atend'));

create or replace function public.reclamacao_criar(p_cond text, p_origem text, p_autor text, p_nome text, p_area text, p jsonb) returns text language plpgsql security definer set search_path = public as
$$ declare t text := left(btrim(coalesce(p->>'texto','')),1500); a text := left(btrim(coalesce(p->>'assunto','')),60); l text := ''; c text; begin
  if length(t) < 3 then raise exception 'Conte o que aconteceu.'; end if;
  perform pg_advisory_xact_lock(hashtext('reclamacao:'||p_cond));
  if (select count(*) from public.reclamacoes where condominio_id = p_cond and origem = p_origem and criado_em > now() - interval '10 minutes') >= 15
    or (select count(*) from public.reclamacoes where condominio_id = p_cond and origem = p_origem and criado_em > now() - interval '1 day') >= 150 then raise exception 'Muitas reclamações agora. Tente de novo mais tarde.'; end if;
  if p_area is not null then
    select left(json->>'nome',120) into l from public.limpeza_dados where condominio_id = p_cond and tipo = 'area' and id = p_area and not apagado;
    if l is null then raise exception 'Este lugar não está mais cadastrado.'; end if;
  end if;
  insert into public.reclamacoes (condominio_id, origem, user_id, autor, nome, contato, area_id, local, assunto, texto)
  values (p_cond, p_origem, case when p_origem <> 'morador' then auth.uid() end, p_autor, left(btrim(coalesce(p_nome,'')),80), left(btrim(coalesce(p->>'contato','')),80), p_area, l, case when a = '' then 'Outro' else a end, t) returning cod into c;
  return c;
end $$;
revoke all on function public.reclamacao_criar(text,text,text,text,text,jsonb) from public, anon, authenticated;

-- o que a pessoa que reclamou pode ver
create or replace function public.reclamacao_json(r public.reclamacoes) returns jsonb language sql stable set search_path = public as
$$ select jsonb_build_object('cod',r.cod,'cond',(select nome from public.condominios where id = r.condominio_id),'local',r.local,'assunto',r.assunto,'texto',r.texto,'status',r.status,'resposta',r.resposta,'criado_em',r.criado_em,'respondido_em',r.respondido_em) $$;
revoke all on function public.reclamacao_json(public.reclamacoes) from public, anon, authenticated;

-- morador: pelo QR Code do lugar, sem login
create or replace function public.reclamacao_morador(p_cod text, p_area text, p jsonb) returns text language plpgsql security definer set search_path = public as
$$ declare c text; begin
  select condominio_id into c from public.limpeza_condominios where cod = p_cod;
  if c is null or p_area is null then raise exception 'Este QR Code não corresponde a nenhuma área cadastrada.'; end if;
  return public.reclamacao_criar(c, 'morador', null, p->>'nome', p_area, p);
end $$;
revoke all on function public.reclamacao_morador(text,text,jsonb) from public;
grant execute on function public.reclamacao_morador(text,text,jsonb) to anon, authenticated;

create or replace function public.reclamacao_morador_ver(p_cods text[]) returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(jsonb_agg(public.reclamacao_json(r) order by r.criado_em desc),'[]'::jsonb) from public.reclamacoes r where r.origem = 'morador' and r.cod = any(p_cods[1:20]) $$;
revoke all on function public.reclamacao_morador_ver(text[]) from public;
grant execute on function public.reclamacao_morador_ver(text[]) to anon, authenticated;

-- zelador (link de autorização) e responsável do condomínio (área do condomínio)
create or replace function public.reclamacao_enviar(p_cond text, p jsonb) returns text language plpgsql security definer set search_path = public as
$$ declare q jsonb := public.limpeza_quem(p_cond); begin
  if coalesce(q->>'papel','') = 'zelador' and (q->>'mm')::boolean is false then return public.reclamacao_criar(p_cond, 'zelador', q->>'id', q->>'nome', nullif(p->>'area',''), p); end if;
  if public.fin_meu_cond(p_cond) then
    return public.reclamacao_criar(p_cond, 'condominio', null, (select nome from public.fin_acessos where user_id = auth.uid() and tipo = 'condominio' and ativo and condominio_id = p_cond limit 1), null, p);
  end if;
  raise exception 'O seu acesso não permite enviar reclamação.' using errcode = '42501';
end $$;
revoke all on function public.reclamacao_enviar(text,jsonb) from public, anon;
grant execute on function public.reclamacao_enviar(text,jsonb) to authenticated;

create or replace function public.reclamacao_minhas(p_cond text) returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare q jsonb := public.limpeza_quem(p_cond); z boolean := coalesce(q->>'papel','') = 'zelador' and (q->>'mm')::boolean is false; c boolean := public.fin_meu_cond(p_cond); begin
  if not z and not c then raise exception 'O seu acesso não abre esta área.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(public.reclamacao_json(r) order by r.criado_em desc),'[]'::jsonb) from (select * from public.reclamacoes r
    where r.condominio_id = p_cond and ((z and r.origem = 'zelador' and r.autor = q->>'id') or (c and r.origem = 'condominio')) order by criado_em desc limit 50) r);
end $$;
revoke all on function public.reclamacao_minhas(text) from public, anon;
grant execute on function public.reclamacao_minhas(text) to authenticated;

-- administração responde
create or replace function public.reclamacao_responder(p_id bigint, p_status text, p_resposta text) returns void language plpgsql security definer set search_path = public as
$$ begin
  if coalesce(public.meu_papel(),'') not in ('admin','gestor','atend') then raise exception 'O seu acesso não permite responder.' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('aberta','andamento','resolvida') then raise exception 'Escolha a situação.'; end if;
  update public.reclamacoes set status = p_status, resposta = left(btrim(coalesce(p_resposta,'')),1500), respondido_por = (select nome from public.equipe where user_id = auth.uid()), respondido_em = now() where id = p_id;
  if not found then raise exception 'Reclamação não encontrada.'; end if;
end $$;
revoke all on function public.reclamacao_responder(bigint,text,text) from public, anon;
grant execute on function public.reclamacao_responder(bigint,text,text) to authenticated;

drop trigger if exists hist on public.reclamacoes;
create trigger hist after update or delete on public.reclamacoes for each row execute function public.guardar_historico();

select 'ok' as v15;
