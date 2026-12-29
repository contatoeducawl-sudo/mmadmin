-- v13: monitoramento da limpeza por condomínio e por ambiente (29/12/2026)
-- Rode tudo de uma vez no SQL Editor do Supabase. Pode rodar mais de uma vez. Precisa da v9 já rodada.
-- Tudo passa pelas funções limpeza_*: quem é de fora só enxerga a página pública de um ambiente (a do QR Code).

-- 1) Tabelas
create table if not exists public.limpeza_condominios (
  condominio_id text primary key references public.condominios(id) on delete cascade,
  cod text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,12),   -- código que vai no QR Code
  versao bigint not null default 0,
  criado_em timestamptz not null default now()
);
-- tipo: geral (regras), pessoa, area (ambiente ligado), off (desligado), ex (limpeza registrada), oc (ocorrência)
create table if not exists public.limpeza_dados (
  condominio_id text not null references public.condominios(id) on delete cascade,
  tipo text not null check (tipo in ('geral','pessoa','area','off','ex','oc')),
  id text not null check (id ~ '^[A-Za-z0-9_.-]{1,80}$'),
  json jsonb not null,
  dia date,
  versao bigint not null,
  apagado boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (condominio_id, tipo, id)
);
create index if not exists limpeza_dados_versao on public.limpeza_dados (condominio_id, versao);
create index if not exists limpeza_dados_dia on public.limpeza_dados (condominio_id, tipo, dia);
-- acesso do zelador e da equipe de limpeza (não são da equipe da MM e não veem mais nada do portal)
create table if not exists public.limpeza_acessos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  condominio_id text not null references public.condominios(id) on delete cascade,
  pessoa_id text not null,
  criado_em timestamptz not null default now()
);
create index if not exists limpeza_acessos_pessoa on public.limpeza_acessos (condominio_id, pessoa_id);

alter table public.limpeza_condominios enable row level security;
alter table public.limpeza_dados enable row level security;
alter table public.limpeza_acessos enable row level security;
revoke all on public.limpeza_condominios, public.limpeza_dados, public.limpeza_acessos from anon, authenticated;
-- leitura direta só para a cópia de segurança da Administração geral; gravação, só pelas funções
grant select on public.limpeza_condominios, public.limpeza_dados to authenticated;
drop policy if exists limp_cond_ver on public.limpeza_condominios;
drop policy if exists limp_dados_ver on public.limpeza_dados;
create policy limp_cond_ver on public.limpeza_condominios for select to authenticated using (public.sou_admin());
create policy limp_dados_ver on public.limpeza_dados for select to authenticated using (public.sou_admin());

-- 2) Quem é a pessoa neste condomínio. Administração geral e Gestor administram; Atendente e Manutenção conferem como o zelador.
create or replace function public.limpeza_quem(p_cond text) returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare e record; p jsonb; begin
  if auth.uid() is null then return null; end if;
  select nome, papel into e from public.equipe where user_id = auth.uid();
  if found then
    if e.papel in ('admin','gestor') then return jsonb_build_object('id','mm-'||auth.uid(),'nome',e.nome,'papel','admin','mm',true); end if;
    if e.papel in ('atend','man') then return jsonb_build_object('id','mm-'||auth.uid(),'nome',e.nome,'papel','zelador','mm',true); end if;
    return null;
  end if;
  select d.json into p from public.limpeza_acessos a join public.limpeza_dados d
    on d.condominio_id = a.condominio_id and d.tipo = 'pessoa' and d.id = a.pessoa_id and not d.apagado
   where a.user_id = auth.uid() and a.condominio_id = p_cond;
  if p is null then return null; end if;
  return jsonb_build_object('id',p->>'id','nome',p->>'nome','papel',p->>'papel','mm',false);
end $$;
revoke all on function public.limpeza_quem(text) from public, anon, authenticated;

create or replace function public.limpeza_pode(p_cond text) returns boolean language sql stable security definer set search_path = public as
$$ select public.limpeza_quem(p_cond) is not null $$;
revoke all on function public.limpeza_pode(text) from public, anon;
grant execute on function public.limpeza_pode(text) to authenticated;

