-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 4 de 6: proteção dos dados
--
-- Liga a proteção (RLS) em todas as tabelas e tira o acesso direto da chave
-- pública: os dados só saem pelas rotas do sistema, que conferem o login.
-- Rode depois das etapas 1 a 3 (e de novo, se criar tabelas depois).
-- Resultado esperado: a lista das tabelas, todas com rls = true.
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================
-- ============================================================
-- SEGURANÇA DO BANCO — rode no SQL Editor do Supabase (pode rodar mais de uma
-- vez; é seguro). Faz três coisas:
--
-- 1) Liga a proteção por linha (RLS) em TODAS as tabelas. Sem regra de acesso
--    para a chave pública, nada é lido nem gravado por fora: o único caminho
--    são as rotas do servidor do sistema (que conferem login e permissão).
--    Antes, várias tabelas (produtos, lojas, clientes, vendas...) estavam sem
--    essa proteção.
-- 2) Tira da chave pública qualquer permissão direta nas tabelas e funções.
-- 3) Desativa o usuário de fábrica admin@armazem (senha "armazem", que ficou
--    pública no repositório).
-- ============================================================

-- 1) RLS em todas as tabelas do schema public (as atuais e as que existirem).
do $$
declare t record;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- 2) A chave pública (anon) e a de usuário logado (authenticated) não acessam
--    tabelas, sequências nem funções diretamente.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
-- O servidor do sistema (service_role) continua com acesso total.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

-- A função de login só pode ser chamada pelo servidor do sistema.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'verificar_login') then
    revoke all on function verificar_login(text, text) from public, anon, authenticated;
    grant execute on function verificar_login(text, text) to service_role;
    alter function verificar_login(text, text) set search_path = public, extensions;
  end if;
end $$;

-- 3) Usuário de fábrica: desativado. (O sistema também recusa a senha antiga.)
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'public' and table_name = 'usuarios') then
    update usuarios set ativo = false where lower(email) = 'admin@armazem';
  end if;
end $$;

-- Conferência: deve listar TODAS as tabelas com rls = true.
select tablename, rowsecurity as rls
from pg_tables where schemaname = 'public' order by tablename;
