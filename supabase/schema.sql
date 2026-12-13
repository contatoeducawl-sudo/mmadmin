-- Portal MM Administração: estrutura do banco (Supabase / Postgres)
-- Login real pelo Supabase Auth. Cada pessoa da equipe tem um perfil com papel e setor.

create table if not exists public.equipe (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null unique,
  papel text not null check (papel in ('admin','gestor','atend','fin','man')),
  setor text not null default 'Administrativo',
  criado_em timestamptz default now()
);

create or replace function public.meu_papel() returns text language sql stable security definer set search_path = public as
$$ select papel from public.equipe where user_id = auth.uid() $$;
create or replace function public.meu_setor() returns text language sql stable security definer set search_path = public as
$$ select setor from public.equipe where user_id = auth.uid() $$;
create or replace function public.sou_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select papel = 'admin' from public.equipe where user_id = auth.uid()), false) $$;

create table if not exists public.condominios (
  id text primary key,
  nome text not null,
  bairro text, endereco text, cnpj text,
  gestor text, responsavel text,
  mostrar_no_site boolean default false,
  foto_url text,
  dados jsonb default '{}'::jsonb,      -- fornecedores, torres e demais campos
  atualizado_em timestamptz default now()
);

create table if not exists public.moradores (
  id bigint generated always as identity primary key,
  condominio_id text references public.condominios(id) on delete cascade,
  torre text, unidade text not null,
  nome text, tipo text, telefone text, email text,
  dados jsonb default '{}'::jsonb,
  atualizado_em timestamptz default now()
);

create table if not exists public.documentos (
  id bigint generated always as identity primary key,
  condominio_id text references public.condominios(id) on delete cascade,
  titulo text not null,
  texto text not null,
  criado_em timestamptz default now()
);

create table if not exists public.ordens_servico (
  numero bigint generated always as identity (start with 1001) primary key,
  titulo text not null,
  setor text not null,
  responsavel text,
  status text not null default 'Aberta',
  prioridade text not null default 'Média' check (prioridade in ('Baixa','Média','Alta','Urgente')),
  condominio_id text references public.condominios(id) on delete set null,
  unidade text, origem text default 'Interna', prazo date,
  comentarios jsonb default '[]'::jsonb,
  historico jsonb default '[]'::jsonb,
  criado_em timestamptz default now(), atualizado_em timestamptz default now()
);

create table if not exists public.conversas (
  id text primary key,
  nome text, condominio text, unidade text,
  status text default 'IA', setor text,
  os_numero bigint references public.ordens_servico(numero) on delete set null,
  mensagens jsonb default '[]'::jsonb,
  rascunho jsonb,
  atualizado_em timestamptz default now()
);

create table if not exists public.config (
  chave text primary key,
  valor jsonb not null
);

-- Segurança por linha (cada pessoa só vê o que o papel permite)
alter table public.equipe enable row level security;
alter table public.condominios enable row level security;
alter table public.moradores enable row level security;
alter table public.documentos enable row level security;
alter table public.ordens_servico enable row level security;
alter table public.conversas enable row level security;
alter table public.config enable row level security;

-- equipe: todos da equipe veem a lista; só admin cadastra/edita/remove
create policy equipe_ver on public.equipe for select to authenticated using (public.meu_papel() is not null);
create policy equipe_admin on public.equipe for all to authenticated using (public.sou_admin()) with check (public.sou_admin());

-- condomínios: equipe vê; admin e gestor editam
create policy cond_ver on public.condominios for select to authenticated using (public.meu_papel() is not null);
create policy cond_editar on public.condominios for all to authenticated using (public.meu_papel() in ('admin','gestor')) with check (public.meu_papel() in ('admin','gestor'));
-- o site público só enxerga os condomínios marcados para aparecer
create policy cond_site on public.condominios for select to anon using (mostrar_no_site);

-- moradores e documentos: equipe vê; admin, gestor e atendimento editam
create policy mor_ver on public.moradores for select to authenticated using (public.meu_papel() is not null);
create policy mor_editar on public.moradores for all to authenticated using (public.meu_papel() in ('admin','gestor','atend')) with check (public.meu_papel() in ('admin','gestor','atend'));
create policy doc_ver on public.documentos for select to authenticated using (public.meu_papel() is not null);
create policy doc_editar on public.documentos for all to authenticated using (public.meu_papel() in ('admin','gestor','atend')) with check (public.meu_papel() in ('admin','gestor','atend'));

-- OS: financeiro e manutenção só veem e mexem nas do próprio setor
create policy os_ver on public.ordens_servico for select to authenticated
  using (public.meu_papel() in ('admin','gestor','atend') or setor = public.meu_setor());
create policy os_criar on public.ordens_servico for insert to authenticated with check (public.meu_papel() is not null);
create policy os_editar on public.ordens_servico for update to authenticated
  using (public.meu_papel() in ('admin','gestor','atend') or setor = public.meu_setor());
create policy os_apagar on public.ordens_servico for delete to authenticated using (public.sou_admin());

-- conversas: igual às OS
create policy conv_ver on public.conversas for select to authenticated
  using (public.meu_papel() in ('admin','gestor','atend') or setor = public.meu_setor());
create policy conv_editar on public.conversas for all to authenticated
  using (public.meu_papel() in ('admin','gestor','atend') or setor = public.meu_setor())
  with check (public.meu_papel() is not null);

-- config (serviços do site, estilo da IA, modo): todos leem, só admin muda; site público lê os serviços
create policy cfg_ver on public.config for select to authenticated using (true);
create policy cfg_site on public.config for select to anon using (chave = 'servicos');
create policy cfg_admin on public.config for all to authenticated using (public.sou_admin()) with check (public.sou_admin());

-- Acesso explícito pela API (projeto criado sem "Grant API access automatically").
-- O RLS acima continua decidindo QUAIS linhas cada pessoa vê.
grant usage on schema public to anon, authenticated;
grant select on public.condominios, public.config to anon;
grant select, insert, update, delete on
  public.equipe, public.condominios, public.moradores, public.documentos,
  public.ordens_servico, public.conversas, public.config
to authenticated;
grant usage, select on all sequences in schema public to authenticated;
