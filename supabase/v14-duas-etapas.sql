-- v14: verificação em duas etapas (código do aplicativo) valendo também no banco (29/12/2026)
-- Quem ATIVAR a verificação em "Meus dados" só consegue ver ou mexer em qualquer dado depois de digitar o código.
-- Quem não ativou continua entrando só com a senha. Pode rodar mais de uma vez.

create or replace function public.mfa_ok() returns boolean language sql stable security definer set search_path = public, auth as
$$ select coalesce(auth.jwt()->>'aal','') = 'aal2'
       or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified') $$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

create or replace function public.meu_papel() returns text language sql stable security definer set search_path = public as
$$ select papel from public.equipe where user_id = auth.uid() and public.mfa_ok() $$;
create or replace function public.meu_setor() returns text language sql stable security definer set search_path = public as
$$ select setor from public.equipe where user_id = auth.uid() and public.mfa_ok() $$;
create or replace function public.sou_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select papel = 'admin' from public.equipe where user_id = auth.uid() and public.mfa_ok()), false) $$;
create or replace function public.fin_pode() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select papel in ('admin','fin') from public.equipe where user_id = auth.uid() and public.mfa_ok()), false) $$;
create or replace function public.fin_contador() returns boolean language sql stable security definer set search_path = public as
$$ select public.mfa_ok() and exists (select 1 from public.fin_acessos where user_id = auth.uid() and tipo = 'contabilidade' and ativo) $$;
create or replace function public.fin_meu_cond(p text) returns boolean language sql stable security definer set search_path = public as
$$ select public.mfa_ok() and exists (select 1 from public.fin_acessos where user_id = auth.uid() and tipo = 'condominio' and ativo and condominio_id = p) $$;

-- limpeza: a equipe da MM com verificação ativada também precisa do código
create or replace function public.limpeza_quem(p_cond text) returns jsonb language plpgsql stable security definer set search_path = public as
$$ declare e record; p jsonb; begin
  if auth.uid() is null or not public.mfa_ok() then return null; end if;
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

-- Se alguém perder o celular: rode, trocando o e-mail, para desligar a verificação dessa pessoa:
--   delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'pessoa@exemplo.com');

select 'ok' as v14;