-- 3) Quem entrou e o que pode abrir
create or replace function public.limpeza_eu() returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare a record; q jsonb; begin
  if auth.uid() is null then return null; end if;
  if exists (select 1 from public.equipe where user_id = auth.uid()) then
    return public.limpeza_quem('');
  end if;
  select condominio_id into a from public.limpeza_acessos where user_id = auth.uid();
  if not found then return null; end if;
  q := public.limpeza_quem(a.condominio_id);
  return case when q is null then null else q || jsonb_build_object('cond', a.condominio_id) end;
end $$;
revoke all on function public.limpeza_eu() from public, anon;
grant execute on function public.limpeza_eu() to authenticated;

-- 4) Resumo de todos os condomínios (só a equipe da MM)
create or replace function public.limpeza_resumo() returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare h date := (now() at time zone 'America/Sao_Paulo')::date; begin
  if coalesce((public.limpeza_quem('')->>'mm')::boolean, false) is not true then raise exception 'O seu acesso não abre esta área.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'nome',c.nome,'bairro',c.bairro,
      'areas',coalesce(x.areas,0),'hoje',coalesce(x.hoje,0),'conferir',coalesce(x.conferir,0),'refazer',coalesce(x.refazer,0),'ocorrencias',coalesce(x.oc,0),'ultimo',x.ultimo) order by c.nome),'[]'::jsonb)
    from public.condominios c left join (
      select d.condominio_id,
        count(*) filter (where tipo='area') as areas,
        count(distinct json->>'k') filter (where tipo='ex' and dia=h) as hoje,
        count(*) filter (where tipo='ex' and json->>'st'='conf') as conferir,
        count(*) filter (where tipo='ex' and dia=h and json->>'st'='ref' and not exists (
          select 1 from public.limpeza_dados n where n.condominio_id=d.condominio_id and n.tipo='ex' and not n.apagado and n.dia=h
            and n.json->>'k'=d.json->>'k' and (n.json->>'ts')::bigint > (d.json->>'ts')::bigint)) as refazer,
        count(*) filter (where tipo='oc' and json->>'st'='aberta') as oc,
        max(dia) filter (where tipo='ex') as ultimo
      from public.limpeza_dados d where not apagado and (tipo in ('area','oc') or (tipo='ex' and dia > h - 45)) group by d.condominio_id) x on x.condominio_id = c.id);
end $$;
revoke all on function public.limpeza_resumo() from public, anon;
grant execute on function public.limpeza_resumo() to authenticated;

-- 5) Ler: na primeira vez, o cadastro e os últimos dias; depois, só o que mudou
create or replace function public.limpeza_ler(p_cond text, p_desde bigint default 0, p_dias int default 45) returns jsonb language plpgsql security definer set search_path = public as
$$ declare q jsonb := public.limpeza_quem(p_cond); c record; l record; itens jsonb; corte date; begin
  if q is null then raise exception 'O seu acesso não abre este condomínio.' using errcode = '42501'; end if;
  select nome, endereco, bairro into c from public.condominios where id = p_cond;
  if not found then raise exception 'Condomínio não encontrado.'; end if;
  insert into public.limpeza_condominios (condominio_id) values (p_cond) on conflict do nothing;
  select cod, versao into l from public.limpeza_condominios where condominio_id = p_cond;
  corte := (now() at time zone 'America/Sao_Paulo')::date - least(greatest(coalesce(p_dias,45),1),800);
  select coalesce(jsonb_agg(case when d.apagado then jsonb_build_object('t',d.tipo,'id',d.id,'x',1) else jsonb_build_object('t',d.tipo,'id',d.id,'j',d.json) end order by d.criado_em, d.id),'[]'::jsonb) into itens
  from public.limpeza_dados d
  where d.condominio_id = p_cond and d.versao <= l.versao and (
    (coalesce(p_desde,0) > 0 and d.versao > p_desde) or
    (coalesce(p_desde,0) = 0 and not d.apagado and (d.tipo <> 'ex' and (d.tipo <> 'oc' or d.dia >= corte or d.json->>'st' = 'aberta') or d.dia >= corte
      -- serviço feito a cada tantos dias: a última vez entra mesmo se for antiga
      or (d.tipo = 'ex' and d.json->>'st' <> 'ref' and not exists (select 1 from public.limpeza_dados n where n.condominio_id = p_cond and n.tipo = 'ex' and not n.apagado
          and n.json->>'rot' = d.json->>'rot' and n.json->>'st' <> 'ref' and (n.dia, n.id) > (d.dia, d.id))))));
  return jsonb_build_object('versao',l.versao,'cod',l.cod,'desde',corte,'eu',q,'cond',jsonb_build_object('nome',c.nome,'end',concat_ws(', ',nullif(c.endereco,''),nullif(c.bairro,''))),
    'mm',(select coalesce(jsonb_object_agg('mm-'||user_id,nome),'{}'::jsonb) from public.equipe),'itens',itens);
