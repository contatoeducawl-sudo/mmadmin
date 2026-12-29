-- v12: área financeira (compras e reembolsos, cobranças mensais, área do condomínio e área da contabilidade)
-- Depende da v9. Pode rodar mais de uma vez sem problema. Rode tudo de uma vez no SQL Editor do Supabase.
-- Quem vê o quê:
--   equipe com perfil Administração geral ou Financeiro: tudo desta área
--   condomínio (fin_acessos tipo 'condominio'): só os reembolsos e relatórios do próprio condomínio
--   contabilidade (fin_acessos tipo 'contabilidade'): só consulta compras, reembolsos e cobranças; nada mais do portal

-- 1) Tabelas ---------------------------------------------------------------
create table if not exists public.fin_config (
  id int primary key default 1 check (id = 1),
  dados jsonb not null default '{}'::jsonb
);
insert into public.fin_config (id) values (1) on conflict do nothing;

create table if not exists public.fin_condominios (
  condominio_id text primary key references public.condominios(id) on delete restrict,
  valor_mensal numeric(12,2) not null default 0 check (valor_mensal >= 0),
  dia_vencimento int not null default 10 check (dia_vencimento between 1 and 28),
  descricao text not null default 'Administração, zeladoria e limpeza',
  forma text not null default 'UNDEFINED' check (forma in ('UNDEFINED','BOLETO','PIX')),
  emails_reembolso text[] not null default '{}',
  emails_cobranca text[] not null default '{}',
  ativo boolean not null default true,
  asaas_cliente text,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.fin_acessos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('condominio','contabilidade')),
  condominio_id text references public.condominios(id) on delete cascade,
  nome text not null,
  email text not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check ((tipo = 'condominio') = (condominio_id is not null))
);
create unique index if not exists fin_acessos_un on public.fin_acessos (user_id, coalesce(condominio_id,''));

create table if not exists public.compras (
  id bigint generated always as identity primary key,
  condominio_id text references public.condominios(id) on delete restrict,  -- vazio = despesa da própria MM
  descricao text not null check (length(descricao) between 1 and 300),
  categoria text not null default 'Material',
  fornecedor text,
  nota_numero text,
  valor numeric(12,2) not null check (valor > 0),
  data_compra date not null default current_date,
  forma_pagamento text,
  observacao text,
  status text not null default 'rascunho'
    check (status in ('rascunho','propria','solicitado','contestado','em_conferencia','reembolsado','cancelado')),
  solicitado_em timestamptz, visto_em timestamptz,
  email_em timestamptz, email_para text, email_erro text,
  contestacao text, devolvido_motivo text,
  reembolso_forma text, reembolso_data date, reembolso_obs text, informado_em timestamptz,
  baixa_em timestamptz, baixa_por text,
  criado_por text, criado_em timestamptz not null default now(),
  check (condominio_id is not null or status in ('rascunho','propria','cancelado')),
  check (condominio_id is null or status <> 'propria')
);
create index if not exists compras_cond on public.compras (condominio_id, status);

create table if not exists public.fin_anexos (
  id bigint generated always as identity primary key,
  compra_id bigint not null references public.compras(id) on delete cascade,
  tipo text not null check (tipo in ('nota','solicitacao','comprovante')),
  caminho text not null, nome text not null, mime text, tamanho bigint,
  criado_em timestamptz not null default now()
);
create index if not exists fin_anexos_compra on public.fin_anexos (compra_id);
create index if not exists fin_anexos_caminho on public.fin_anexos (caminho);

