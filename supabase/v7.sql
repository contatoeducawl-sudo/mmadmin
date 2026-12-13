-- v7: visitante do site pode ler a configuração de voz (só chave 'voz' e 'servicos')
drop policy if exists cfg_site on public.config;
create policy cfg_site on public.config for select to anon using (chave in ('servicos','voz'));
