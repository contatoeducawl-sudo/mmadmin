-- TEMPORÁRIO: cópia dos dados para o banco novo (Hostinger). Só lê; não muda nenhum dado.
-- Só responde a quem tem o código de 256 bits guardado no servidor novo (aqui fica apenas o resumo dele).
-- Trocar RESUMO_DO_CODIGO pelo resumo que o instalar.php mostra. Remover tudo com o bloco do fim assim que a cópia final terminar.
create or replace function public.migra_exportar(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $f$
declare r jsonb := '{}'; t text; j jsonb;
begin
  if p_codigo is null or encode(sha256(convert_to(p_codigo,'UTF8')),'hex') <> 'RESUMO_DO_CODIGO' then raise exception 'não'; end if;
  foreach t in array array['equipe','condominios','moradores','documentos','ordens_servico','conversas','config','historico','relatorios','fin_config','fin_condominios','fin_acessos','compras','fin_anexos','cobrancas','fin_relatorios','fin_eventos','limpeza_condominios','limpeza_dados','limpeza_acessos','reclamacoes'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]'') from public.%I x', t) into j; r := r || jsonb_build_object(t, j);
  end loop;
  return r || jsonb_build_object(
    'usuarios', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'email',email,'senha',encrypted_password,'ultimo_login',last_sign_in_at,'criado_em',created_at)),'[]') from auth.users where email is not null and deleted_at is null),
    'fatores', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'user_id',user_id,'nome',friendly_name,'segredo',secret)),'[]') from auth.mfa_factors where status = 'verified' and factor_type = 'totp'),
    'arquivos', (select coalesce(jsonb_agg(jsonb_build_object('balde',bucket_id,'nome',name,'tamanho',(metadata->>'size')::bigint)),'[]') from storage.objects where bucket_id in ('financeiro','limpeza')),
    'recibo', (select case when is_called then last_value else 0 end from public.fin_recibo_seq));
end $f$;
revoke all on function public.migra_exportar(text) from public, authenticated;
grant execute on function public.migra_exportar(text) to anon;
create policy migra_ler on storage.objects for select to anon using (
  bucket_id in ('financeiro','limpeza')
  and encode(sha256(convert_to(coalesce(nullif(current_setting('request.headers',true),'')::json->>'x-migra',''),'UTF8')),'hex') = 'RESUMO_DO_CODIGO');

-- PARA REMOVER:
-- drop policy if exists migra_ler on storage.objects; drop function if exists public.migra_exportar(text);