create sequence if not exists public.fin_recibo_seq;
create table if not exists public.cobrancas (
  id bigint generated always as identity primary key,
  condominio_id text not null references public.condominios(id) on delete restrict,
  competencia date not null check (extract(day from competencia) = 1),
  mensal boolean not null default true,
  descricao text not null,
  valor numeric(12,2) not null check (valor > 0),
  vencimento date not null,
  forma text not null default 'UNDEFINED' check (forma in ('UNDEFINED','BOLETO','PIX')),
  status text not null default 'aberta' check (status in ('aberta','paga','cancelada','estornada')),
  email_em timestamptz, email_para text, email_erro text,
  asaas_id text unique, link text, boleto_url text, asaas_erro text,
  pago_em date, valor_pago numeric(12,2), pago_forma text, recibo_numero bigint unique,
  recibo_email_em timestamptz,
  nf_id text unique, nf_status text, nf_numero text, nf_pdf text, nf_xml text, nf_erro text, nf_email_em timestamptz,
  criado_por text, criado_em timestamptz not null default now()
);
create unique index if not exists cobrancas_mes on public.cobrancas (condominio_id, competencia) where mensal and status <> 'cancelada';

create table if not exists public.fin_relatorios (
  id bigint generated always as identity primary key,
  condominio_id text not null references public.condominios(id) on delete restrict,
  titulo text not null, competencia date not null,
  caminho text not null, nome text not null, mime text, tamanho bigint,
  criado_por text, criado_em timestamptz not null default now()
);

create table if not exists public.fin_eventos (
  id bigint generated always as identity primary key,
  compra_id bigint references public.compras(id) on delete cascade,
  cobranca_id bigint references public.cobrancas(id) on delete cascade,
  texto text not null, quem text not null default 'Sistema',
  quando timestamptz not null default now()
);
create index if not exists fin_eventos_compra on public.fin_eventos (compra_id);
create index if not exists fin_eventos_cobranca on public.fin_eventos (cobranca_id);

-- avisos já recebidos do Asaas (para não processar o mesmo aviso duas vezes)
create table if not exists public.fin_webhooks (
  id text primary key, evento text, recebido_em timestamptz not null default now()
);

-- 2) Quem é quem ------------------------------------------------------------
create or replace function public.fin_pode() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select papel in ('admin','fin') from public.equipe where user_id = auth.uid()), false) $$;
create or replace function public.fin_contador() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.fin_acessos where user_id = auth.uid() and tipo = 'contabilidade' and ativo) $$;
create or replace function public.fin_meu_cond(p text) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.fin_acessos where user_id = auth.uid() and tipo = 'condominio' and ativo and condominio_id = p) $$;
create or replace function public.fin_quem() returns text language sql stable security definer set search_path = public as
$$ select coalesce((select nome from public.equipe where user_id = auth.uid()),
                   (select nome from public.fin_acessos where user_id = auth.uid() order by id limit 1), 'Sistema') $$;

-- 3) Segurança por linha ------------------------------------------------------
do $$ declare t text; p record; begin
  foreach t in array array['fin_config','fin_condominios','fin_acessos','compras','fin_anexos','cobrancas','fin_relatorios','fin_eventos','fin_webhooks'] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I', p.policyname, t); end loop;
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant select, update on public.fin_config to authenticated;
create policy ver on public.fin_config for select to authenticated using (public.fin_pode());
create policy mudar on public.fin_config for update to authenticated using (public.sou_admin()) with check (public.sou_admin());

grant select, insert, update on public.fin_condominios to authenticated;
create policy equipe on public.fin_condominios for all to authenticated using (public.fin_pode()) with check (public.fin_pode());

-- acessos de fora: só a Administração geral cadastra, desliga ou remove
grant select, insert, update, delete on public.fin_acessos to authenticated;
create policy ver on public.fin_acessos for select to authenticated using (public.fin_pode());
create policy mudar on public.fin_acessos for all to authenticated using (public.sou_admin()) with check (public.sou_admin());

grant select, insert, update, delete on public.compras to authenticated;
create policy equipe on public.compras for all to authenticated using (public.fin_pode()) with check (public.fin_pode());
create policy cond_ver on public.compras for select to authenticated
  using (condominio_id is not null and status not in ('rascunho','cancelado') and public.fin_meu_cond(condominio_id));
create policy contab_ver on public.compras for select to authenticated using (status <> 'rascunho' and public.fin_contador());

