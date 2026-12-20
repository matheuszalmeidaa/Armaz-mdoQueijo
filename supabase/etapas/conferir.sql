select case
         when s.colunas_do_catalogo < 4 then 'Rode a etapa 2'
         when s.tabelas_da_etapa_3 < 3 then 'Rode a etapa 3'
         when s.tabelas_sem_protecao > 0 or s.chave_publica_le_pedidos then 'Rode a etapa 4'
         when s.produtos_antigos_na_loja > 0
           then 'Rode qualquer parte da etapa 5: ela tira da loja o catálogo antigo (fotos do ola.click)'
         when s.catalogo is distinct from 'concluida' and s.produtos_no_catalogo < 232
           then 'Rode as partes da etapa 5 que faltam'
         when s.catalogo is distinct from 'concluida' then 'Rode a etapa 6'
         when not exists (select 1 from pg_proc where proname = 'painel_criar_usuario' and pronargs = 4)
           or not exists (select 1 from information_schema.columns where table_name = 'usuarios' and column_name = 'login')
           then 'Rode a etapa 8 (equipe): ela libera criar as pessoas da equipe no painel'
         when not exists (select 1 from pg_proc where proname = 'analise_loja')
           then 'Rode a etapa 9 (análises): ela liga a medição da loja e a tela Admin → Análises'
         when s.produtos_de_natal = 0
           then 'Banco pronto. Opcional: etapa 7 (Natal). Se o site ainda não estiver ligado: variáveis na Vercel e Redeploy'
         else 'Banco pronto. Se o site ainda não estiver ligado: variáveis na Vercel e Redeploy'
       end as proximo_passo,
       s.*
  from (
    select
      (select count(*) from pg_tables where schemaname = 'public') as tabelas,
      (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tabelas_sem_protecao,
      has_table_privilege('anon', 'public.pedidos', 'select') as chave_publica_le_pedidos,
      (select count(*) from information_schema.columns
        where table_schema = 'public' and table_name = 'produtos'
          and column_name in ('app_id', 'dados', 'cfg', 'ordem')) as colunas_do_catalogo,
      (select count(*) from pg_tables
        where schemaname = 'public' and tablename in ('perfis', 'usuarios', 'auditoria')) as tabelas_da_etapa_3,
      (select count(*) from produtos p where to_jsonb(p)->>'app_id' is not null) as produtos_no_catalogo,
      (select count(*) from produtos p
        where to_jsonb(p)->>'app_id' is not null
          and to_jsonb(p)->'dados'->>'img' like '%olaclick%') as produtos_antigos_na_loja,
      (select dados->>'estado' from config_app where id = 'carga-catalogo') as catalogo,
      (select count(*) from produtos p
        where to_jsonb(p)->>'app_id' is not null
          and coalesce((to_jsonb(p)->'dados'->>'natal')::boolean, false)) as produtos_de_natal,
      (select count(*) from pedidos) as pedidos
  ) s;