end $$;
revoke all on function public.limpeza_ler(text,bigint,int) from public, anon;
grant execute on function public.limpeza_ler(text,bigint,int) to authenticated;

-- 6) Gravar: o banco confere o que cada perfil pode fazer
create or replace function public.limpeza_regra(q jsonb, t text, p_id text, novo jsonb, velho jsonb) returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare p text := q->>'papel'; h date := (now() at time zone 'America/Sao_Paulo')::date; agora bigint := floor(extract(epoch from now())*1000); nao text := 'O seu acesso não permite essa mudança.'; begin
  if t = 'ex' then
    if novo is null then raise exception '%', nao; end if;
    if velho is null then
      if p <> 'equipe' then raise exception 'Só a equipe de limpeza registra o serviço.'; end if;
      if coalesce(novo->>'data','') !~ '^\d{4}-\d\d-\d\d$' or (novo->>'data')::date > h or (novo->>'data')::date < h - 7 then raise exception 'Data do registro inválida.'; end if;
      if coalesce(novo->>'k','') !~ '^[A-Za-z0-9_.|:-]{1,120}$' or jsonb_typeof(novo->'itens') is distinct from 'array' or jsonb_typeof(novo->'antes') is distinct from 'array' or jsonb_typeof(novo->'depois') is distinct from 'array' then raise exception 'Dados em formato inválido.'; end if;
      return (novo - 'conf') || jsonb_build_object('id',p_id,'por',q->>'id','st','conf','ts',least(case when coalesce(novo->>'ts','') ~ '^\d{12,14}$' then (novo->>'ts')::bigint else agora end, agora));
    end if;
    if p = 'equipe' then
      if velho->>'por' = q->>'id' then return velho; end if;   -- reenvio do próprio registro: não muda nada
      raise exception '%', nao;
    end if;
    if coalesce(novo->>'st','') not in ('ok','ress','ref') or jsonb_typeof(novo->'conf') is distinct from 'object' then raise exception '%', nao; end if;
    return velho || jsonb_build_object('st',novo->>'st','conf',(novo->'conf') || jsonb_build_object('por',case when velho->>'st' = novo->>'st' and velho ? 'conf' then velho->'conf'->>'por' else q->>'id' end));
  end if;
  if t = 'oc' then
    if novo is null then raise exception '%', nao; end if;
    if velho is null then
      return (novo - 'res') || jsonb_build_object('id',p_id,'por',q->>'nome','st','aberta','data',h::text);
    end if;
    if p = 'equipe' then raise exception '%', nao; end if;
    if coalesce(novo->>'st','') not in ('aberta','resolvida') then raise exception 'Dados em formato inválido.'; end if;
    return velho || jsonb_build_object('st',novo->>'st') || case when jsonb_typeof(novo->'res') = 'object' then jsonb_build_object('res',(novo->'res') || jsonb_build_object('por',q->>'nome')) else '{}'::jsonb end;
  end if;
  if p <> 'admin' then raise exception '%', nao; end if;
  if t = 'geral' then
    if novo is null or p_id <> 'geral' or jsonb_typeof(novo->'cfg') is distinct from 'object' then raise exception '%', nao; end if;
    return novo;
  end if;
  if novo is null then return null; end if;
  if coalesce(novo->>'nome','') = '' then raise exception 'Falta o nome.'; end if;
  if t = 'pessoa' and coalesce(novo->>'papel','') not in ('admin','zelador','equipe') then raise exception 'Escolha o acesso da pessoa.'; end if;
  if t in ('area','off') and jsonb_typeof(novo->'rots') is distinct from 'array' then raise exception 'Dados em formato inválido.'; end if;
  return novo || jsonb_build_object('id',p_id);
end $$;
revoke all on function public.limpeza_regra(jsonb,text,text,jsonb,jsonb) from public, anon, authenticated;