grant select, insert, delete on public.fin_anexos to authenticated;
create policy equipe on public.fin_anexos for all to authenticated using (public.fin_pode()) with check (public.fin_pode());
create policy fora_ver on public.fin_anexos for select to authenticated
  using (exists (select 1 from public.compras c where c.id = compra_id));  -- só anexos das compras que a pessoa já pode ver

grant select, insert, update on public.cobrancas to authenticated;
create policy equipe on public.cobrancas for all to authenticated using (public.fin_pode()) with check (public.fin_pode());
create policy contab_ver on public.cobrancas for select to authenticated using (public.fin_contador());

grant select, insert, delete on public.fin_relatorios to authenticated;
create policy equipe on public.fin_relatorios for all to authenticated using (public.fin_pode()) with check (public.fin_pode());
create policy cond_ver on public.fin_relatorios for select to authenticated using (public.fin_meu_cond(condominio_id));

grant select on public.fin_eventos to authenticated;
create policy ver on public.fin_eventos for select to authenticated using (public.fin_pode());

grant usage, select on all sequences in schema public to service_role;
grant select on public.condominios, public.equipe to service_role;

-- 4) Regras automáticas --------------------------------------------------------
-- compra já paga pelo condomínio não muda de valor nem some
create or replace function public.compras_guarda() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'DELETE' then
    if old.status not in ('rascunho','propria') then raise exception 'Compra já enviada não pode ser apagada; use Cancelar'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then new.criado_por := public.fin_quem();
  elsif old.status in ('em_conferencia','reembolsado') and (new.valor, new.condominio_id) is distinct from (old.valor, old.condominio_id) then
    raise exception 'Compra já paga pelo condomínio não pode mudar de valor nem de condomínio';
  end if;
  if new.status = 'solicitado' and new.solicitado_em is null then new.solicitado_em := now(); end if;
  return new;
end $$;
drop trigger if exists guarda on public.compras;
create trigger guarda before insert or update or delete on public.compras for each row execute function public.compras_guarda();

create or replace function public.compras_evento() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' then
    insert into public.fin_eventos (compra_id, texto, quem) values (new.id, 'Compra lançada', public.fin_quem());
  end if;
  if tg_op = 'INSERT' and new.status not in ('solicitado') then return new; end if;
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  insert into public.fin_eventos (compra_id, texto, quem) values (new.id,
    case new.status when 'solicitado' then case when tg_op = 'UPDATE' and old.status = 'em_conferencia'
                      then 'Pagamento devolvido ao condomínio: ' || coalesce(new.devolvido_motivo,'') else 'Reembolso solicitado ao condomínio' end
      when 'contestado' then 'Condomínio pediu revisão: ' || coalesce(new.contestacao,'')
      when 'em_conferencia' then 'Condomínio informou o pagamento e anexou o comprovante'
      when 'reembolsado' then 'Reembolso conferido e baixado'
      when 'cancelado' then 'Compra cancelada' when 'propria' then 'Marcada como despesa da MM' else 'Voltou para rascunho' end,
    public.fin_quem());
  return new;
end $$;
drop trigger if exists evento on public.compras;
create trigger evento after insert or update on public.compras for each row execute function public.compras_evento();

create or replace function public.cobrancas_guarda() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' then new.criado_por := public.fin_quem();
  elsif (old.asaas_id is not null or old.status = 'paga') and (new.valor, new.vencimento, new.condominio_id) is distinct from (old.valor, old.vencimento, old.condominio_id) then
    raise exception 'Cobrança já emitida não pode mudar; cancele e gere outra';
  end if;
  return new;
end $$;
drop trigger if exists guarda on public.cobrancas;
create trigger guarda before insert or update on public.cobrancas for each row execute function public.cobrancas_guarda();

