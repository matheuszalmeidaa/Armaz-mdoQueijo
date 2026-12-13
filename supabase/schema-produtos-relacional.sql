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
