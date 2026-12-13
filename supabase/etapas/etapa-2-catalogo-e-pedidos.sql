-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 2 de 6: catálogo e pedidos
--
-- Colunas que o catálogo e os pedidos usam. Precisa da etapa 1.
-- Resultado esperado: uma linha "etapa 2 concluída", com 4 e 4.
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- ---------- schema-produtos-relacional.sql ----------
-- ============================================================
-- Etapa 1 da migração relacional: catálogo em linhas na tabela `produtos`.
-- ADITIVO. Rode no SQL Editor. Guarda o modelo do app em jsonb (dados/cfg) +
-- colunas consultáveis (nome, categoria, preço) — uma linha por produto.
-- A migração dos dados do catalogo_app acontece sozinha no 1º acesso.
-- ============================================================
alter table produtos add column if not exists app_id  text;
-- Índice único de app_id: precisa ser completo (não parcial) para o
-- "on conflict (app_id)". Tem nome próprio de propósito: se uma versão antiga
-- deixou um índice parcial chamado idx_produtos_app_id, este vale mesmo assim,
-- e nada precisa ser apagado.
create unique index if not exists idx_produtos_app_id_unico on produtos (app_id);
alter table produtos add column if not exists dados   jsonb;
alter table produtos add column if not exists cfg     jsonb;
alter table produtos add column if not exists ordem   integer not null default 0;

-- ---------- schema-pedidos-refino.sql ----------
-- ============================================================
-- Refino de PEDIDOS — histórico, pagamento (pendente/pago/parcial), observação.
-- ADITIVO e não-destrutivo. Rode no SQL Editor do Supabase.
-- ============================================================
alter table pedidos add column if not exists historico    jsonb not null default '[]'::jsonb;
alter table pedidos add column if not exists pago_status   text  not null default 'pendente'; -- pendente|pago|parcial
alter table pedidos add column if not exists valor_pago    numeric(10,2) not null default 0;
alter table pedidos add column if not exists observacao    text;

-- Conferência da etapa 2.
select 'etapa 2 concluída' as resultado,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'produtos'
           and column_name in ('app_id', 'dados', 'cfg', 'ordem')) as colunas_do_catalogo,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'pedidos'
           and column_name in ('historico', 'pago_status', 'valor_pago', 'observacao')) as colunas_dos_pedidos;