create or replace function public.cobrancas_evento() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' then insert into public.fin_eventos (cobranca_id, texto, quem) values (new.id, 'Fatura gerada', public.fin_quem()); return new; end if;
  if new.status is distinct from old.status then insert into public.fin_eventos (cobranca_id, texto, quem) values (new.id,
    case new.status when 'paga' then 'Pagamento confirmado, recibo nº ' || new.recibo_numero when 'cancelada' then 'Cobrança cancelada'
      when 'estornada' then 'Pagamento estornado' else 'Cobrança reaberta' end, public.fin_quem()); end if;
  if new.asaas_id is distinct from old.asaas_id and new.asaas_id is not null then insert into public.fin_eventos (cobranca_id, texto, quem) values (new.id, 'Boleto/Pix emitido no Asaas', public.fin_quem()); end if;
  if new.nf_status is distinct from old.nf_status and new.nf_status is not null then insert into public.fin_eventos (cobranca_id, texto, quem) values (new.id,
    case new.nf_status when 'agendada' then 'Nota fiscal pedida' when 'emitida' then 'Nota fiscal emitida' || coalesce(' nº ' || new.nf_numero,'')
      when 'cancelada' then 'Nota fiscal cancelada' else 'Nota fiscal com erro: ' || coalesce(new.nf_erro,'') end, public.fin_quem()); end if;
  return new;
end $$;
drop trigger if exists evento on public.cobrancas;
create trigger evento after insert or update on public.cobrancas for each row execute function public.cobrancas_evento();

-- histórico (lixeira) da v9 também para o financeiro
do $$ declare t text; begin
  foreach t in array array['fin_config','fin_condominios','fin_acessos','compras','cobrancas'] loop
    execute format('drop trigger if exists hist on public.%I', t);
    execute format('create trigger hist after update or delete on public.%I for each row execute function public.guardar_historico()', t);
  end loop;
end $$;

-- 5) Ações do condomínio ----------------------------------------------------------
create or replace function public.fin_minha_area() returns jsonb language sql stable security definer set search_path = public as
$$ select case when a.tipo is null then null else jsonb_build_object(
     'tipo', a.tipo, 'nome', a.nome, 'email', a.email,
     'condominios', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'cnpj', c.cnpj, 'end', c.endereco) order by c.nome)
        from public.condominios c where case when a.tipo = 'contabilidade' then true else public.fin_meu_cond(c.id) end), '[]'::jsonb),
     'recebedor', (select jsonb_build_object('razao', dados->'razao', 'cnpj', dados->'cnpj', 'pix', dados->'pix', 'favorecido', dados->'favorecido', 'banco', dados->'banco') from public.fin_config where id = 1)) end
   from (select 1) x left join lateral (select tipo, nome, email from public.fin_acessos where user_id = auth.uid() and ativo order by (tipo = 'contabilidade') desc, id limit 1) a on true $$;

create or replace function public.fin_visto(p_ids bigint[]) returns void language sql security definer set search_path = public as
$$ update public.compras set visto_em = now() where id = any(p_ids) and visto_em is null and status = 'solicitado' and public.fin_meu_cond(condominio_id) $$;