create or replace function public.limpeza_gravar(p_cond text, p_muda jsonb) returns jsonb language plpgsql security definer set search_path = public as
$$ declare q jsonb := public.limpeza_quem(p_cond); v bigint; m jsonb; t text; i text; novo jsonb; velho jsonb; fim jsonb; itens jsonb := '[]'::jsonb; begin
  if q is null then raise exception 'O seu acesso não abre este condomínio.' using errcode = '42501'; end if;
  if jsonb_typeof(p_muda) is distinct from 'array' or jsonb_array_length(p_muda) not between 1 and 200 then raise exception 'Pedido inválido.'; end if;
  insert into public.limpeza_condominios (condominio_id) values (p_cond) on conflict do nothing;
  update public.limpeza_condominios set versao = versao + 1 where condominio_id = p_cond returning versao into v;  -- um gravador por vez
  for m in select * from jsonb_array_elements(p_muda) loop
    t := m->>'t'; i := m->>'id'; novo := case when m ? 'x' then null else m->'j' end;
    if t is null or t not in ('geral','pessoa','area','off','ex','oc') or coalesce(i,'') !~ '^[A-Za-z0-9_.-]{1,80}$' then raise exception 'Pedido inválido.'; end if;
    if novo is not null and jsonb_typeof(novo) <> 'object' then raise exception 'Dados em formato inválido.'; end if;
    if length(novo::text) > 60000 or novo::text like '%data:image%' then raise exception 'Dados grandes demais.'; end if;
    select json into velho from public.limpeza_dados where condominio_id = p_cond and tipo = t and id = i and not apagado;
    if not found then velho := null; end if;
    if t = 'ex' and velho is null and novo is not null and not exists (select 1 from public.limpeza_dados where condominio_id = p_cond and tipo in ('area','off') and id = novo->>'area') then raise exception 'Este ambiente não existe mais.'; end if;
    fim := public.limpeza_regra(q, t, i, novo, velho);
    if fim is null then
      update public.limpeza_dados set apagado = true, versao = v where condominio_id = p_cond and tipo = t and id = i;
      if t = 'pessoa' then delete from public.limpeza_acessos where condominio_id = p_cond and pessoa_id = i; end if;
      itens := itens || jsonb_build_object('t',t,'id',i,'x',1);
    else
      insert into public.limpeza_dados as d (condominio_id, tipo, id, json, dia, versao)
      values (p_cond, t, i, fim, case when t in ('ex','oc') then (fim->>'data')::date end, v)
      on conflict (condominio_id, tipo, id) do update set json = excluded.json, dia = excluded.dia, versao = excluded.versao, apagado = false;
      itens := itens || jsonb_build_object('t',t,'id',i,'j',fim);
    end if;
  end loop;
  return jsonb_build_object('versao',v,'itens',itens);
end $$;
revoke all on function public.limpeza_gravar(text,jsonb) from public, anon;
grant execute on function public.limpeza_gravar(text,jsonb) to authenticated;

-- 7) Link de acesso do zelador e da equipe: um novo derruba o anterior. Só a administração da MM gera.
create or replace function public.limpeza_acesso(p_cond text, p_pessoa text, p_user uuid) returns void language plpgsql security definer set search_path = public as
$$ declare em text; begin
  if coalesce(public.meu_papel(),'') not in ('admin','gestor') then raise exception 'Só a administração da MM gera o acesso.'; end if;
  if not exists (select 1 from public.limpeza_dados where condominio_id = p_cond and tipo = 'pessoa' and id = p_pessoa and not apagado) then raise exception 'Pessoa não encontrada.'; end if;
  select email into em from auth.users where id = p_user;
  if em is null or em !~ '^limpeza-[0-9a-f]{20}@' or exists (select 1 from public.equipe where user_id = p_user) or exists (select 1 from public.limpeza_acessos where user_id = p_user) then raise exception 'Acesso inválido.'; end if;
  delete from public.limpeza_acessos where condominio_id = p_cond and pessoa_id = p_pessoa;
  insert into public.limpeza_acessos (user_id, condominio_id, pessoa_id) values (p_user, p_cond, p_pessoa);
end $$;
revoke all on function public.limpeza_acesso(text,text,uuid) from public, anon;
grant execute on function public.limpeza_acesso(text,text,uuid) to authenticated;

