-- v5: foto e WhatsApp de cada pessoa da equipe (cada um edita só os próprios)
alter table public.equipe add column if not exists foto text;
alter table public.equipe add column if not exists whatsapp text;
create or replace function public.meus_dados(p jsonb) returns void language plpgsql security definer set search_path = public as
$$ begin
  if p ? 'foto' and length(coalesce(p->>'foto','')) > 250000 then raise exception 'foto grande demais'; end if;
  update public.equipe set
    foto = case when p ? 'foto' then nullif(p->>'foto','') else foto end,
    whatsapp = case when p ? 'whatsapp' then left(nullif(p->>'whatsapp',''),40) else whatsapp end
  where user_id = auth.uid();
end $$;
revoke all on function public.meus_dados(jsonb) from public;
grant execute on function public.meus_dados(jsonb) to authenticated;
select 'ok' as v5;