create or replace function public.fin_informar_pagamento(p jsonb) returns void language plpgsql security definer set search_path = public as
$$ declare ids bigint[]; conds text[]; n int; a jsonb; i bigint; begin
  select array_agg(distinct x::bigint) into ids from jsonb_array_elements_text(coalesce(p->'ids','[]'::jsonb)) x;
  if ids is null or cardinality(ids) > 200 then raise exception 'Escolha pelo menos uma despesa'; end if;
  perform 1 from public.compras where id = any(ids) order by id for update;
  select array_agg(distinct condominio_id), count(*) into conds, n from public.compras
   where id = any(ids) and status in ('solicitado','contestado') and public.fin_meu_cond(condominio_id);
  if n <> cardinality(ids) then raise exception 'Alguma despesa já foi paga ou não está mais disponível. Atualize a página.'; end if;
  if cardinality(conds) <> 1 then raise exception 'Pague as despesas de um condomínio por vez'; end if;
  if coalesce(p->>'data','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Informe a data do pagamento'; end if;
  if jsonb_typeof(p->'anexos') is distinct from 'array' or jsonb_array_length(p->'anexos') not between 1 and 5 then raise exception 'Anexe o comprovante'; end if;
  for a in select * from jsonb_array_elements(p->'anexos') loop
    if coalesce(a->>'caminho','') not like replace(replace(conds[1],'_','\_'),'%','\%') || '/comprovantes/%' then raise exception 'Comprovante inválido'; end if;
    foreach i in array ids loop
      insert into public.fin_anexos (compra_id, tipo, caminho, nome, mime, tamanho)
      values (i, 'comprovante', left(a->>'caminho',300), left(coalesce(a->>'nome','comprovante'),160), left(a->>'mime',80), nullif(a->>'tamanho','')::bigint);
    end loop;
  end loop;
  update public.compras set status = 'em_conferencia', reembolso_forma = left(p->>'forma',40), reembolso_data = (p->>'data')::date,
    reembolso_obs = left(p->>'obs',500), informado_em = now(), devolvido_motivo = null where id = any(ids);
end $$;

create or replace function public.fin_contestar(p_id bigint, p_motivo text) returns void language plpgsql security definer set search_path = public as
$$ begin
  if length(trim(coalesce(p_motivo,''))) < 3 then raise exception 'Escreva o motivo'; end if;
  update public.compras set contestacao = left(trim(p_motivo),500), status = 'contestado' where id = p_id and status = 'solicitado' and public.fin_meu_cond(condominio_id);
  if not found then raise exception 'Esta despesa não está mais disponível. Atualize a página.'; end if;
end $$;

-- 6) Ações da equipe -----------------------------------------------------------------
-- conferiu o comprovante: dá baixa, ou devolve ao condomínio com o motivo
create or replace function public.fin_conferir(p_id bigint, p_ok boolean, p_motivo text default null) returns void language plpgsql security definer set search_path = public as
$$ begin
  if not public.fin_pode() then raise exception 'sem permissão'; end if;
  if p_ok then
    update public.compras set status = 'reembolsado', baixa_em = now(), baixa_por = public.fin_quem(), reembolso_data = coalesce(reembolso_data, (now() at time zone 'America/Sao_Paulo')::date)
     where id = p_id and status in ('solicitado','contestado','em_conferencia');
  else
    if length(trim(coalesce(p_motivo,''))) < 3 then raise exception 'Escreva o motivo'; end if;
    update public.compras set status = 'solicitado', devolvido_motivo = left(trim(p_motivo),500), informado_em = null, reembolso_data = null, reembolso_forma = null
     where id = p_id and status = 'em_conferencia';
  end if;
  if not found then raise exception 'Esta compra já mudou de situação. Atualize a página.'; end if;
end $$;

-- cria as faturas do mês para todos os condomínios ativos com valor (não repete as que já existem)
create or replace function public.fin_gerar_mes(p_mes date) returns bigint[] language plpgsql security definer set search_path = public as
$$ declare r bigint[]; m date := date_trunc('month', p_mes)::date; begin
  if not public.fin_pode() then raise exception 'sem permissão'; end if;
  with novas as (
    insert into public.cobrancas (condominio_id, competencia, descricao, valor, vencimento, forma)
    select f.condominio_id, m, f.descricao || ' – ' || to_char(m,'MM/YYYY'), f.valor_mensal,
           -- se o dia já passou, vence daqui a 5 dias (boleto não aceita vencimento no passado)
           case when m + (f.dia_vencimento - 1) < (now() at time zone 'America/Sao_Paulo')::date then (now() at time zone 'America/Sao_Paulo')::date + 5 else m + (f.dia_vencimento - 1) end, f.forma
      from public.fin_condominios f where f.ativo and f.valor_mensal > 0
    on conflict (condominio_id, competencia) where mensal and status <> 'cancelada' do nothing returning id)
  select coalesce(array_agg(id),'{}') into r from novas;
  return r;
end $$;