-- 8) Página pública do QR Code: só o ambiente, os serviços e a situação. Sem fotos, observações nem sobrenomes.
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
    and (d.dia >= h - 1 or (d.json->>'st' <> 'ref' and not exists (select 1 from public.limpeza_dados n where n.condominio_id = c.id and n.tipo = 'ex' and not n.apagado
      and n.json->>'rot' = d.json->>'rot' and n.json->>'st' <> 'ref' and (n.dia, n.id) > (d.dia, d.id))));
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'nome',case when (d.json->>'terc') = 'true' then d.json->>'nome' else split_part(d.json->>'nome',' ',1) end,'papel',d.json->'papel','func','')),'[]'::jsonb) into ps
  from public.limpeza_dados d where d.condominio_id = c.id and d.tipo = 'pessoa' and not d.apagado
    and (d.id in (select r->>'resp' from jsonb_array_elements(a->'rots') r) or d.id in (select e->>'por' from jsonb_array_elements(ex) e) or d.id in (select e->'conf'->>'por' from jsonb_array_elements(ex) e));
  return jsonb_build_object('v',2,'off','[]'::jsonb,'inicio',g->'inicio','cond',jsonb_build_object('nome',c.nome,'end','','sind',''),'cfg',jsonb_build_object('reqQR',false),'pessoas',ps,'areas',jsonb_build_array(a),'ex',ex,'oc','[]'::jsonb,'sess',null);
end $$;
revoke all on function public.limpeza_publico(text,text) from public;
grant execute on function public.limpeza_publico(text,text) to anon, authenticated;

-- 9) Aviso de morador pela página do QR Code (sem foto): no máximo 15 por condomínio a cada 10 minutos
create or replace function public.limpeza_aviso(p_cod text, p_area text, p jsonb) returns void language plpgsql security definer set search_path = public as
$$ declare c text; v bigint; agora timestamp := now() at time zone 'America/Sao_Paulo'; n text := left(btrim(coalesce(p->>'por','')),80); d text := left(btrim(coalesce(p->>'desc','')),1000); i text := 'oc-'||substr(replace(gen_random_uuid()::text,'-',''),1,12); begin
  if d = '' then raise exception 'Conte o que aconteceu.'; end if;
  select condominio_id into c from public.limpeza_condominios where cod = p_cod;
  if c is null or not exists (select 1 from public.limpeza_dados where condominio_id = c and tipo = 'area' and id = p_area and not apagado) then raise exception 'Área não encontrada.'; end if;
  update public.limpeza_condominios set versao = versao + 1 where condominio_id = c returning versao into v;
  if (select count(*) from public.limpeza_dados where condominio_id = c and tipo = 'oc' and json->>'por' like 'Morador%' and criado_em > now() - interval '10 minutes') >= 15 then raise exception 'Muitos avisos agora. Tente de novo em alguns minutos.'; end if;
  insert into public.limpeza_dados (condominio_id, tipo, id, json, dia, versao) values (c, 'oc', i,
    jsonb_build_object('id',i,'data',agora::date::text,'hora',to_char(agora,'HH24:MI'),'area',p_area,'tipo',coalesce(nullif(left(p->>'tipo',60),''),'Reclamação de morador'),'desc',d,'fotos','[]'::jsonb,'st','aberta','por',case when n = '' then 'Morador' else 'Morador ('||n||')' end), agora::date, v);
end $$;
revoke all on function public.limpeza_aviso(text,text,jsonb) from public;
grant execute on function public.limpeza_aviso(text,text,jsonb) to anon, authenticated;

-- 10) Histórico: guarda a versão anterior do que for alterado ou apagado (mesma lixeira da v9)
drop trigger if exists hist on public.limpeza_dados;
create trigger hist after update or delete on public.limpeza_dados for each row execute function public.guardar_historico();

-- 11) Fotos: espaço fechado, uma pasta por condomínio, só imagem JPG de até 400 KB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('limpeza','limpeza',false,400000,array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 400000, allowed_mime_types = array['image/jpeg'];
drop policy if exists limp_foto_ver on storage.objects;
drop policy if exists limp_foto_criar on storage.objects;
create policy limp_foto_ver on storage.objects for select to authenticated using (bucket_id = 'limpeza' and public.limpeza_pode((storage.foldername(name))[1]));
create policy limp_foto_criar on storage.objects for insert to authenticated with check (bucket_id = 'limpeza' and name ~ '^[^/]+/[0-9a-f]{32}\.jpg$' and public.limpeza_pode((storage.foldername(name))[1]));

select 'ok' as v13;