-- marca como paga e numera o recibo. Devolve vazio se já estava paga (aviso repetido não gera outro recibo)
create or replace function public.fin_pagar_cobranca(p_id bigint, p_data date, p_valor numeric, p_forma text) returns setof public.cobrancas language plpgsql security definer set search_path = public as
$$ begin
  if coalesce(auth.role(),'') <> 'service_role' and not public.fin_pode() then raise exception 'sem permissão'; end if;
  perform 1 from public.cobrancas where id = p_id for update;
  return query update public.cobrancas set status = 'paga', pago_em = p_data, valor_pago = p_valor, pago_forma = left(p_forma,40),
    recibo_numero = nextval('public.fin_recibo_seq') where id = p_id and status = 'aberta' returning *;
end $$;

-- para quem vai o e-mail: o que estiver na ficha financeira; se vazio, o e-mail do condomínio já cadastrado
create or replace function public.fin_emails(p_cond text, p_tipo text) returns text[] language sql stable security definer set search_path = public as
$$ select coalesce(
     (select nullif(case when p_tipo = 'cobranca' then coalesce(nullif(emails_cobranca,'{}'), emails_reembolso) else emails_reembolso end, '{}') from public.fin_condominios where condominio_id = p_cond),
     (select nullif(array(select jsonb_array_elements_text(case when jsonb_typeof(dados->'emCond') = 'array' then dados->'emCond' else '[]'::jsonb end)), '{}') from public.condominios where id = p_cond),
     (select array[nullif(dados->>'email','')] from public.condominios where id = p_cond and nullif(dados->>'email','') is not null),
     '{}'::text[]) $$;

do $$ declare f text; begin
  foreach f in array array['fin_pode()','fin_contador()','fin_meu_cond(text)','fin_quem()','fin_minha_area()','fin_visto(bigint[])','fin_informar_pagamento(jsonb)',
    'fin_contestar(bigint,text)','fin_conferir(bigint,boolean,text)','fin_gerar_mes(date)','fin_pagar_cobranca(bigint,date,numeric,text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  revoke all on function public.fin_emails(text,text) from public, anon, authenticated;
  grant execute on function public.fin_emails(text,text) to service_role;
  revoke all on function public.compras_guarda(), public.compras_evento(), public.cobrancas_guarda(), public.cobrancas_evento() from public, anon, authenticated;
end $$;

-- 7) Arquivos (notas, comprovantes, relatórios): pasta privada, até 10 MB, só PDF, imagem ou XML
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('financeiro','financeiro', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','image/heic','application/xml','text/xml'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- caminho: <condomínio ou "mm">/<notas|solicitacoes|comprovantes|relatorios>/<código>.<ext>
create or replace function public.fin_ve_arquivo(p text) returns boolean language sql stable security definer set search_path = public as
$$ select public.fin_pode()
     or exists (select 1 from public.fin_anexos a join public.compras c on c.id = a.compra_id where a.caminho = p and
          ((c.status <> 'rascunho' and public.fin_contador()) or (c.status not in ('rascunho','cancelado') and public.fin_meu_cond(c.condominio_id))))
     or exists (select 1 from public.fin_relatorios r where r.caminho = p and public.fin_meu_cond(r.condominio_id)) $$;
revoke all on function public.fin_ve_arquivo(text) from public, anon;
grant execute on function public.fin_ve_arquivo(text) to authenticated;

drop policy if exists fin_ver on storage.objects;
drop policy if exists fin_enviar on storage.objects;
drop policy if exists fin_apagar on storage.objects;
create policy fin_ver on storage.objects for select to authenticated using (bucket_id = 'financeiro' and public.fin_ve_arquivo(name));
create policy fin_enviar on storage.objects for insert to authenticated with check (bucket_id = 'financeiro' and
  (public.fin_pode() or (split_part(name,'/',2) = 'comprovantes' and public.fin_meu_cond(split_part(name,'/',1)))));
create policy fin_apagar on storage.objects for delete to authenticated using (bucket_id = 'financeiro' and public.fin_pode());

-- 8) Aviso na hora quando algo muda
do $$ declare t text; begin
  foreach t in array array['compras','cobrancas'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'ok' as v12;
