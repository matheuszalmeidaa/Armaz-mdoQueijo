-- ============================================================
-- ARMAZÉM DO QUEIJO — instalação completa do banco, num arquivo só
--
-- São as 6 etapas da pasta supabase/etapas/ juntas. Prefira as etapas: são
-- pequenas e, se alguma der erro, as anteriores já ficaram feitas.
-- Serve para projeto novo e para projeto antigo restaurado; pode rodar de novo:
-- não apaga nada e não desfaz o que foi mudado no painel.
-- No fim aparece "Catálogo completo e fechado", com produtos_no_catalogo = 232.
--
-- Gerado por supabase/gerar-importacao.mjs — não edite à mão.
-- ============================================================

-- ############################################################
-- 1/13 · etapa-1-tabelas.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 1 de 6: tabelas
--
-- Cria as tabelas do sistema. O que já existir fica como está.
-- Resultado esperado: "Success. No rows returned".
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================
-- ============================================================
-- ARMAZÉM DO QUEIJO — Espinha (fonte única da verdade)
-- Postgres / Supabase
--
-- Pode rodar de novo: o que já existe é mantido como está (nada é apagado).
--
-- Princípios:
--  * Tudo é carimbado por loja (multi-loja desde o dia 1).
--  * Estoque = saldo por produto POR LOJA, rastreado por lotes com validade.
--  * Toda entrada/saída passa por `movimentacoes` (o "porquê" do estoque).
--  * Toda venda (PDV ou delivery) cai em `vendas`/`itens_venda`.
--  * KPIs (mais vendido por época, cliente inativo, perda) são CONSULTAS,
--    não tabelas — por isso a espinha vem primeiro.
--
-- POLÍTICA DE EXCLUSÃO (decisão do projeto): "nunca apaga, desativa".
--  * Entidades de negócio (produtos, clientes, lojas) usam SOFT DELETE
--    (coluna `ativo`/`ativa`). Somem da tela, mas o histórico fica intacto —
--    e no dia a dia nada trava por constraint (você não deleta, desativa).
--  * ON DELETE CASCADE só em FILHO PURO, que não existe sem o pai e é
--    apagado junto (faixas_preco de um produto, itens de uma venda, variantes,
--    config da loja).
--  * Referências que guardam HISTÓRICO (lotes, movimentacoes, vendas,
--    itens_venda -> produtos/lojas/clientes) usam ON DELETE RESTRICT: são o
--    guarda-costas do histórico financeiro.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Lojas ----------
create table if not exists lojas (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  aberta       boolean not null default true,   -- aberta AGORA (operacional)
  ativa        boolean not null default true,    -- soft delete (loja arquivada)
  arquivada_em timestamptz,
  criado_em    timestamptz not null default now()
);

-- ---------- Produtos (catálogo único: PDV + delivery) ----------
-- Dois modos de precificação:
--   'unidade' -> preço fixo por item (usa preco_venda)
--   'peso'    -> preço por kg; cliente escolhe um preset (pesos_sugeridos)
--                e o sistema calcula. Desconto por volume vem de faixas_preco.
do $$ begin
  create type tipo_preco as enum ('unidade', 'peso');
exception when duplicate_object then null;
end $$;

create table if not exists produtos (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null,
  descricao      text,
  categoria      text,                       -- Queijos, Doces, Vinho, Mel, Charcutaria...
  codigo_barras  text unique,                -- para o scanner (fase futura)
  tipo_preco     tipo_preco not null default 'unidade',
  preco_venda    numeric(10,2),              -- usado quando tipo_preco = 'unidade'
  preco_por_kg   numeric(10,2),              -- preço base quando tipo_preco = 'peso'
  -- Presets em GRAMAS que o cliente toca (não digita peso livre)
  pesos_sugeridos integer[] not null default '{200,300,400,500}',
  foto_url       text,
  video_url      text,                       -- vídeo do produto (URL)
  vinculado_id   uuid references produtos(id) on delete set null, -- "Vai bem com"
  ativo          boolean not null default true, -- soft delete
  arquivado_em   timestamptz,
  criado_em      timestamptz not null default now()
);

-- ---------- Variantes de produto (kit, tamanho, sabor) ----------
-- Filho puro do produto: apaga junto (cascade). Preço só vale p/ 'unidade'.
create table if not exists variantes (
  id           uuid primary key default gen_random_uuid(),
  produto_id   uuid not null references produtos(id) on delete cascade,
  nome         text not null,
  preco        numeric(10,2),
  descricao    text,
  foto_url     text,
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now()
);
create index if not exists idx_variantes_produto on variantes (produto_id);

-- ---------- Faixas de preço por volume (desconto que sobe o ticket) ----------
-- Poucas faixas por produto. Ex.: 200g→410/kg, 500g→385/kg, 1000g→360/kg.
-- Filho puro do produto (cascade).
create table if not exists faixas_preco (
  id           uuid primary key default gen_random_uuid(),
  produto_id   uuid not null references produtos(id) on delete cascade,
  peso_min_g   integer not null,             -- vale a partir deste peso
  preco_por_kg numeric(10,2) not null,
  unique (produto_id, peso_min_g)
);
create index if not exists idx_faixas_produto on faixas_preco (produto_id, peso_min_g);

-- ---------- Lotes de estoque (por produto, por loja, com validade) ----------
-- Guarda histórico de estoque -> RESTRICT (não some por acidente).
create table if not exists lotes (
  id           uuid primary key default gen_random_uuid(),
  produto_id   uuid not null references produtos(id) on delete restrict,
  loja_id      uuid not null references lojas(id) on delete restrict,
  quantidade   numeric(10,3) not null default 0, -- saldo atual do lote
  custo_unit   numeric(10,2),                     -- para margem e valor de perda
  validade     date,                              -- alerta de vencimento
  criado_em    timestamptz not null default now()
);
create index if not exists idx_lotes_produto_loja on lotes (produto_id, loja_id);
create index if not exists idx_lotes_validade on lotes (validade);

-- ---------- Movimentações (todo entra/sai do estoque) ----------
do $$ begin
  create type tipo_movimentacao as enum ('entrada', 'venda', 'perda', 'ajuste', 'transferencia');
exception when duplicate_object then null;
end $$;

create table if not exists movimentacoes (
  id           uuid primary key default gen_random_uuid(),
  produto_id   uuid not null references produtos(id) on delete restrict,
  loja_id      uuid not null references lojas(id) on delete restrict,
  lote_id      uuid references lotes(id) on delete restrict,
  tipo         tipo_movimentacao not null,
  quantidade   numeric(10,3) not null,   -- + entrada, - saída
  motivo       text,                     -- ex.: 'vencido', 'quebra', 'compra NF 123'
  venda_id     uuid,                     -- preenchido quando tipo = 'venda'
  criado_em    timestamptz not null default now()
);
create index if not exists idx_mov_produto_data on movimentacoes (produto_id, criado_em);
create index if not exists idx_mov_loja_tipo on movimentacoes (loja_id, tipo);

-- ---------- Clientes ----------
create table if not exists clientes (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  telefone     text,
  endereco     text,
  ativo        boolean not null default true, -- soft delete
  arquivado_em timestamptz,
  criado_em    timestamptz not null default now()
);
create index if not exists idx_clientes_telefone on clientes (telefone);

-- ---------- Vendas ----------
do $$ begin
  create type canal_venda as enum ('pdv', 'delivery');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type forma_pagamento as enum ('dinheiro', 'pix', 'debito', 'credito', 'outro');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type status_venda as enum (
    'aberta', 'paga', 'em_preparo', 'em_rota', 'concluida', 'cancelada'
  );
exception when duplicate_object then null;
end $$;

create table if not exists vendas (
  id           uuid primary key default gen_random_uuid(),
  loja_id      uuid not null references lojas(id) on delete restrict,
  cliente_id   uuid references clientes(id) on delete restrict,
  canal        canal_venda not null default 'pdv',
  status       status_venda not null default 'paga',
  pagamento    forma_pagamento,
  total        numeric(10,2) not null default 0,
  agendado     boolean not null default false,  -- pedido feito com a loja fechada
  agendado_para timestamptz,                    -- horário combinado (opcional)
  -- Suporte a offline: id gerado no dispositivo para deduplicar na sincronização
  id_local     text unique,
  criado_em    timestamptz not null default now()
);
create index if not exists idx_vendas_loja_data on vendas (loja_id, criado_em);
create index if not exists idx_vendas_canal on vendas (canal);

create table if not exists itens_venda (
  id             uuid primary key default gen_random_uuid(),
  venda_id       uuid not null references vendas(id) on delete cascade,
  produto_id     uuid not null references produtos(id) on delete restrict,
  variante_id    uuid references variantes(id) on delete set null,
  quantidade     numeric(10,3) not null default 1, -- itens por unidade
  -- Produtos por peso: cliente escolhe o preset (estimado); balança grava o real.
  peso_estimado_g integer,                  -- preset escolhido no pedido
  peso_real_g     integer,                  -- pesado ao cortar/embalar (PDV/expedição)
  preco_unit     numeric(10,2) not null,    -- preço/un OU preço/kg congelado na venda
  subtotal       numeric(10,2) not null
);
create index if not exists idx_itens_venda on itens_venda (venda_id);
create index if not exists idx_itens_produto on itens_venda (produto_id);

-- ---------- Configurações da loja (regras editáveis) ----------
-- Uma linha por loja. Espelha o `lib/config-store.ts` do app; arrays/objetos
-- (cupons, horários, exceções, redes) ficam em jsonb. Config é filho puro da
-- loja (cascade).
create table if not exists configuracoes_loja (
  loja_id            uuid primary key references lojas(id) on delete cascade,
  taxa_entrega       numeric(10,2) not null default 15,
  desconto_pix       numeric(4,3) not null default 0.05,   -- fração 0..1
  tempo_min          integer not null default 45,
  tempo_max          integer not null default 60,
  tolerancia_corte   integer not null default 10,          -- %
  cashback_ativo     boolean not null default true,
  cashback_percent   numeric(4,3) not null default 0.03,
  pedido_minimo      numeric(10,2) not null default 0,
  pix_chave          text default '',
  whatsapp           text default '',
  aceita_pedidos     boolean not null default true,
  entrega_ativa      boolean not null default true,
  retirada_ativa     boolean not null default true,
  agendamento_ativo  boolean not null default false,
  hero_img           text default '',
  hero_tag           text default '',
  hero_titulo        text default '',
  redes              jsonb not null default '{}'::jsonb,     -- {instagram,facebook,whatsapp}
  horarios           jsonb not null default '[]'::jsonb,     -- 7 dias {aberto,abre,fecha}
  excecoes           jsonb not null default '[]'::jsonb,     -- dias personalizados
  cupons             jsonb not null default '[]'::jsonb,     -- lista de cupons
  atualizado_em      timestamptz not null default now()
);

-- ---------- Config do app (uma linha, JSON) ----------
-- Config da loja (telefone, horários, taxa, Pix, redes, cupons, hero...) numa
-- única linha em JSON, para bater entre aparelhos sem depender de Auth/multi-loja.
-- RLS LIGADO e SEM policies anon: leitura/escrita só pelas rotas de servidor
-- (service_role). A tabela normalizada configuracoes_loja acima fica para a fase
-- de Auth/multi-loja.
create table if not exists config_app (
  id            text primary key default 'principal',
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table config_app enable row level security;

-- ---------- Catálogo do app (uma linha, JSON) ----------
-- Produtos + config por produto (vídeo/variantes) numa única linha JSON, para
-- o lojista editar/adicionar e refletir no delivery e no PDV em qualquer
-- aparelho. RLS ligado, sem policies anon: só as rotas de servidor acessam.
create table if not exists catalogo_app (
  id            text primary key default 'principal',
  produtos      jsonb not null default '[]'::jsonb,
  cfg           jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table catalogo_app enable row level security;

-- ---------- Estoque do app (uma linha, JSON) ----------
-- Saldo por produto (loja única): produtoId -> {saldo,min,validade}. RLS ligado,
-- sem policies anon: só as rotas de servidor acessam.
create table if not exists estoque_app (
  id            text primary key default 'principal',
  saldos        jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table estoque_app enable row level security;

-- ---------- Pedidos ao vivo (board delivery/PDV, denormalizado) ----------
-- Tabela pragmática para o fluxo ao vivo (recebimento/acompanhamento). Itens
-- ficam em jsonb (não precisa seedar o catálogo normalizado ainda). O relatório
-- financeiro/estoque usa vendas/itens_venda quando ligarmos a baixa de estoque.
-- RLS LIGADO e SEM policies para anon: todo acesso passa pelas rotas do servidor
-- (service_role). Assim nenhum dado de cliente fica exposto pela chave pública.
create table if not exists pedidos (
  id          uuid primary key default gen_random_uuid(),
  numero      text not null,
  cliente     text not null,
  telefone    text,
  canal       text not null default 'Delivery',   -- Delivery | PDV
  modo        text not null default 'entrega',     -- entrega | retirada
  entrega     text,
  pagamento   text,
  itens       jsonb not null default '[]'::jsonb,  -- [{nome,qtd,preco}]
  total       numeric(10,2) not null default 0,
  status      text not null default 'Novo',        -- Novo|Preparando|Em rota|Entregue
  agendado    boolean not null default false,
  pago        boolean not null default false,
  criado_em   timestamptz not null default now()
);
create index if not exists idx_pedidos_criado on pedidos (criado_em desc);
alter table pedidos enable row level security;
-- (sem create policy: apenas a service_role, que ignora RLS, acessa)

-- ============================================================
-- VISTAS DE APOIO (os "indicadores" nascem daqui)
-- ============================================================

-- Saldo consolidado por produto e loja (resolve "o que tem na outra loja")
create or replace view estoque_atual as
select
  l.produto_id,
  l.loja_id,
  sum(l.quantidade) as saldo,
  min(l.validade) filter (where l.quantidade > 0) as proxima_validade
from lotes l
group by l.produto_id, l.loja_id;

-- Lotes vencendo nos próximos 7 dias (alerta de validade)
create or replace view alerta_validade as
select
  lt.id as lote_id, lt.produto_id, p.nome as produto, lt.loja_id,
  lt.quantidade, lt.validade,
  (lt.validade - current_date) as dias_para_vencer
from lotes lt
join produtos p on p.id = lt.produto_id
where lt.quantidade > 0
  and lt.validade is not null
  and lt.validade <= current_date + interval '7 days'
order by lt.validade asc;

-- ============================================================
-- SEGURANÇA (fase de Auth — NÃO habilitar ainda)
-- ============================================================
-- Quando entrar o login (Supabase Auth) + papéis dono×operador, habilitar RLS
-- por loja. Esboço (deixado comentado de propósito):
--
--   alter table vendas enable row level security;
--   create policy vendas_por_loja on vendas
--     using (loja_id in (select loja_id from usuarios_loja where user_id = auth.uid()));
--
-- Repetir o padrão para produtos, lotes, movimentacoes, clientes, etc., a partir
-- de uma tabela de vínculo usuario -> loja + papel.


-- ############################################################
-- 2/13 · etapa-2-catalogo-e-pedidos.sql
-- ############################################################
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


-- ############################################################
-- 3/13 · etapa-3-atacado-e-login.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 3 de 6: atacado, perfis e login
--
-- Tabelas de perfis e usuários, campos do atacado e a função de login por
-- usuário. Precisa da etapa 1. A loja e o painel funcionam sem esta etapa
-- (o painel entra com a senha ADMIN_SENHA); ela prepara o que vem depois.
-- Resultado esperado: uma linha "etapa 3 concluída", com 3 e 1.
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- ---------- schema-atacado-v2.sql ----------
-- ============================================================
-- FASE A — Fundação relacional p/ Atacado, multi-loja, peso real, perfis
-- ADITIVO e NÃO-DESTRUTIVO: só estende o schema existente. Não mexe nas
-- tabelas *_app (JSON) que o app usa hoje — nada quebra ao rodar isto.
-- Rode no SQL Editor do Supabase. Blocos independentes; pode rodar tudo.
-- ============================================================

-- 1) Atacado como canal de venda (além de pdv/delivery)
--    (ADD VALUE não roda dentro de transação; rode esta linha sozinha se
--     o editor reclamar.)
alter type canal_venda add value if not exists 'atacado';

-- 2) Peso médio no produto (estimativa peça↔kg)
alter table produtos add column if not exists peso_medio_g integer;
alter table produtos add column if not exists estoque_minimo numeric(10,3) not null default 0;
-- Como o produto é vendido em cada canal (peça/kg/ambos):
alter table produtos add column if not exists venda_pdv       jsonb not null default '{"peca":true,"kg":false}'::jsonb;
alter table produtos add column if not exists venda_delivery  jsonb not null default '{"peca":true,"kg":false}'::jsonb;
alter table produtos add column if not exists venda_atacado   jsonb not null default '{"ativo":false,"unidade":"kg","minimo":0,"faixas":[]}'::jsonb;

-- 3) Item da venda: peça física + peso solicitado/real + LOJA DE ORIGEM por item
alter table itens_venda add column if not exists pecas          numeric(10,3);           -- qtd física de peças
alter table itens_venda add column if not exists peso_solicitado_g integer;              -- o que o cliente pediu
alter table itens_venda add column if not exists loja_origem_id uuid references lojas(id) on delete restrict;
alter table itens_venda add column if not exists observacao     text;
alter table itens_venda add column if not exists preco_editado  boolean not null default false; -- preço alterado manualmente
-- (peso_estimado_g e peso_real_g já existem no schema)

-- 4) Reserva de estoque no lote (disponível = quantidade - reservado)
alter table lotes add column if not exists reservado numeric(10,3) not null default 0;

-- 5) Perfis e usuários (permissões por perfil) — base p/ Supabase Auth
create table if not exists perfis (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null unique,             -- 'Administrador', 'Vendedor'...
  permissoes  jsonb not null default '{}'::jsonb, -- {"editar_preco":true,"cancelar_pedido":false,...}
  criado_em   timestamptz not null default now()
);

create table if not exists usuarios (
  id          uuid primary key,                 -- = auth.users.id (Supabase Auth)
  nome        text,
  perfil_id   uuid references perfis(id) on delete set null,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

-- Perfil admin padrão (todas as permissões)
insert into perfis (nome, permissoes)
values ('Administrador', '{
  "ver_pedidos":true,"criar_pedidos":true,"editar_pedidos":true,"editar_pedidos_antigos":true,
  "adicionar_item":true,"remover_item":true,"editar_qtd":true,"editar_peso":true,
  "editar_peso_real":true,"editar_preco":true,"cancelar_pedido":true,"cancelar_item":true,
  "alterar_loja_estoque":true,"ajustar_estoque":true,"ver_estoque_outras_lojas":true,
  "criar_comanda":true,"alterar_status":true,"iniciar_rota":true,"marcar_entregue":true
}'::jsonb)
on conflict (nome) do nothing;

-- 6) Auditoria de alterações relevantes (preço, peso, cancelamento...)
create table if not exists auditoria (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid,
  venda_id    uuid,
  acao        text not null,     -- 'editar_preco','cancelar_item','estornar'...
  detalhe     jsonb,
  criado_em   timestamptz not null default now()
);
create index if not exists idx_auditoria_venda on auditoria (venda_id, criado_em);

-- ============================================================
-- 7) FUNÇÕES ATÔMICAS DE ESTOQUE (concorrência segura)
--    Toda baixa/estorno passa por aqui: trava os lotes (FOR UPDATE),
--    consome por validade (FEFO) e registra movimentação. Impede vender
--    acima do saldo mesmo com pedidos simultâneos.
-- ============================================================

-- Baixa FEFO na loja: consome lotes com validade mais próxima primeiro.
create or replace function baixar_estoque(
  p_produto uuid, p_loja uuid, p_qtd numeric, p_venda uuid, p_motivo text default 'venda'
) returns void language plpgsql as $$
declare
  v_rest numeric := p_qtd;
  v_lote record;
  v_usa  numeric;
begin
  if p_qtd is null or p_qtd <= 0 then return; end if;
  for v_lote in
    select id, (quantidade - reservado) as disponivel
    from lotes
    where produto_id = p_produto and loja_id = p_loja and (quantidade - reservado) > 0
    order by validade nulls last, criado_em
    for update
  loop
    exit when v_rest <= 0;
    v_usa := least(v_rest, v_lote.disponivel);
    update lotes set quantidade = quantidade - v_usa where id = v_lote.id;
    insert into movimentacoes(produto_id, loja_id, lote_id, tipo, quantidade, motivo, venda_id)
      values (p_produto, p_loja, v_lote.id, 'venda', -v_usa, p_motivo, p_venda);
    v_rest := v_rest - v_usa;
  end loop;
  if v_rest > 0 then
    raise exception 'Estoque insuficiente na loja (faltam %)', v_rest
      using errcode = 'check_violation';
  end if;
end; $$;

-- Estorna todas as saídas de uma venda (cancelamento): devolve às mesmas lojas/lotes.
create or replace function estornar_venda(p_venda uuid) returns void language plpgsql as $$
declare m record;
begin
  for m in
    select * from movimentacoes where venda_id = p_venda and tipo = 'venda'
  loop
    update lotes set quantidade = quantidade + (-m.quantidade) where id = m.lote_id;
    insert into movimentacoes(produto_id, loja_id, lote_id, tipo, quantidade, motivo, venda_id)
      values (m.produto_id, m.loja_id, m.lote_id, 'ajuste', -m.quantidade, 'cancelamento', p_venda);
  end loop;
end; $$;

-- Saldo disponível (soma quantidade-reservado) por produto/loja.
create or replace function saldo_loja(p_produto uuid, p_loja uuid)
returns numeric language sql stable as $$
  select coalesce(sum(quantidade - reservado), 0)
  from lotes where produto_id = p_produto and loja_id = p_loja;
$$;

-- Saldo total do produto (todas as lojas).
create or replace function saldo_total(p_produto uuid)
returns numeric language sql stable as $$
  select coalesce(sum(quantidade - reservado), 0)
  from lotes where produto_id = p_produto;
$$;

-- ============================================================
-- 8) RLS: ligar nas novas tabelas (acesso só via rotas de servidor / service_role)
-- ============================================================
alter table perfis    enable row level security;
alter table usuarios  enable row level security;
alter table auditoria enable row level security;

-- ---------- schema-login.sql ----------
-- ============================================================
-- Login pelo Supabase — usuários com senha criptografada (pgcrypto).
-- ADITIVO. Rode no SQL Editor do Supabase.
-- ============================================================
create extension if not exists pgcrypto;

alter table usuarios add column if not exists email      text;
alter table usuarios add column if not exists senha_hash text;
create unique index if not exists idx_usuarios_email
  on usuarios (lower(email)) where email is not null;

-- Valida email + senha (compara com o hash) e retorna o usuário + perfil.
create or replace function verificar_login(p_email text, p_senha text)
returns table (id uuid, nome text, email text, perfil text, permissoes jsonb)
language sql
stable
security definer
as $$
  select u.id, u.nome, u.email, p.nome as perfil,
         coalesce(p.permissoes, '{}'::jsonb) as permissoes
  from usuarios u
  left join perfis p on p.id = u.perfil_id
  where u.ativo
    and lower(u.email) = lower(p_email)
    and u.senha_hash = crypt(p_senha, u.senha_hash)
  limit 1;
$$;

-- NÃO existe usuário nem senha de fábrica. Para criar o primeiro usuário do
-- painel, rode (trocando o e-mail e a senha por valores seus, senha com 12+
-- caracteres):
--
--   insert into usuarios (id, nome, email, senha_hash, perfil_id)
--   values (gen_random_uuid(), 'Seu nome', 'voce@exemplo.com',
--           crypt('UMA-SENHA-FORTE-SUA', gen_salt('bf', 12)),
--           (select id from perfis where nome = 'Administrador' limit 1));
--
-- Para trocar a senha de um usuário:
--
--   update usuarios set senha_hash = crypt('NOVA-SENHA-FORTE', gen_salt('bf', 12))
--   where lower(email) = 'voce@exemplo.com';

-- Conferência da etapa 3.
select 'etapa 3 concluída' as resultado,
       (select count(*) from pg_tables
         where schemaname = 'public' and tablename in ('perfis', 'usuarios', 'auditoria')) as tabelas_novas,
       (select count(*) from pg_proc where proname = 'verificar_login') as funcao_de_login;


-- ############################################################
-- 4/13 · etapa-4-protecao.sql
-- ############################################################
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


-- ############################################################
-- 5/13 · etapa-5-catalogo-1-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 1 de 8
--
-- Carrega os produtos 1 a 29 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 29 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 1 a 29: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cafe-gourmet-torrado-e-moido-250g', 'CAFÉ GOURMET TORRADO E MOÍDO 250g', 'Café gourmet', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/cafe-gourmet-torrado-e-moido-250g.webp',
       '{"id":"cafe-gourmet-torrado-e-moido-250g","nome":"CAFÉ GOURMET TORRADO E MOÍDO 250g","categoria":"Café gourmet","icone":"coffee","img":"/produtos/ola/cafe-gourmet-torrado-e-moido-250g.webp","tipo":"unidade","preco":42,"descricao":"café Gourmet Fenêtre torrado e moído – 250 gramas\nO café gourmet Fenêtre torrado é a escolha ideal para quem busca uma experiência sensorial superior na xícara. Produzido com grãos selecionados da espécie arábica , esse café apresenta qualidade elevada torra média e perfil equilibrado, características que definem a categoria gourmet .\nproduzido na Fazenda Lagoa de Boa Esperança -MG"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cafe-gourmet-torrado-e-moido-250g.webp"},{"url":"/produtos/ola/cafe-gourmet-torrado-e-moido-250g-2.webp"}]}'::jsonb,
       0, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-figueira-fazenda-atalaia', 'Queijo figueira Fazenda Atalaia', 'Novidades', 'unidade'::tipo_preco, 49::numeric, '/produtos/ola/queijo-figueira-fazenda-atalaia.webp',
       '{"id":"queijo-figueira-fazenda-atalaia","nome":"Queijo figueira Fazenda Atalaia","categoria":"Novidades","icone":"new_releases","img":"/produtos/ola/queijo-figueira-fazenda-atalaia.webp","tipo":"unidade","preco":49,"descricao":"Produzido pela premiada Fazenda Atalaia em Amparo, São Paulo, o Queijo Figueira é uma verdadeira obra-prima artesanal. Maturado por aproximadamente 120 dias, sua cor alaranjada vibrante é resultado do acréscimo de urucum natural na massa. Este queijo, que parece ter saído de um desenho animado, encanta com sua textura cremosa, fermentação propiônica suave e sabor levemente adocicado, que envolve o paladar.","novidade":true,"esgotado":true}'::jsonb,
       '{"variantes":[{"id":"queijo-figueira-fazenda-atalaia-v1","nome":"200 g","preco":49},{"id":"queijo-figueira-fazenda-atalaia-v2","nome":"500 g","preco":123}]}'::jsonb,
       1, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-emmental-fracionado', 'Queijo Emmental fracionado', 'Novidades', 'unidade'::tipo_preco, 78::numeric, '/produtos/ola/queijo-emmental-fracionado.webp',
       '{"id":"queijo-emmental-fracionado","nome":"Queijo Emmental fracionado","categoria":"Novidades","icone":"new_releases","img":"/produtos/ola/queijo-emmental-fracionado.webp","tipo":"unidade","preco":78,"descricao":"m queijo artesanal brasileiro, inspirado no clássico suíço, produzido em Soledade de Minas (MG) com leite de vaca, conhecido por suas características textura firme, olhaduras (buracos) marcantes e sabor suave, levemente adocicado, com notas de nozes","novidade":true,"esgotado":true}'::jsonb,
       '{"variantes":[{"id":"queijo-emmental-fracionado-v1","nome":"500 g","preco":78},{"id":"queijo-emmental-fracionado-v2","nome":"1 kg","preco":156}],"fotos":[{"url":"/produtos/ola/queijo-emmental-fracionado.webp"},{"url":"/produtos/ola/queijo-emmental-fracionado-2.webp"}]}'::jsonb,
       2, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-3-sabores-com-cafe-400g', 'Kit 3 sabores com café 400g', 'Novidades', 'unidade'::tipo_preco, 52::numeric, '/produtos/ola/kit-3-sabores-com-cafe-400g.webp',
       '{"id":"kit-3-sabores-com-cafe-400g","nome":"Kit 3 sabores com café 400g","categoria":"Novidades","icone":"new_releases","img":"/produtos/ola/kit-3-sabores-com-cafe-400g.webp","tipo":"unidade","preco":52,"descricao":"Produzido em Sacramento (MG), na microregião de Araxá, o Queijo J.M. é um verdadeiro queijo artesanal mineiro. 🏆 Ganhador de medalha de ouro no Prêmio do Fromage – França (2021).\n• Meia cura\n• Defumado\n• Grão de café\nUma combinação unida de sabores para quem aprecia queijo artesanal de verdade.","novidade":true}'::jsonb,
       '{}'::jsonb,
       3, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-e-marrom-glace-em-lata-jugu', 'Goiabada e marrom glacê em lata', 'Promoção', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu.webp',
       '{"id":"goiabada-e-marrom-glace-em-lata-jugu","nome":"Goiabada e marrom glacê em lata","categoria":"Promoção","icone":"sell","img":"/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu.webp","tipo":"unidade","preco":25,"descricao":"Os Doces de Goiaba e Marrom Glace do David são produzidos de forma artesanal, com a melhor matéria prima.\nEssa combinação segue com dois deliciosos doces tradicionais e típicos do interior paulista. Leve um pouco da infância e do sabor da culinária da roça para sua casa.\nRecomendamos o consumo puro, ou na composição de diversos pratos.\nO doce de Marrom Glace é produzido com batata doce, açúcar, agar-agar, e aroma natural de baunilha. O doce de Goiaba somente a Goiaba e açúcar.","esgotado":true,"precoAntigo":37}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu.webp"},{"url":"/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu-2.webp"}]}'::jsonb,
       4, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-coalho-430g', 'Queijo Coalho 430g', 'Coalho', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/queijo-coalho-430g.webp',
       '{"id":"queijo-coalho-430g","nome":"Queijo Coalho 430g","categoria":"Coalho","icone":"nutrition","img":"/produtos/ola/queijo-coalho-430g.webp","tipo":"unidade","preco":30}'::jsonb,
       '{}'::jsonb,
       5, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-coalho-possamai-ate-590gcopy', 'Queijo Coalho Possamai até 590g', 'Coalho', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/queijo-coalho-possamai-ate-590gcopy.webp',
       '{"id":"queijo-coalho-possamai-ate-590gcopy","nome":"Queijo Coalho Possamai até 590g","categoria":"Coalho","icone":"nutrition","img":"/produtos/ola/queijo-coalho-possamai-ate-590gcopy.webp","tipo":"unidade","preco":38,"descricao":"O Queijo Coalho Possamai é famoso por sua capacidade de não derreter como a maioria dos queijos, tornando-se a escolha perfeita para seu churrasco. Você pode assá-lo de diversas formas: - Na air fryer - Na churrasqueira - No forno - Em uma frigideira\n\nCaracterísticas do Produto:\n\nOrigem: Nordeste do Brasil\nConsistência: Semidura e elástica\nCor: Branca amarelada uniforme\nSabor: Ligeiramente ácido e salgad"}'::jsonb,
       '{"variantes":[{"id":"queijo-coalho-possamai-ate-590gcopy-v1","nome":"400 g","preco":38},{"id":"queijo-coalho-possamai-ate-590gcopy-v2","nome":"440 g","preco":42},{"id":"queijo-coalho-possamai-ate-590gcopy-v3","nome":"460 g","preco":45},{"id":"queijo-coalho-possamai-ate-590gcopy-v4","nome":"500 g","preco":48}]}'::jsonb,
       6, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-esmeralda-peso-aprox-430g', 'Queijo Esmeralda peso aprox. 430g', 'Tábua de frios', 'unidade'::tipo_preco, 68::numeric, '/produtos/ola/queijo-esmeralda-peso-aprox-430g.webp',
       '{"id":"queijo-esmeralda-peso-aprox-430g","nome":"Queijo Esmeralda peso aprox. 430g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-esmeralda-peso-aprox-430g.webp","tipo":"unidade","preco":68,"descricao":"O Queijo Esmeralda é uma criação autoral da Queijaria Velho Pitta, produzida artesanalmente em Itamonte, na Serra da Mantiqueira (MG). Elaborado com leite cru de vaca e molho pesto incorporado à massa, destaca-se pela sua marcante coloração esverdeada, aroma intenso e sabor sofisticado, unindo a tradição dos queijos artesanais mineiros à criatividade da alta gastronomia.\nProduzido com leite cru, pingo (fermento natural), coalho, salmoura e molho pesto, passa por um cuidadoso processo de maturaçã"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-esmeralda-peso-aprox-430g.webp"},{"url":"/produtos/ola/queijo-esmeralda-peso-aprox-430g-2.webp"}]}'::jsonb,
       7, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tetra-c-parmesao-capa-preta-muny', 'Queijo Tetra c/ Parmesão Capa Preta', 'Tábua de frios', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/queijo-tetra-c-parmesao-capa-preta-muny.webp',
       '{"id":"queijo-tetra-c-parmesao-capa-preta-muny","nome":"Queijo Tetra c/ Parmesão Capa Preta","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-tetra-c-parmesao-capa-preta-muny.webp","tipo":"unidade","preco":50,"descricao":"Contendo 4 Queijos sendo •Parmesão tradicional\n•Queijo Prato,\n•Parmesão capa preta\n•rockfort\nTetra acaba sendo excelente pra quem aprecia comer vários queijos e fanático/amante por fazer petiscos com amigos e familia\n\nPesando em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       8, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tetra', 'Queijo Tetra', 'Tábua de frios', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/queijo-tetra.webp',
       '{"id":"queijo-tetra","nome":"Queijo Tetra","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-tetra.webp","tipo":"unidade","preco":50,"descricao":"Contendo 4 Queijos sendo eles Reino(Cuia), Queijo Prato, Parmesão Fresco e Tilsit Mineiro\n\nTetra acaba sendo excelente pra quem aprecia comer vários queijos e fanático/amante por fazer petiscos com amigos e familia\n\nPesando em torno de 500 a 550 gramas"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-tetra.webp"},{"url":"/produtos/ola/queijo-tetra-2.webp"},{"url":"/produtos/ola/queijo-tetra-3.webp"},{"url":"/produtos/ola/queijo-tetra-4.webp"}]}'::jsonb,
       9, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-provolone-s-lombo-defumado', 'Kit Provolone s/ Lombo Defumado', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/kit-provolone-s-lombo-defumado.webp',
       '{"id":"kit-provolone-s-lombo-defumado","nome":"Kit Provolone s/ Lombo Defumado","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/kit-provolone-s-lombo-defumado.webp","tipo":"unidade","preco":45,"descricao":"kit contendo 3 Provolones\nsendo eles 1 Defumado, 1 Gouda e 1 Temperado com Chimichurri, Oregano e Pimenta Calabresa\n\nkit sendo excelente para quem aprecia e gosta de fazer petiscos em casa\nacabando se tornando um kit coringa na sua geladeira\ncada unidade do kit veem embalado a vácuo"}'::jsonb,
       '{}'::jsonb,
       10, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-reino-cuia', 'Queijo Reino (Cuia)', 'Tábua de frios', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/queijo-reino-cuia.webp',
       '{"id":"queijo-reino-cuia","nome":"Queijo Reino (Cuia)","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-reino-cuia.webp","tipo":"unidade","preco":50,"descricao":"O queijo do reino é uma variedade de queijo semiduro e maturado brasileiro, sendo considerado o primeiro queijo curado industrializado do Brasil. Seu nome surge da relação com os queijos importados da europa no século XIX, que assim como a pimenta-do-reino e farinha-do-reino eram considerados artigos de luxo\nEsse queijo é bem versátil. Podendo ser utilizado de várias maneiras: churrasco, petisco, tábua de frios.\nFeito na Serra da Canastra /MG\n\nPeso em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       11, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'gouda-vila-caipira-aprox-370g', 'Gouda Vila Caipira aprox 370g', 'Tábua de frios', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/gouda-vila-caipira-aprox-370g.webp',
       '{"id":"gouda-vila-caipira-aprox-370g","nome":"Gouda Vila Caipira aprox 370g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/gouda-vila-caipira-aprox-370g.webp","tipo":"unidade","preco":44,"descricao":"Um queijo de massa firme e prensada, textura lisa, pequenas brechas regulares e sabor tendendo à avelã.\nFeito com leite de vaca integral e produzido na região da Serra da Canastra.\nCom maturação de 4 meses, agrada apreciadores de produtos nobres pelo sabor intenso adocicado e suas olhaduras, os “buraquinhos” dão um charme a mais a essa delícia.\nPermite excelentes combinações com frutas, vinho tinto, cervejas e até mesmo doces e compotas\n\nPesando +- 370 gramas"}'::jsonb,
       '{}'::jsonb,
       12, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'meia-cura-defumado-com-mel-calamel', 'Meia cura defumado com mel Calamel', 'Tábua de frios', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/meia-cura-defumado-com-mel-calamel.webp',
       '{"id":"meia-cura-defumado-com-mel-calamel","nome":"Meia cura defumado com mel Calamel","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/meia-cura-defumado-com-mel-calamel.webp","tipo":"unidade","preco":48,"descricao":"Queijo Minas Meia Cura Defumado com Mel – aprox. 270g\nO Calamel é um Queijo Minas Meia Cura de sabor inconfundível, resultado da combinação entre a defumação artesanal e a maturação no mel das montanhas de Calambau e região. Sua textura macia e paladar agridoce equilibram o leve picante e salgado do queijo com o aroma defumado e a doçura natural do mel. Uma experiência única e sofisticada.\n🏅 Premiado com medalha de ouro na Expolac 2023.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/meia-cura-defumado-com-mel-calamel.webp"},{"url":"/produtos/ola/meia-cura-defumado-com-mel-calamel-2.webp"},{"url":"/produtos/ola/meia-cura-defumado-com-mel-calamel-3.webp"}]}'::jsonb,
       13, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimentinha-peso-aprox-290', 'Pimentinha peso aprox 290', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/pimentinha-peso-aprox-290.webp',
       '{"id":"pimentinha-peso-aprox-290","nome":"Pimentinha peso aprox 290","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/pimentinha-peso-aprox-290.webp","tipo":"unidade","preco":45,"descricao":"Queijo Artesanal Pimentinha - eleito o 3º melhor do mundo na Expoqueijo Araxá Internacional Cheese Awards 2021. Este queijo minas meia cura é perfeito para quem aprecia a combinação de picância e maciez. Feito artesanalmente com pimenta malagueta e corante natural de urucum, promete uma experiência única.\nIdeal para degustar em ocasiões especiais ou presentear."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pimentinha-peso-aprox-290.webp"},{"url":"/produtos/ola/pimentinha-peso-aprox-290-2.webp"},{"url":"/produtos/ola/pimentinha-peso-aprox-290-3.webp"}]}'::jsonb,
       14, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'reino-coracaopeso-aprox380g', 'Reino coração/Peso aprox.380g', 'Tábua de frios', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/reino-coracaopeso-aprox380g.webp',
       '{"id":"reino-coracaopeso-aprox380g","nome":"Reino coração/Peso aprox.380g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/reino-coracaopeso-aprox380g.webp","tipo":"unidade","preco":38,"esgotado":true}'::jsonb,
       '{}'::jsonb,
       15, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-temperado', 'Palito Temperado', 'Tábua de frios', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/palito-temperado.webp',
       '{"id":"palito-temperado","nome":"Palito Temperado","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-temperado.webp","tipo":"unidade","preco":42,"descricao":"Queijo em formato de palitos de mussarela de vaca\ndestacáveis e que desfiam muito\ntemperados com uma mistura de Chimichurri, Oregano e Pimenta Calabresa\n\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       16, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-puro', 'Palito Puro', 'Tábua de frios', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/palito-puro.webp',
       '{"id":"palito-puro","nome":"Palito Puro","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-puro.webp","tipo":"unidade","preco":42,"descricao":"Queijo em formato de palitos de mussarela de vaca\ndestacáveis e que desfiam muito\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       17, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bolinha-defumada-temperada', 'Bolinha Defumada Temperada', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/bolinha-defumada-temperada.webp',
       '{"id":"bolinha-defumada-temperada","nome":"Bolinha Defumada Temperada","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/bolinha-defumada-temperada.webp","tipo":"unidade","preco":45,"descricao":"Bolinhas de queijo musssarela de vaca defumadas e temperadas com Chimichurri, Orégano e Pimenta Calabresa\ntrazendo um sabor a mais a essa belezura !\ndifícil comer somente uma\n\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       18, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bolinha-defumada', 'Bolinha Defumada', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/bolinha-defumada.webp',
       '{"id":"bolinha-defumada","nome":"Bolinha Defumada","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/bolinha-defumada.webp","tipo":"unidade","preco":45,"descricao":"Bolinhas de queijo musssarela de vaca defumadas\ntrazendo um sabor a mais a essa belezura !\ndifícil comer somente uma\n\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       19, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tranca-defumada', 'Trança Defumada', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/tranca-defumada.webp',
       '{"id":"tranca-defumada","nome":"Trança Defumada","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/tranca-defumada.webp","tipo":"unidade","preco":45,"descricao":"Queijo Trança de Mussarela de vaca\ntrançadas manualmente uma a uma sendo um trabalho artesanal\nsendo defumada por um certo tempo trazendo um aroma e sabor característico do defumado\ncoberta por uma pastinha de alho\n\nPeso em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       20, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-defumado', 'Provolone Defumado', 'Tábua de frios', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/provolone-defumado.webp',
       '{"id":"provolone-defumado","nome":"Provolone Defumado","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/provolone-defumado.webp","tipo":"unidade","preco":42,"descricao":"Defumado por um certo tempo trazendo um aroma e sabor característico do defumado\nÉ o tradicional queijo de massa filada por dentro e firme e com sabor mais apurado\nO Queijo provolone é massa filada com boa textura para o corte e derretimento. Possui um sabor mais apurado, massa branca e consistente e casca amarela\nCom uma quantidade de sal a mais que outros queijos\n\nPeso em torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       21, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-temperado-sagrado-queijo', 'Palito Temperado Sagrado Queijo', 'Tábua de frios', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/palito-temperado-sagrado-queijo.webp',
       '{"id":"palito-temperado-sagrado-queijo","nome":"Palito Temperado Sagrado Queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-temperado-sagrado-queijo.webp","tipo":"unidade","preco":28,"descricao":"Peso 250g\n Queijo Mussarela Palito Temperado (com especiarias e ervas)","esgotado":true}'::jsonb,
       '{}'::jsonb,
       22, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-puro-sagrado-queijo', 'Palito Puro Sagrado Queijo', 'Tábua de frios', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/palito-puro-sagrado-queijo.webp',
       '{"id":"palito-puro-sagrado-queijo","nome":"Palito Puro Sagrado Queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-puro-sagrado-queijo.webp","tipo":"unidade","preco":28,"descricao":"Peso 250g\n Queijo Mussarela Palito tradicional."}'::jsonb,
       '{}'::jsonb,
       23, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'grana-padano-granparma', 'Grana Padano GranParma', 'Tábua de frios', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/grana-padano-granparma.webp',
       '{"id":"grana-padano-granparma","nome":"Grana Padano GranParma","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/grana-padano-granparma.webp","tipo":"unidade","preco":40,"descricao":"Proveniente de Piemonte, Lombardia, Emilia Romagna, Veneto e Trentino, mundialmente conhecido como o “Rei dos Queijos”, o Queijo Tipo Grana Granparma segue rigidamente a fórmula ancestral italiana, produzida a muitas gerações. Elaborado com leite cru de vaca, apresenta em seu exterior, casca muito dura, de cor amarelo forte, de textura lisa e normalmente oleosa\nO Granparma passa por um período de maturação até gerarem as propriedades típicas destes produtos, como sabor, aroma e granulação"}'::jsonb,
       '{}'::jsonb,
       24, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-defumado-sagrado-queijo', 'Provolone defumado Sagrado Queijo', 'Tábua de frios', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/provolone-defumado-sagrado-queijo.webp',
       '{"id":"provolone-defumado-sagrado-queijo","nome":"Provolone defumado Sagrado Queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/provolone-defumado-sagrado-queijo.webp","tipo":"unidade","preco":55,"descricao":"Queijo Provolone que é de origem italiana que se popularizou no Brasil .\nEle apresenta uma consistência mais firme, possui coloração amarelada, aroma agradável e um sabor levemente acentuado muito saboroso, o que favorece seu uso de diversas formas .","esgotado":true}'::jsonb,
       '{}'::jsonb,
       25, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tranca-c-tomate-seco-e-ervas-finas', 'Trança c/ tomate seco e ervas finas', 'Tábua de frios', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/tranca-c-tomate-seco-e-ervas-finas.webp',
       '{"id":"tranca-c-tomate-seco-e-ervas-finas","nome":"Trança c/ tomate seco e ervas finas","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/tranca-c-tomate-seco-e-ervas-finas.webp","tipo":"unidade","preco":58,"descricao":"Massa branca, fresca, uniforme e de aspecto filado, textura macia, sabor condimentado com especiarias, complementado pelo sabor do tomate seco.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/tranca-c-tomate-seco-e-ervas-finas.webp"},{"url":"/produtos/ola/tranca-c-tomate-seco-e-ervas-finas-2.webp"}]}'::jsonb,
       26, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tranca-c-alho-ervas-sagrado-queijo', 'Trança c/ alho ervas Sagrado queijo', 'Tábua de frios', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/tranca-c-alho-ervas-sagrado-queijo.webp',
       '{"id":"tranca-c-alho-ervas-sagrado-queijo","nome":"Trança c/ alho ervas Sagrado queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/tranca-c-alho-ervas-sagrado-queijo.webp","tipo":"unidade","preco":55,"descricao":"Massa branca, fresca, uniforme e de aspecto filado, textura macia, sabor condimentado com especiarias, complementado pelo sabor do alho ."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/tranca-c-alho-ervas-sagrado-queijo.webp"},{"url":"/produtos/ola/tranca-c-alho-ervas-sagrado-queijo-2.webp"}]}'::jsonb,
       27, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-a-tal-chica-tipo-gouda-550g', 'Queijo A tal chica tipo gouda 550g', 'Tábua de frios', 'unidade'::tipo_preco, 78::numeric, '/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g.webp',
       '{"id":"queijo-a-tal-chica-tipo-gouda-550g","nome":"Queijo A tal chica tipo gouda 550g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g.webp","tipo":"unidade","preco":78,"descricao":"Direto de Aiuruoca, nas montanhas da Serra da Mantiqueira, nasce um queijo que carrega história, afeto e tradição. A Tal da Chica é um queijo tipo Gouda que homenageia sua criadora, a Francisca — carinhosamente chamada de Chica —, conhecida na região por suas receitas autorais e pelo uso de um fermento natural centenário.\n\nCom casca amarela, como os Goudas holandeses clássicos, esse queijo se destaca pelo sabor levemente adocicado, massa macia e presença de olhaduras bem distribuídas. Na boca,"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g.webp"},{"url":"/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g-2.webp"}]}'::jsonb,
       28, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 6/13 · etapa-5-catalogo-2-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 2 de 8
--
-- Carrega os produtos 30 a 58 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 58 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 30 a 58: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-3-sabores-com-ao-vinho-400g', 'Kit 3 sabores com ao vinho 400g', 'Tábua de frios', 'unidade'::tipo_preco, 52::numeric, '/produtos/ola/kit-3-sabores-com-ao-vinho-400g.webp',
       '{"id":"kit-3-sabores-com-ao-vinho-400g","nome":"Kit 3 sabores com ao vinho 400g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/kit-3-sabores-com-ao-vinho-400g.webp","tipo":"unidade","preco":52,"descricao":"Produzido em Sacramento (MG), na microregião de Araxá, o Queijo J.M. é um verdadeiro queijo artesanal mineiro. 🏆 Ganhador de medalha de ouro no Prêmio do Fromage – França (2021).\n• Meia cura\n• Defumado\n• ao vinho\nUma combinação única de sabores para quem aprecia queijo artesanal de verdade."}'::jsonb,
       '{}'::jsonb,
       29, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'escondidinho-de-carne-de-sol-600g', 'Escondidinho de carne de Sol 600g', 'Congelados', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/escondidinho-de-carne-de-sol-600g.webp',
       '{"id":"escondidinho-de-carne-de-sol-600g","nome":"Escondidinho de carne de Sol 600g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/escondidinho-de-carne-de-sol-600g.webp","tipo":"unidade","preco":54,"descricao":"ingredientes:\nAipim, carne de sol, cebola, leite , queijo, manteiga e sal\nModo de fazer:\n•Distribua o alimento uniformemente na bandeja.\n•coloque a bandeja no centro da assadeira e coloque para assar sem encostar nas paredes ou porta do forno ;E possível usar duas assadeiras de uma vez dentro da assadeira, sem encostar uma na outra.\nUse luvas térmicas,\nDeixe repousar por dois minutos antes de servir:\n•a tampa não deve ir ao forno\n•Não gratinas"}'::jsonb,
       '{}'::jsonb,
       30, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lasanha-de-frango-500g-zg3w', 'Lasanha de frango 500g', 'Congelados', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/lasanha-de-frango-500g-zg3w.webp',
       '{"id":"lasanha-de-frango-500g-zg3w","nome":"Lasanha de frango 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/lasanha-de-frango-500g-zg3w.webp","tipo":"unidade","preco":34,"descricao":"Instruções de uso:\nPreaqueça o forno a 175° por 20 min.\n-Distribua o alimento uniformemente na bandeja;\n-coloque a bandeja no centro de uma assadeira e coloque assar sem encostar nas paredes ou porta do forno:E possível usar duas bandejas de uma vez dentro da assadeira , sem encostar uma na outra\n- Remova a assadeira do forno com a bandeja dentro.\nUse luvas térmicas;\n- Deixe repousar por 2 minutos antes de servir;\n- Tampa não deve ir ao forno;\n- Não gratinar"}'::jsonb,
       '{}'::jsonb,
       31, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lasanha-de-carne-500g', 'Lasanha de carne 500g', 'Congelados', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/lasanha-de-carne-500g.webp',
       '{"id":"lasanha-de-carne-500g","nome":"Lasanha de carne 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/lasanha-de-carne-500g.webp","tipo":"unidade","preco":34,"descricao":"Instruções de uso:\nPreaqueça o forno a 175° por 20 min.\n-Distribua o alimento uniformemente na bandeja;\n-coloque a bandeja no centro de uma assadeira e coloque assar sem encostar nas paredes ou porta do forno:E possível usar duas bandejas de uma vez dentro da assadeira , sem encostar uma na outra\n- Remova a assadeira do forno com a bandeja dentro.\nUse luvas térmicas;\n- Deixe repousar por 2 minutos antes de servir;\n- Tampa não deve ir ao forno;\n- Não gratinar"}'::jsonb,
       '{}'::jsonb,
       32, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'catado-de-aratu', 'Catado de Aratú', 'Congelados', 'unidade'::tipo_preco, 95::numeric, '/produtos/ola/catado-de-aratu.webp',
       '{"id":"catado-de-aratu","nome":"Catado de Aratú","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/catado-de-aratu.webp","tipo":"unidade","preco":95,"descricao":"ingredientes:\ncatado de aratu\ncebola\ntomate\nleite de coco\ndendê\ncheiro verde e sal"}'::jsonb,
       '{}'::jsonb,
       33, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'quibe-para-airfryer-500g', 'Quibe para Airfryer 500g', 'Congelados', 'unidade'::tipo_preco, 47::numeric, '/produtos/ola/quibe-para-airfryer-500g.webp',
       '{"id":"quibe-para-airfryer-500g","nome":"Quibe para Airfryer 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/quibe-para-airfryer-500g.webp","tipo":"unidade","preco":47,"descricao":"ingredientes:\nTriguilho, carne bovina, cebola, cheiro verde, azeite de oliva e sal\nPreparo:\nainda congelado colocar na airfryer com temperatura 200° por min.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/quibe-para-airfryer-500g.webp"},{"url":"/produtos/ola/quibe-para-airfryer-500g-2.webp"}]}'::jsonb,
       34, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-calabresa-c-limao-siciliano', 'Pizza calabresa c/ limão siciliano', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-calabresa-c-limao-siciliano.webp',
       '{"id":"pizza-calabresa-c-limao-siciliano","nome":"Pizza calabresa c/ limão siciliano","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-calabresa-c-limao-siciliano.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Calabresa com limão siciliano\n\ningredientes:\nfarinha de trigo, queijo artesanal, calabresa, cebola, raspa de limão siciliano, azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       35, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-carne-do-sol-com-banana-terra', 'Pizza .carne do sol com banana terra', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-carne-do-sol-com-banana-terra.webp',
       '{"id":"pizza-carne-do-sol-com-banana-terra","nome":"Pizza .carne do sol com banana terra","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-carne-do-sol-com-banana-terra.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Sabor: carne do sol com banana da terra\n\ningredientes:\nfarinha de trigo, queijo artesanal, carne do sol, banana da terra, cebola, , azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       36, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-frango-com-gorgonzola', 'Pizza frango com gorgonzola', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-frango-com-gorgonzola.webp',
       '{"id":"pizza-frango-com-gorgonzola","nome":"Pizza frango com gorgonzola","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-frango-com-gorgonzola.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Sabor: frango com gorgonzola\n\ningredientes:\nfarinha de trigo, queijo artesanal, frango, milho, gorgonzola , cebola, , azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       37, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-peito-de-peru-com-alho-poro', 'Pizza peito de peru com alho poró', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-peito-de-peru-com-alho-poro.webp',
       '{"id":"pizza-peito-de-peru-com-alho-poro","nome":"Pizza peito de peru com alho poró","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-peito-de-peru-com-alho-poro.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Sabor: frango com gorgonzola\n\ningredientes:\nfarinha de trigo, queijo artesanal, feito de perú com alho porò e bacon, cebola, , azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       38, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'caipim-camarao-com-cream-cheese-va8a', 'C.Aipim Camarão com cream cheese', 'Congelados', 'unidade'::tipo_preco, 47::numeric, '/produtos/ola/caipim-camarao-com-cream-cheese-va8a.webp',
       '{"id":"caipim-camarao-com-cream-cheese-va8a","nome":"C.Aipim Camarão com cream cheese","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/caipim-camarao-com-cream-cheese-va8a.webp","tipo":"unidade","preco":47,"descricao":"Copinho de Aipim recheado Camarão com cream cheese\nAlém de prático e deliciosos, os copinhos são feitos de \"Puro \"aipim\"? é isso mesmo ,só leva aipim,manteiga e são na massa!!\ncontém 12 copinhos.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/caipim-camarao-com-cream-cheese-va8a.webp"},{"url":"/produtos/ola/caipim-camarao-com-cream-cheese-va8a-2.webp"}]}'::jsonb,
       39, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'caipim-file-mignon-molho-gorgonzola-xk9o', 'C.Aipim filé mignon molho gorgonzola', 'Congelados', 'unidade'::tipo_preco, 47::numeric, '/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o.webp',
       '{"id":"caipim-file-mignon-molho-gorgonzola-xk9o","nome":"C.Aipim filé mignon molho gorgonzola","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o.webp","tipo":"unidade","preco":47,"descricao":"Copinho de Aipim recheado Filé Mignon com molho de Gorgonzola\nAlém de prático e deliciosos, os copinhos são feitos de \"Puro \"aipim\"? é isso mesmo ,só leva aipim,manteiga e são na massa!!\ncontém 12 copinhos."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o.webp"},{"url":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o-2.webp"},{"url":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o-3.webp"}]}'::jsonb,
       40, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'caldo-carne-do-sol-com-aipim-500g', 'Caldo carne do Sol com aipim 500g', 'Congelados', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/caldo-carne-do-sol-com-aipim-500g.webp',
       '{"id":"caldo-carne-do-sol-com-aipim-500g","nome":"Caldo carne do Sol com aipim 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/caldo-carne-do-sol-com-aipim-500g.webp","tipo":"unidade","preco":32,"descricao":"Ingredientes:\nAipim, carne, cebola, pimentão, alho, cheiro verde e sal."}'::jsonb,
       '{}'::jsonb,
       41, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-cabotia-com-gengibre-500g', 'Creme de Cabotia com gengibre 500g', 'Congelados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/creme-de-cabotia-com-gengibre-500g.webp',
       '{"id":"creme-de-cabotia-com-gengibre-500g","nome":"Creme de Cabotia com gengibre 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/creme-de-cabotia-com-gengibre-500g.webp","tipo":"unidade","preco":30,"descricao":"Ingredientes:\nAbóbora cabotià, leite coco, cebola , azeite oliva, alho, gengibre, curcuma e sal."}'::jsonb,
       '{}'::jsonb,
       42, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-jordao-pasta-mole-0300g', 'Queijo Jordão Pasta Mole 0,300g', 'Queijo casca florida', 'unidade'::tipo_preco, 78::numeric, '/produtos/ola/queijo-jordao-pasta-mole-0300g.webp',
       '{"id":"queijo-jordao-pasta-mole-0300g","nome":"Queijo Jordão Pasta Mole 0,300g","categoria":"Queijo casca florida","icone":"nutrition","img":"/produtos/ola/queijo-jordao-pasta-mole-0300g.webp","tipo":"unidade","preco":78,"descricao":"Queijo do Jordão pasta mole\nProduzido por família portuguesa e inspirado no queijo Serra da estrela de Portugal\n porém com leite de vaca Jersey e Brasileiro\n\nPossui uma massa cremosa e amanteigada por dentro\nSendo excelente para consumir ele com torradas e entre outros\n\nIdeal para corte dele seria retirar a tampa do queijo fazendo assim estilo uma panela e não cortar em fatias\n\nPeso em torno de 370 a 420 gramas"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-jordao-pasta-mole-0300g.webp"},{"url":"/produtos/ola/queijo-jordao-pasta-mole-0300g-2.webp"}]}'::jsonb,
       43, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'torradas-super-finas-44g', 'Torradas Super finas 44g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 15::numeric, '/produtos/ola/torradas-super-finas-44g.webp',
       '{"id":"torradas-super-finas-44g","nome":"Torradas Super finas 44g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/torradas-super-finas-44g.webp","tipo":"unidade","preco":15,"descricao":"Poucos alimentos combinam tão bem com queijos como pães e torradas. Mas o queijo deve brilhar e o pão ou a torrada devem ser coadjuvantes, sem mascarar ou se sobrepor ao sabor dos queijos. Pensando nisso lançamos as torradas super finas Vermont, formando uma base delicada e na medida para uma deliciosa degustação de queijos e patês."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/torradas-super-finas-44g.webp"},{"url":"/produtos/ola/torradas-super-finas-44g-2.webp"}]}'::jsonb,
       44, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palitos-crocantes-grissini-90g', 'Palitos crocantes Grissini 90g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/palitos-crocantes-grissini-90g.webp',
       '{"id":"palitos-crocantes-grissini-90g","nome":"Palitos crocantes Grissini 90g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/palitos-crocantes-grissini-90g.webp","tipo":"unidade","preco":20,"descricao":"Os grissini são palitos finos e crocantes, perfeitos para acompanhar queijos cremosos e compor tábuas de aperitivos com elegância e sabor.Leves, possuem textura crocante e sabor suave, que harmoniza perfeitamente com diferentes tipos de queijos .Ideal para servir em momentos especiais,receber amigos ou completar uma tábua de e frios ."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/palitos-crocantes-grissini-90g.webp"},{"url":"/produtos/ola/palitos-crocantes-grissini-90g-2.webp"}]}'::jsonb,
       45, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canudinhos-200g-de-35-a-40-unid', 'Canudinhos 200g de 35 a 40 unid', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/canudinhos-200g-de-35-a-40-unid.webp',
       '{"id":"canudinhos-200g-de-35-a-40-unid","nome":"Canudinhos 200g de 35 a 40 unid","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/canudinhos-200g-de-35-a-40-unid.webp","tipo":"unidade","preco":30,"descricao":"você já experimentou a crocância irresistível dos nossos canudinhos?feito com ingredientes selecionados eles são perfeitos para qualquer momento!"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canudinhos-200g-de-35-a-40-unid.webp"},{"url":"/produtos/ola/canudinhos-200g-de-35-a-40-unid-2.webp"},{"url":"/produtos/ola/canudinhos-200g-de-35-a-40-unid-3.webp"}]}'::jsonb,
       46, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'risoto-pomodori-200g', 'Risoto Pomodori. 200g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/risoto-pomodori-200g.webp',
       '{"id":"risoto-pomodori-200g","nome":"Risoto Pomodori. 200g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/risoto-pomodori-200g.webp","tipo":"unidade","preco":36,"descricao":". O preparo é super simples refogue no azeite ou manteiga, acrescente vinho branco ( opcional ) , adicione agua quente aos poucos mexendo sempre, ate adquirir o ponto desejado .Acerte o sal a gosto . Acrescente queijo se desejar . Pronto em aprox 20 minutinhos. Ingredientes : Arroz arbóreo, tomate seco , castanha de caju, cebola desidratada, alho poro desidratado, cenoura em flocos, alho em flocos, sal rosa, louro folha e cravo da índia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/risoto-pomodori-200g.webp"},{"url":"/produtos/ola/risoto-pomodori-200g-2.webp"}]}'::jsonb,
       47, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'risoto-cogumelos-200g', 'Risoto Cogumelos. 200g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/risoto-cogumelos-200g.webp',
       '{"id":"risoto-cogumelos-200g","nome":"Risoto Cogumelos. 200g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/risoto-cogumelos-200g.webp","tipo":"unidade","preco":36,"descricao":".O preparo é super simples refogue no azeite ou manteiga, acrescente vinho branco ( opcional ) , adicione agua quente aos poucos mexendo sempre, ate adquirir o ponto desejado .Acerte o sal a gosto . Acrescente queijo se desejar . Pronto em aprox 20 minutinhos. Ingredientes : Arroz arbóreo, funghi secchi, shitake secchi, cebola desidratada, alho poro desidratado, cenoura em flocos, alho em flocos, sal rosa, louro folha e cravo da índia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/risoto-cogumelos-200g.webp"},{"url":"/produtos/ola/risoto-cogumelos-200g-2.webp"}]}'::jsonb,
       48, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tostata-de-tomate-seco-180g', 'Tostata de tomate seco 180g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/tostata-de-tomate-seco-180g.webp',
       '{"id":"tostata-de-tomate-seco-180g","nome":"Tostata de tomate seco 180g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/tostata-de-tomate-seco-180g.webp","tipo":"unidade","preco":32,"descricao":"Imagine fatias\nde pão cuidadosamente selecionadas, tostadas à perfeição, cobertas por uma generosa camada de\ntomates frescos picados, temperados com azeite extra virgem, e um toque de sal e pimenta.\nAo morder essa delícia, você será transportado para um campo italiano banhado pelo sol, onde os\nsabores frescos e vibrantes dos tomates se unem à crocante do pão, criando uma explosão de sabor\nautêntico e irresistível. Ideal para quem aprecia a simplicidade e a tradição da culinária italiana"}'::jsonb,
       '{}'::jsonb,
       49, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-puro', 'Provolone Desidratado Puro', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-puro.webp',
       '{"id":"provolone-desidratado-puro","nome":"Provolone Desidratado Puro","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-puro.webp","tipo":"unidade","preco":25,"descricao":"Queijo Provolone desidratado é uma excelente maneira de snack\nainda mais com uma geleia 160 gramas em torno\nacaba sendo difícil comer 1 só"}'::jsonb,
       '{}'::jsonb,
       50, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-c-goiabada', 'Provolone Desidratado c/ Goiabada', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/provolone-desidratado-c-goiabada.webp',
       '{"id":"provolone-desidratado-c-goiabada","nome":"Provolone Desidratado c/ Goiabada","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-c-goiabada.webp","tipo":"unidade","preco":35,"descricao":"é composto de duas rodelas de queijo provolone desidratadas recheadas no meio com doce de goiabada para comer de lanchinho, para matar a vontade de um doce ou apenas para petiscar.\numa mistura de sabores ! Salgado e doce\ntrazendo uma harmonia e baixando o teor de sal do provolone\ndifícil comer um só\n\nem torno de 360 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       51, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-gouda', 'Provolone Desidratado Gouda', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-gouda.webp',
       '{"id":"provolone-desidratado-gouda","nome":"Provolone Desidratado Gouda","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-gouda.webp","tipo":"unidade","preco":25,"descricao":"Queijo Provolone desidratado é uma excelente maneira de snack\nainda mais com uma geleia\nacaba sendo difícil comer 1 só\n\n160 gramas em torno","esgotado":true}'::jsonb,
       '{}'::jsonb,
       52, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-reino', 'Provolone Desidratado Reino', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-reino.webp',
       '{"id":"provolone-desidratado-reino","nome":"Provolone Desidratado Reino","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-reino.webp","tipo":"unidade","preco":25,"descricao":"Queijo Provolone desidratado é uma excelente maneira de snack\nainda mais com uma geleia\nacaba sendo difícil comer 1 só\n\n160 gramas em torno","esgotado":true}'::jsonb,
       '{}'::jsonb,
       53, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pururuca-sabor-pim120g', 'Pururuca sabor pim120g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/pururuca-sabor-pim120g.webp',
       '{"id":"pururuca-sabor-pim120g","nome":"Pururuca sabor pim120g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/pururuca-sabor-pim120g.webp","tipo":"unidade","preco":20}'::jsonb,
       '{}'::jsonb,
       54, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pururuca-tradicional-120g', 'Pururuca tradicional 120g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/pururuca-tradicional-120g.webp',
       '{"id":"pururuca-tradicional-120g","nome":"Pururuca tradicional 120g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/pururuca-tradicional-120g.webp","tipo":"unidade","preco":20,"esgotado":true}'::jsonb,
       '{}'::jsonb,
       55, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pururuca-limao-l-120g', 'Pururuca limão l 120g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/pururuca-limao-l-120g.webp',
       '{"id":"pururuca-limao-l-120g","nome":"Pururuca limão l 120g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/pururuca-limao-l-120g.webp","tipo":"unidade","preco":20,"esgotado":true}'::jsonb,
       '{}'::jsonb,
       56, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'burrata-de-vaca', 'Burrata de Vaca', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/burrata-de-vaca.webp',
       '{"id":"burrata-de-vaca","nome":"Burrata de Vaca","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/burrata-de-vaca.webp","tipo":"unidade","preco":40,"descricao":"A burrata é um tipo de queijo desenvolvido na Itália, no século XX. Se parece com um queijo mussarela fresco com um recheio cremoso, que se assemelha mais à uma coalhada maravilhosa\nEssa receita foi criada como uma estratégia para minimizar o desperdício de alimentos no processo de fabricação de queijos, na cidade de Andria, Itália"}'::jsonb,
       '{}'::jsonb,
       57, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 7/13 · etapa-5-catalogo-3-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 3 de 8
--
-- Carrega os produtos 59 a 87 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 87 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 59 a 87: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-artesanal-real', 'Manteiga artesanal Real', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/manteiga-artesanal-real.webp',
       '{"id":"manteiga-artesanal-real","nome":"Manteiga artesanal Real","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-artesanal-real.webp","tipo":"unidade","preco":28,"descricao":"Manteiga Artesanal Real – Sabor autêntico desde 1925\nCremosa, rica e naturalmente deliciosa\nSinta o verdadeiro sabor da manteiga com a tradicional Manteiga Artesanal Real. Produzida desde 1925, ela mantém viva a essência do preparo artesanal, aliando qualidade incomparável e ingredientes naturais, sem nenhum aditivo artificial. Com textura cremosa, cor amarelinha natural e um sabor marcante.\n🔸 Ingredientes: Creme de leite sal e fermento láctico\n🔸 sem corante artificiais"}'::jsonb,
       '{"variantes":[{"id":"manteiga-artesanal-real-v1","nome":"200 g","preco":28},{"id":"manteiga-artesanal-real-v2","nome":"500 g","preco":58}],"fotos":[{"url":"/produtos/ola/manteiga-artesanal-real.webp"},{"url":"/produtos/ola/manteiga-artesanal-real-2.webp"}]}'::jsonb,
       58, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-artesanal-patricia-500g', 'Manteiga artesanal Patricia 500g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/manteiga-artesanal-patricia-500g.webp',
       '{"id":"manteiga-artesanal-patricia-500g","nome":"Manteiga artesanal Patricia 500g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-artesanal-patricia-500g.webp","tipo":"unidade","preco":58,"descricao":"Manteiga Artesanal Patricia – Sabor autêntico desde 1925\nCremosa, rica e naturalmente deliciosa\nSinta o verdadeiro sabor da manteiga com a tradicional Manteiga Artesanal Patricia Produzida desde 1925, ela mantém viva a essência do preparo artesanal, aliando qualidade incomparável e ingredientes naturais, sem nenhum aditivo artificial. Com textura cremosa, cor amarelinha natural e um sabor marcante.\n🔸 Ingredientes: Creme de leite sal e fermento láctico\n🔸 sem corante artificiais"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/manteiga-artesanal-patricia-500g.webp"},{"url":"/produtos/ola/manteiga-artesanal-patricia-500g-2.webp"}]}'::jsonb,
       59, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-garrafa-500ml', 'Manteiga garrafa 500ml', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/manteiga-garrafa-500ml.webp',
       '{"id":"manteiga-garrafa-500ml","nome":"Manteiga garrafa 500ml","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-garrafa-500ml.webp","tipo":"unidade","preco":36,"descricao":"MANTEIGA DE GARRAFA PURA 350 ML (A MELHOR DO NORTE DE MINAS)\n\nDESCRIÇÃO DO PRODUTO:\nA manteiga de garrafa é um tipo de manteiga que se mantém líquida em temperatura ambiente. Como o próprio nome deixa entender, é comercializada em garrafas e é um produto típico e muito consumido no Nordeste do Brasil.\nÉ muito utilizada como ingrediente de diversos pratos regionais, ou mesmo como um acompanhamento na carne de sol com macaxeira e feijão-verde ou feijão fradinho, no bode na brasa, no baião de dois,","esgotado":true}'::jsonb,
       '{}'::jsonb,
       60, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-premiada-generosa-500g', 'MANTEIGA PREMIADA GENEROSA 500G', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/manteiga-premiada-generosa-500g.webp',
       '{"id":"manteiga-premiada-generosa-500g","nome":"MANTEIGA PREMIADA GENEROSA 500G","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-premiada-generosa-500g.webp","tipo":"unidade","preco":35,"descricao":"Manteiga Generosa de Andrelândia – Sabor, tradição e carinho em cada colherada\n\nA Manteiga Generosa de Andrelândia é daquelas que encantam só de abrir o pote. Feita de forma artesanal, com leite fresco das vacas da região, ela traz a verdadeira essência da roça mineira. Sua cor naturalmente dourada e o aroma suave revelam todo o cuidado na produção, mantendo a pureza e o sabor de antigamente.\nPerfeita para passar no pão quentinho, acompanhar um café passado na hora ou dar aquele toque especial n"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/manteiga-premiada-generosa-500g.webp"},{"url":"/produtos/ola/manteiga-premiada-generosa-500g-2.webp"}]}'::jsonb,
       61, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pate-de-gorgonzola-220g', 'Patê de Gorgonzola 220g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pate-de-gorgonzola-220g.webp',
       '{"id":"pate-de-gorgonzola-220g","nome":"Patê de Gorgonzola 220g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/pate-de-gorgonzola-220g.webp","tipo":"unidade","preco":30,"descricao":"Queijo muito conhecido por seu rico sabor\nde mofo azul acabdnod trazendo todo seu sabor\nagora em pate para facilitar e trazer harmonia e um sabor surpeendente"}'::jsonb,
       '{}'::jsonb,
       62, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'fondue-queijo-400g-hz78', 'Fondue Queijo 400g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/fondue-queijo-400g-hz78.webp',
       '{"id":"fondue-queijo-400g-hz78","nome":"Fondue Queijo 400g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/fondue-queijo-400g-hz78.webp","tipo":"unidade","preco":54,"categoriasExtras":["Promoção"],"descricao":"Fondue com 400g pronto para consumo, apenas aquecer.\n\nTambém pode ser usado como molho para massas e carnes.\n\nProduzido em Pomerode SC\n\nServe de 3 a 4 pessoas","precoAntigo":62}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/fondue-queijo-400g-hz78.webp"},{"url":"/produtos/ola/fondue-queijo-400g-hz78-2.webp"},{"url":"/produtos/ola/fondue-queijo-400g-hz78-3.webp"}]}'::jsonb,
       63, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pate-de-gorgonzola-c-damasco-220g', 'Patê de Gorgonzola c/ Damasco 220g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pate-de-gorgonzola-c-damasco-220g.webp',
       '{"id":"pate-de-gorgonzola-c-damasco-220g","nome":"Patê de Gorgonzola c/ Damasco 220g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/pate-de-gorgonzola-c-damasco-220g.webp","tipo":"unidade","preco":30,"descricao":"Queijo muito conhecido por seu rico sabor e ainda mais com damasco em cima !\nde mofo azul acabando trazendo todo seu sabor\nagora em patê para facilitar e trazer harmonia e um sabor surpreendente"}'::jsonb,
       '{}'::jsonb,
       64, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'recheado-c-requeijao-vertente-350g', 'Recheado c/ Requeijão Vertente 350g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/recheado-c-requeijao-vertente-350g.webp',
       '{"id":"recheado-c-requeijao-vertente-350g","nome":"Recheado c/ Requeijão Vertente 350g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/recheado-c-requeijao-vertente-350g.webp","tipo":"unidade","preco":42,"descricao":"Trufado de Requeijao por dentro e uma camada de musssarela por fora\nSua capa é firme de mussarela por fora e com recheio de um requeijão muito cremoso , com uma consistência única e sabor irresistível e agradável\n\npeso em torno de 340 a 380 gramas"}'::jsonb,
       '{}'::jsonb,
       65, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'metade-recheado-damasco-e-avela', 'Metade recheado/ Damasco e Avelã', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/metade-recheado-damasco-e-avela.webp',
       '{"id":"metade-recheado-damasco-e-avela","nome":"Metade recheado/ Damasco e Avelã","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/metade-recheado-damasco-e-avela.webp","tipo":"unidade","preco":38,"descricao":"Queijo Muçarela recheado com requeijão, damasco e avelã. Capa firme de muçarela e recheio cremoso com pedaços de damasco e avelã. Combinação perfeita de ingredientes deliciosos, ideal para comer de pedaço ou como fondue. Receita prática para fondue na embalagem, que pode ser aquecida no micro-ondas. Recheio fica ainda mais cremoso e saboroso. Acompanhe com torradas ou outros aperitivos.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       66, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'metade-recheado-c-carne-seca', 'Metade recheado c/ Carne Seca', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/metade-recheado-c-carne-seca.webp',
       '{"id":"metade-recheado-c-carne-seca","nome":"Metade recheado c/ Carne Seca","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/metade-recheado-c-carne-seca.webp","tipo":"unidade","preco":38,"descricao":"O queijo Trufado com Requeijão e Carne Seca Bom da Fazenda: é o queijo Mussarela com recheio de requeijão cremoso com pedacinhos de Carne Seca. Sua capa é firme de mussarela por fora e com recheio de um requeijão muito cremoso com carne seca, com uma consistência única e sabor irresistível e agradável. A combinação perfeita de sabores do queijo mussarela e a carne seca deixa este queijo recheado muito delicioso, bem cremoso lembrando um fondue em temperatura ambiente. A mistura do sabor Requeija","esgotado":true}'::jsonb,
       '{}'::jsonb,
       67, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-gorgonzola-bisnaga-90g', 'Creme de Gorgonzola bisnaga 90g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/creme-de-gorgonzola-bisnaga-90g.webp',
       '{"id":"creme-de-gorgonzola-bisnaga-90g","nome":"Creme de Gorgonzola bisnaga 90g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/creme-de-gorgonzola-bisnaga-90g.webp","tipo":"unidade","preco":24,"categoriasExtras":["Promoção","Zero lactose"],"descricao":"O sabor marcante e inconfundível do gorgonzola agora em uma versão cremosa e prática para espalhar. Produzido apenas com queijo gorgonzola de qualidade, sem amido ou espessantes, esse creme mantém toda a intensidade e o perfil aromático característico dos queijos azuis.\n\nEnvasado em bisnaga de alumínio para garantir frescor e praticidade, é perfeito para acompanhar pães, torradas, hambúrgueres, massas e até carnes grelhadas.","precoAntigo":28}'::jsonb,
       '{}'::jsonb,
       68, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-brie-bisnaga-90g', 'Creme de Brie bisnaga 90g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/creme-de-brie-bisnaga-90g.webp',
       '{"id":"creme-de-brie-bisnaga-90g","nome":"Creme de Brie bisnaga 90g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/creme-de-brie-bisnaga-90g.webp","tipo":"unidade","preco":24,"categoriasExtras":["Promoção","Zero lactose"],"descricao":"O sabor marcante e inconfundível do gorgonzola agora em uma versão cremosa e prática para espalhar. Produzido apenas com queijo gorgonzola de qualidade, sem amido ou espessantes, esse creme mantém toda a intensidade e o perfil aromático característico dos queijos azuis.\n\nEnvasado em bisnaga de alumínio para garantir frescor e praticidade, é perfeito para acompanhar pães, torradas, hambúrgueres, massas e até carnes grelhadas.","precoAntigo":28}'::jsonb,
       '{}'::jsonb,
       69, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'guanciale-fracionado-270g', 'Guanciale fracionado 270g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/guanciale-fracionado-270g.webp',
       '{"id":"guanciale-fracionado-270g","nome":"Guanciale fracionado 270g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/guanciale-fracionado-270g.webp","tipo":"unidade","preco":36,"descricao":"Guanciale é uma iguaria italiana, preparado com as bochechas do porco, de onde deriva seu nome (Guancia di Maiale). Jamais cozida, jamais defumada, aqui fazemos como o processo italiano demanda, apenas curada e maturada em nossas câmaras com processo semelhante ao Prosciutto ou Copa.\nDiferentemente do bacon que possui a sua gordura em camadas, esta peça possui gordura entremeada, semelhante a uma carne de Wagyu. Sua gordura além de saborosa, derrete na boca quando fatiada fininha."}'::jsonb,
       '{"variantes":[{"id":"guanciale-fracionado-270g-v1","nome":"250 g","preco":36},{"id":"guanciale-fracionado-270g-v2","nome":"280 g","preco":40},{"id":"guanciale-fracionado-270g-v3","nome":"300 g","preco":43},{"id":"guanciale-fracionado-270g-v4","nome":"340 g","preco":52}]}'::jsonb,
       70, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-italiano-redinha', 'Salame Italiano redinha', 'Charcutaria e defumados', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/salame-italiano-redinha.webp',
       '{"id":"salame-italiano-redinha","nome":"Salame Italiano redinha","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-italiano-redinha.webp","tipo":"unidade","preco":35,"descricao":"O legítimo Italiano na sua mesa\nProduzido com carne suína selecionada (lombo pernil e toucinho) maturado naturalmente e com o sabor marcante inconfundível e irresistível\nSó fatiar e degustar dessa maravilha"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/salame-italiano-redinha.webp"},{"url":"/produtos/ola/salame-italiano-redinha-2.webp"}]}'::jsonb,
       71, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-de-frango-def-provolone', 'Salame de frango def. provolone', 'Charcutaria e defumados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/salame-de-frango-def-provolone.webp',
       '{"id":"salame-de-frango-def-provolone","nome":"Salame de frango def. provolone","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-de-frango-def-provolone.webp","tipo":"unidade","preco":30,"descricao":"salame defumado de frango com provolone."}'::jsonb,
       '{}'::jsonb,
       72, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-nobre-defumado-c-biquinho', 'Salame Nobre Defumado c/ Biquinho', 'Charcutaria e defumados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/salame-nobre-defumado-c-biquinho.webp',
       '{"id":"salame-nobre-defumado-c-biquinho","nome":"Salame Nobre Defumado c/ Biquinho","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-nobre-defumado-c-biquinho.webp","tipo":"unidade","preco":30,"descricao":"Salame produzido com carnes nobres, suínas e bovinas combinado com pimenta biquinho na massa trazendo um sabor a mais sem ardência\nDefumado naturalmente a lenha de eucalipto reflorestado, com sabor e textura acentuados, ideal para mesas de frios, tira gostos e o seu Happy Hour."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/salame-nobre-defumado-c-biquinho.webp"},{"url":"/produtos/ola/salame-nobre-defumado-c-biquinho-2.webp"}]}'::jsonb,
       73, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-italiano-fatiado-100g', 'Salame Italiano fatiado 100g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 15::numeric, '/produtos/ola/salame-italiano-fatiado-100g.webp',
       '{"id":"salame-italiano-fatiado-100g","nome":"Salame Italiano fatiado 100g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-italiano-fatiado-100g.webp","tipo":"unidade","preco":15,"descricao":"O legítimo Italiano na sua mesa\nProduzido com carne suína selecionada (lombo pernil e toucinho) maturado naturalmente e com o sabor marcante inconfundível e irresistível\nSó degustar dessa maravilha"}'::jsonb,
       '{}'::jsonb,
       74, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-de-cordeiro-apimentada-300g', 'Linguiça de Cordeiro apimentada 300g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/linguica-de-cordeiro-apimentada-300g.webp',
       '{"id":"linguica-de-cordeiro-apimentada-300g","nome":"Linguiça de Cordeiro apimentada 300g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-de-cordeiro-apimentada-300g.webp","tipo":"unidade","preco":30,"descricao":"Produzida a partir de cortes premium de cordeiro selecionados, esta linguiça é cuidadosamente temperada com um blend exclusivo de especiarias e ervas aromáticas, realçando a natural riqueza da carne com um toque apimentado equilibrado. A composição e a proporção ideal de gordura garantem suculência e textura macia, características essenciais para um preparo perfeito na grelha ou churrasqueira."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/linguica-de-cordeiro-apimentada-300g.webp"},{"url":"/produtos/ola/linguica-de-cordeiro-apimentada-300g-2.webp"}]}'::jsonb,
       75, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-de-costela-apimentada-300g', 'Linguiça de Costela apimentada 300g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/linguica-de-costela-apimentada-300g.webp',
       '{"id":"linguica-de-costela-apimentada-300g","nome":"Linguiça de Costela apimentada 300g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-de-costela-apimentada-300g.webp","tipo":"unidade","preco":25,"descricao":"Linguiça com Costela Apimentada – Sabor Marcante com Toque de Pimenta\nNossa Linguiça de Costela Apimentada une o sabor suculento da costela, com sua gordura entremeada que garante maciez, a um tempero apimentado na medida certa. O resultado é uma linguiça saborosa, com aquele toque picante que realça ainda mais o sabor natural da carne.\nIdeal para preparar na brasa ou na chapa,"}'::jsonb,
       '{}'::jsonb,
       76, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'torresmao-premium-1kg', 'Torresmão Premium 1kg', 'Charcutaria e defumados', 'unidade'::tipo_preco, 92::numeric, '/produtos/ola/torresmao-premium-1kg.webp',
       '{"id":"torresmao-premium-1kg","nome":"Torresmão Premium 1kg","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/torresmao-premium-1kg.webp","tipo":"unidade","preco":92,"descricao":"Corte suino suculento temperado\ncom especiarias, preparado em\nlongo processo de defumação,\nnecessita de finalização"}'::jsonb,
       '{}'::jsonb,
       77, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-fatiado-450g', 'Kit fatiado 450g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 56::numeric, '/produtos/ola/kit-fatiado-450g.webp',
       '{"id":"kit-fatiado-450g","nome":"Kit fatiado 450g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/kit-fatiado-450g.webp","tipo":"unidade","preco":56,"descricao":"Composto por\n150grs de copa lombo defumada,\n150grs de peito de frango e 150grs de lombo suíno, pronto para o consumo."}'::jsonb,
       '{}'::jsonb,
       78, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'torresmo-de-rolo-defumado-500g', 'Torresmo de rolo defumado 500g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/torresmo-de-rolo-defumado-500g.webp',
       '{"id":"torresmo-de-rolo-defumado-500g","nome":"Torresmo de rolo defumado 500g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/torresmo-de-rolo-defumado-500g.webp","tipo":"unidade","preco":48,"descricao":"Corte suino suculento temperado\ncom especiarias, preparado em\nlongo processo de defumação,\nnecessita de finalização"}'::jsonb,
       '{}'::jsonb,
       79, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-frango-dfumo-da-serra-500g', 'Linguiça frango Dfumo da Serra 500g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/linguica-frango-dfumo-da-serra-500g.webp',
       '{"id":"linguica-frango-dfumo-da-serra-500g","nome":"Linguiça frango Dfumo da Serra 500g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-frango-dfumo-da-serra-500g.webp","tipo":"unidade","preco":35,"descricao":"linguiça de filé de peito de frango com tomate seco artesanal e queijo canastra ."}'::jsonb,
       '{}'::jsonb,
       80, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'costela-suina-defumada-500g', 'Costela suína defumada 500g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/costela-suina-defumada-500g.webp',
       '{"id":"costela-suina-defumada-500g","nome":"Costela suína defumada 500g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/costela-suina-defumada-500g.webp","tipo":"unidade","preco":48,"descricao":"Corte suíno selecionado costela com alta densidade de carne conferindo suculência e sabor, preparado em Longo processo de defumação. Necessita de finalização."}'::jsonb,
       '{}'::jsonb,
       81, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bacon-panceta-defumada-250g', 'BACON PANCETA DEFUMADA 250g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/bacon-panceta-defumada-250g.webp',
       '{"id":"bacon-panceta-defumada-250g","nome":"BACON PANCETA DEFUMADA 250g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/bacon-panceta-defumada-250g.webp","tipo":"unidade","preco":34,"descricao":"Corte suíno selecionado, macio e equilibrado, preparado em longo processo de defumação. Pode ser consumido in natura ou usado em receitas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bacon-panceta-defumada-250g.webp"},{"url":"/produtos/ola/bacon-panceta-defumada-250g-2.webp"}]}'::jsonb,
       82, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-pernil-tradicional', 'LINGUICA PERNIL TRADICIONAL', 'Charcutaria e defumados', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/linguica-pernil-tradicional.webp',
       '{"id":"linguica-pernil-tradicional","nome":"LINGUICA PERNIL TRADICIONAL","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-pernil-tradicional.webp","tipo":"unidade","preco":32,"descricao":"linguiça de"}'::jsonb,
       '{}'::jsonb,
       83, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-mexerica-do-rancho-280g', 'Geleia Mexerica Do Rancho 280g', 'Geleias', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-mexerica-do-rancho-280g.webp',
       '{"id":"geleia-mexerica-do-rancho-280g","nome":"Geleia Mexerica Do Rancho 280g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-mexerica-do-rancho-280g.webp","tipo":"unidade","preco":39,"descricao":"Redescubra o sabor nostálgico e aconchegante da nossa Geleia de Mexerica, feita com carinho e atenção aos detalhes. Produzida com as cascas da mexerica filetadas manualmente, essa geleia captura o sabor intenso e autêntico da fruta, trazendo à tona aquela lembrança gostosa do doce feito em casa pela avó.\nCada pote é uma explosão de sabor cítrico, com a doçura equilibrada que só a mexerica proporciona. A presença das cascas, cuidadosamente preparadas, confere uma textura única e um aroma irresist"}'::jsonb,
       '{}'::jsonb,
       84, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-abacaxi-com-pimenta-280g', 'Geleia abacaxi com pimenta 280g', 'Geleias', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-abacaxi-com-pimenta-280g.webp',
       '{"id":"geleia-abacaxi-com-pimenta-280g","nome":"Geleia abacaxi com pimenta 280g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-abacaxi-com-pimenta-280g.webp","tipo":"unidade","preco":39,"descricao":"Geleia de Abacaxi com Pimenta\nEleita como a MELHOR GELEIA DO BRASIL, na categoria geleia mista do Concurso Nacional de Geleias Artesanais realizado pela CNA (Confederação da Agricultura e Pecuária do Brasil)\nExperimente a nossa Geleia de Abacaxi com Pimenta, Combinando o doce irresistível do abacaxi com o toque picante da pimenta dedo de moça.\nProduzida de forma artesanal, essa geleia contém pedaços da fruta\nAlém disso, harmoniza queijos como brie, provolone e queijo de cabra churrasco"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/geleia-abacaxi-com-pimenta-280g.webp"},{"url":"/produtos/ola/geleia-abacaxi-com-pimenta-280g-2.webp"}]}'::jsonb,
       85, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-defumada-280g', 'Geleia pimenta defumada 280g', 'Geleias', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-pimenta-defumada-280g.webp',
       '{"id":"geleia-pimenta-defumada-280g","nome":"Geleia pimenta defumada 280g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-defumada-280g.webp","tipo":"unidade","preco":39,"descricao":"Feita com pimenta dedo de moça, pimenta biquinho e pimenta calabresa, ela tem ainda um toque de temperos e especiarias que a torna extremamente saborosa. O teor de picância dela é alto, por isso é ideal para os amantes de pimenta que amam uma experiência saborosa!\n\nEla pode ser servida como acompanhamento para queijos e embutidos, utilizada em marinadas, ou até como um molho para carnes grelhadas. Também é uma excelente opção para dar um toque especial a sanduíches e burgers."}'::jsonb,
       '{}'::jsonb,
       86, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 8/13 · etapa-5-catalogo-4-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 4 de 8
--
-- Carrega os produtos 88 a 116 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 116 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 88 a 116: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mini-geleia-deli-chat-40g', 'Mini geleia. Deli Chat 40g', 'Geleias', 'unidade'::tipo_preco, 14::numeric, '/produtos/ola/mini-geleia-deli-chat-40g.webp',
       '{"id":"mini-geleia-deli-chat-40g","nome":"Mini geleia. Deli Chat 40g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/mini-geleia-deli-chat-40g.webp","tipo":"unidade","preco":14,"descricao":"Independente de suas escolhas ou preferências, é consenso que uma alimentação naturalmente colorida é sinônimo de boa saúde. Essa é a nossa proposta: entregar alimentos que, com suas cores, contribuam para uma vida mais saudável e, por que não, mais divertida?bh"}'::jsonb,
       '{"variantes":[{"id":"mini-geleia-deli-chat-40g-v1","nome":"Amora sem açúcar","preco":14},{"id":"mini-geleia-deli-chat-40g-v2","nome":"Damasco com Laranja sem açúcar","preco":14},{"id":"mini-geleia-deli-chat-40g-v3","nome":"Morango maçã e canela s/ açúcar","preco":14},{"id":"mini-geleia-deli-chat-40g-v4","nome":"Amora","preco":14},{"id":"mini-geleia-deli-chat-40g-v5","nome":"Figo Turco","preco":14},{"id":"mini-geleia-deli-chat-40g-v6","nome":"Morango","preco":14},{"id":"mini-geleia-deli-chat-40g-v7","nome":"Damasco","preco":14}]}'::jsonb,
       87, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-abacaxi-vermont', 'Geleia pimenta abacaxi Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-pimenta-abacaxi-vermont.webp',
       '{"id":"geleia-pimenta-abacaxi-vermont","nome":"Geleia pimenta abacaxi Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-abacaxi-vermont.webp","tipo":"unidade","preco":35,"descricao":"Geleia de Pimenta 230g A Geleia de Pimenta da Pomerode Alimentos é ideal para harmonizar com queijos de mofo branco, geralmente suaves, amanteigados e moderadamente salgados. Delicioso sabor e com picância moderada da pimenta brasileira dedo-de-moça, possui toque cítrico."}'::jsonb,
       '{}'::jsonb,
       88, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-frutas-vermelhas-vermont', 'Geleia Frutas Vermelhas Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-frutas-vermelhas-vermont.webp',
       '{"id":"geleia-frutas-vermelhas-vermont","nome":"Geleia Frutas Vermelhas Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-frutas-vermelhas-vermont.webp","tipo":"unidade","preco":35,"descricao":"Uma geleia que alia os deliciosos sabores dessas frutas super especiais: morango, mirtilo, amora e framboesa. Combinação ótima com queijos de mofo branco.\n230 gramas"}'::jsonb,
       '{}'::jsonb,
       89, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-cebola-vermont', 'Geleia de Cebola Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-de-cebola-vermont.webp',
       '{"id":"geleia-de-cebola-vermont","nome":"Geleia de Cebola Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-de-cebola-vermont.webp","tipo":"unidade","preco":35,"descricao":"Oferece combinações perfeitas com queijos de mais sabor e em especial os semiduros.\nÉ uma geleia preferida acompanhada com o Vale do Testo. Tem o sabor bem agridoce, aliando acidez com dourado"}'::jsonb,
       '{}'::jsonb,
       90, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-amora-vermont', 'Geleia de Amora Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-de-amora-vermont.webp',
       '{"id":"geleia-de-amora-vermont","nome":"Geleia de Amora Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-de-amora-vermont.webp","tipo":"unidade","preco":35,"descricao":"Produzida com amoras do Rio Grande do Sul, tem o perfeito equilíbrio do doce com o ácido da amora. Presença de frutas inteiras em sua textura. Harmoniza com queijos de mofo branco\n230 gramas"}'::jsonb,
       '{}'::jsonb,
       91, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-cereja-uai', 'Geleia Pimenta c/ Cereja UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-cereja-uai.webp',
       '{"id":"geleia-pimenta-c-cereja-uai","nome":"Geleia Pimenta c/ Cereja UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-cereja-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Cereja é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       92, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-maracuja-uai', 'Geleia Pimenta c/ Maracujá UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-maracuja-uai.webp',
       '{"id":"geleia-pimenta-c-maracuja-uai","nome":"Geleia Pimenta c/ Maracujá UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-maracuja-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Maracujá é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       93, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-damasco-uai', 'Geleia Pimenta c/ Damasco UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-damasco-uai.webp',
       '{"id":"geleia-pimenta-c-damasco-uai","nome":"Geleia Pimenta c/ Damasco UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-damasco-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Damasco é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       94, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-amora-uai', 'Geleia Pimenta c/ Amora UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-amora-uai.webp',
       '{"id":"geleia-pimenta-c-amora-uai","nome":"Geleia Pimenta c/ Amora UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-amora-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Amora é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       95, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-morango-uai', 'Geleia Pimenta c/ Morango UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-morango-uai.webp',
       '{"id":"geleia-pimenta-c-morango-uai","nome":"Geleia Pimenta c/ Morango UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-morango-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Morango é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       96, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-abacaxi-uai', 'Geleia Pimenta c/ Abacaxi UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-abacaxi-uai.webp',
       '{"id":"geleia-pimenta-c-abacaxi-uai","nome":"Geleia Pimenta c/ Abacaxi UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-abacaxi-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Abacaxi é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       97, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-extra-forte-uai', 'Geleia Pimenta Extra Forte UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-extra-forte-uai.webp',
       '{"id":"geleia-pimenta-extra-forte-uai","nome":"Geleia Pimenta Extra Forte UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-extra-forte-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta Extra Forte é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       98, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'molho-agr-pimenta-e-alho-carameliza', 'Molho Agr. Pimenta e Alho Carameliza', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/molho-agr-pimenta-e-alho-carameliza.webp',
       '{"id":"molho-agr-pimenta-e-alho-carameliza","nome":"Molho Agr. Pimenta e Alho Carameliza","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/molho-agr-pimenta-e-alho-carameliza.webp","tipo":"unidade","preco":25,"descricao":"Com Toque Picante e Agridoce com alho caramelizado é uma verdadeira explosão de sabores! Com sua mistura de picante e agridoce e com o sabor caramelizado do alho, ele é perfeito para acompanhar torradas, carnes, queijos, canapés e patês.\nCom um sabor agridoce único,além disso, a embalagem é prática e fácil de usar. Ela permite a extração do molho de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       99, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'molho-agridoce-pimenta-defumada', 'Molho Agridoce Pimenta Defumada', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/molho-agridoce-pimenta-defumada.webp',
       '{"id":"molho-agridoce-pimenta-defumada","nome":"Molho Agridoce Pimenta Defumada","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/molho-agridoce-pimenta-defumada.webp","tipo":"unidade","preco":25,"descricao":"Com Toque Picante e Agridoce Defumado de Pimenta é uma verdadeira explosão de sabores! Com sua mistura de picante e agridoce, ele é perfeito para acompanhar torradas, carnes, queijos, canapés e patês.\nCom um sabor defumado único,além disso, a embalagem é prática e fácil de usar. Ela permite a extração do molho de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       100, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-frutas-ver', 'Geleia Pimenta c/ Frutas Ver', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-frutas-ver.webp',
       '{"id":"geleia-pimenta-c-frutas-ver","nome":"Geleia Pimenta c/ Frutas Ver","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-frutas-ver.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Frutas Veré uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       101, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-frescal-potinho', 'Queijo Minas Frescal Potinho', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/queijo-minas-frescal-potinho.webp',
       '{"id":"queijo-minas-frescal-potinho","nome":"Queijo Minas Frescal Potinho","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-frescal-potinho.webp","tipo":"unidade","preco":30,"descricao":"Ingredientes: leite pasteurizado integral, cloreto de sódio, cloreto de cálcio, coagulante e regulador de acidez ácido láctico.\nLevinho ,fresco e cheio de sabor, não é a toa que ele é um dos mais vendidos da loja .Perfeito pra comer puro,no pão quentinho ou naquela receita do dia a dia.\nALÉRGICOS: CONTÉM LEITE. CONTÉM LACTOSE. NÃO CONTÉM GLÚTEN."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-minas-frescal-potinho.webp"},{"url":"/produtos/ola/queijo-minas-frescal-potinho-2.webp"}]}'::jsonb,
       102, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-manteiga-com-raspa', 'Requeijão Manteiga com Raspa', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/requeijao-manteiga-com-raspa.webp',
       '{"id":"requeijao-manteiga-com-raspa","nome":"Requeijão Manteiga com Raspa","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-manteiga-com-raspa.webp","tipo":"unidade","preco":40,"descricao":"O Requeijão manteiga com raspa traz todo o sabor e a tradição da culinária típica para a sua mesa. Com consistência firme e produzido com a raspa do tacho , é a escolha ideal para cafezinho."}'::jsonb,
       '{}'::jsonb,
       103, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tradicional-lininho', 'Queijo tradicional Lininho', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/queijo-tradicional-lininho.webp',
       '{"id":"queijo-tradicional-lininho","nome":"Queijo tradicional Lininho","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-tradicional-lininho.webp","tipo":"unidade","preco":55,"descricao":"A Queijaria Lininho produz apenas leite A2.\no leite A2 é oriundo de animais que produzem apenas B~caseína A2 (principal proteína do leite )o que depende totalmente da genética do animal;e resulta num leite de melhor digestibilidade.\nvale ressaltar que não é um leite ausente de lactose.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-tradicional-lininho.webp"},{"url":"/produtos/ola/queijo-tradicional-lininho-2.webp"}]}'::jsonb,
       104, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-padrao-puro-leite', 'Minas Padrão Puro Leite', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/minas-padrao-puro-leite.webp',
       '{"id":"minas-padrao-puro-leite","nome":"Minas Padrão Puro Leite","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-padrao-puro-leite.webp","tipo":"unidade","preco":58,"descricao":"Um dos queijos mais tradicionais do Brasil, nascido em Minas Gerais e preservado com o sabor de suas origens. 🧀 Com textura macia, porém mais seca e firme, ele é perfeito para acompanhar um cafezinho fresquinho e transformar seu dia em um momento especial.\nUm clássico que combina simplicidade e sabor inigualável!\n\nPeso: 500 a 550 g."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-padrao-puro-leite.webp"},{"url":"/produtos/ola/minas-padrao-puro-leite-2.webp"},{"url":"/produtos/ola/minas-padrao-puro-leite-3.webp"}]}'::jsonb,
       105, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-padrao-ze-luiz', 'Queijo Minas Padrão Zé Luiz', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/queijo-minas-padrao-ze-luiz.webp',
       '{"id":"queijo-minas-padrao-ze-luiz","nome":"Queijo Minas Padrão Zé Luiz","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-padrao-ze-luiz.webp","tipo":"unidade","preco":58,"descricao":"O Queijo Minas padrão Zé Luiz, da Fazenda Generosa em Andrelândia/MG, possui maturação média de aproximadamente 15 dias e é elaborado com leite cru. Com sabor suave e derretimento delicioso, é ideal para harmonizar com sobremesas, lanches e vinho. Esta versão aprimorada do típico queijo minas padrão é produzida por um laticínio premiado em concursos de queijos, oferecendo qualidade excepcional."}'::jsonb,
       '{}'::jsonb,
       106, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-colonial-peso-aprox600g', 'Queijo Colonial Peso aprox.600g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 68::numeric, '/produtos/ola/queijo-colonial-peso-aprox600g.webp',
       '{"id":"queijo-colonial-peso-aprox600g","nome":"Queijo Colonial Peso aprox.600g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-colonial-peso-aprox600g.webp","tipo":"unidade","preco":68,"descricao":"O queijo colonial e mais cremoso com maior tempo de maturação, . É Versátil e de sabor marcante, excelente para acompanhamentos e tira-gostos. Passa por um processo de cura, responsável por sua característica mais marcante: um interior macio, de sabor suave, bem aromatizado."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-colonial-peso-aprox600g.webp"},{"url":"/produtos/ola/queijo-colonial-peso-aprox600g-2.webp"}]}'::jsonb,
       107, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cabacinha-tradicional-400g', 'Cabacinha tradicional 400g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/cabacinha-tradicional-400g.webp',
       '{"id":"cabacinha-tradicional-400g","nome":"Cabacinha tradicional 400g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cabacinha-tradicional-400g.webp","tipo":"unidade","preco":38,"descricao":"O Queijo Cabacinha é um queijo artesanal mineiro, feito de leite cru e com massa filada, que lembra o sabor da mussarela.\nÉ tradicionalmente produzido no Vale do Jequitinhonha, em Minas Gerais, e é reconhecido como patrimônio cultural e imaterial da região.\nO nome \"cabacinha\" vem do formato que o queijo adquire durante o processo de secagem, quando é amarrado e pendurado, lembrando uma cabaça.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cabacinha-tradicional-400g.webp"},{"url":"/produtos/ola/cabacinha-tradicional-400g-2.webp"}]}'::jsonb,
       108, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-manteiga', 'Queijo Manteiga', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/queijo-manteiga.webp',
       '{"id":"queijo-manteiga","nome":"Queijo Manteiga","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-manteiga.webp","tipo":"unidade","preco":38,"descricao":"O Requeijão Sabor Sertanejo traz todo o sabor e a tradição da culinária típica para a sua mesa. Com consistência firme e textura cremosa, é a escolha ideal tanto para fatiar quanto para utilizar em recheios e receitas que vão ao forno, garantindo um derretimento incrível e incomparável."}'::jsonb,
       '{}'::jsonb,
       109, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cabacinha-com-goiabada-aprox-400g', 'Cabacinha com goiabada aprox 400g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/cabacinha-com-goiabada-aprox-400g.webp',
       '{"id":"cabacinha-com-goiabada-aprox-400g","nome":"Cabacinha com goiabada aprox 400g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cabacinha-com-goiabada-aprox-400g.webp","tipo":"unidade","preco":42,"descricao":"O Queijo Cabacinha é um queijo artesanal mineiro, feito de leite cru e com massa filada, que lembra o sabor da mussarela.\nÉ tradicionalmente produzido no Vale do Jequitinhonha, em Minas Gerais, e é reconhecido como patrimônio cultural e imaterial da região.\nO nome \"cabacinha\" vem do formato que o queijo adquire durante o processo de secagem, quando é amarrado e pendurado, lembrando uma cabaça.\nA combinação com goiabada é um clássico da culinária brasileira, conhecido como \"Romeu e Julieta\","}'::jsonb,
       '{}'::jsonb,
       110, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cabacinha-temperada-400g', 'Cabacinha temperada 400g)', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/cabacinha-temperada-400g.webp',
       '{"id":"cabacinha-temperada-400g","nome":"Cabacinha temperada 400g)","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cabacinha-temperada-400g.webp","tipo":"unidade","preco":42,"descricao":"O Queijo Cabacinha é um queijo artesanal mineiro, feito de leite cru e com massa filada, que lembra o sabor da mussarela.\nÉ tradicionalmente produzido no Vale do Jequitinhonha, em Minas Gerais, e é reconhecido como patrimônio cultural e imaterial da região.\nO nome \"cabacinha\" vem do formato que o queijo adquire durante o processo de secagem, quando é amarrado e pendurado, lembrando uma cabaça.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       111, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-padrao', 'Queijo Minas Padrão', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/queijo-minas-padrao.webp',
       '{"id":"queijo-minas-padrao","nome":"Queijo Minas Padrão","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-padrao.webp","tipo":"unidade","preco":48,"descricao":"Eleito o 2º Melhor do Brasil na Expolac 2013, o Queijo Minas Padrão Paladar de Minas, passando pelo processo de maturação, resultando em uma textura firme e sabor mais pronunciado. É um ingrediente coringa nas receitas de salgados e em recheios de massas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-minas-padrao.webp"},{"url":"/produtos/ola/queijo-minas-padrao-2.webp"}]}'::jsonb,
       112, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'ricota-fresca-peso-aprox500g', 'Ricota fresca peso aprox.500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/ricota-fresca-peso-aprox500g.webp',
       '{"id":"ricota-fresca-peso-aprox500g","nome":"Ricota fresca peso aprox.500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/ricota-fresca-peso-aprox500g.webp","tipo":"unidade","preco":25,"descricao":"Nossa ricota é o produto que mais surpreende o paladar das pessoas, pois é um queijo super leve, saboroso e macio. Muitas pessoas acabam servindo até mesmo como aperitivo.\nPerfeito para acompanhar seu cafezinho, servir com um docinho e também no preparo de sanduiches.\nÉ aliado da dieta e recomendado por nutricionistass.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/ricota-fresca-peso-aprox500g.webp"},{"url":"/produtos/ola/ricota-fresca-peso-aprox500g-2.webp"}]}'::jsonb,
       113, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'ricota-fresca-defumada-500g', 'Ricota fresca defumada 500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/ricota-fresca-defumada-500g.webp',
       '{"id":"ricota-fresca-defumada-500g","nome":"Ricota fresca defumada 500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/ricota-fresca-defumada-500g.webp","tipo":"unidade","preco":25,"descricao":"Nossa ricota é o produto que mais surpreende o paladar das pessoas, pois é um queijo super leve, saboroso e macio. Muitas pessoas acabam servindo até mesmo como aperitivo.\nPerfeito para acompanhar seu cafezinho, servir com um docinho e também no preparo de sanduiches.\nÉ aliado da dieta e recomendado por nutricionistass."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/ricota-fresca-defumada-500g.webp"},{"url":"/produtos/ola/ricota-fresca-defumada-500g-2.webp"}]}'::jsonb,
       114, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'ricota-fresca-temperada-500g', 'Ricota fresca temperada 500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/ricota-fresca-temperada-500g.webp',
       '{"id":"ricota-fresca-temperada-500g","nome":"Ricota fresca temperada 500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/ricota-fresca-temperada-500g.webp","tipo":"unidade","preco":25,"descricao":"Nossa ricota é o produto que mais surpreende o paladar das pessoas, pois é um queijo super leve, saboroso e macio. Muitas pessoas acabam servindo até mesmo como aperitivo.\nPerfeito para acompanhar seu cafezinho, servir com um docinho e também no preparo de sanduiches.\nÉ aliado da dieta e recomendado por nutricionistass."}'::jsonb,
       '{}'::jsonb,
       115, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 9/13 · etapa-5-catalogo-5-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 5 de 8
--
-- Carrega os produtos 117 a 145 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 145 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 117 a 145: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-frescal-potinho-prox-450g', 'Minas Frescal potinho prox 450g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/minas-frescal-potinho-prox-450g.webp',
       '{"id":"minas-frescal-potinho-prox-450g","nome":"Minas Frescal potinho prox 450g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-frescal-potinho-prox-450g.webp","tipo":"unidade","preco":25,"descricao":"Queijo fresco de leite de soro\nQueijo com baixas calorias, sal e muito sabor. Perfeito para dietas, o Minas Frescal Light é indicado para seu café da manhã. Peso aproximado da peça:"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-frescal-potinho-prox-450g.webp"},{"url":"/produtos/ola/minas-frescal-potinho-prox-450g-2.webp"}]}'::jsonb,
       116, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-frescal-puropeso-aprox500g', 'Minas Frescal Puro/Peso aprox.500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/minas-frescal-puropeso-aprox500g.webp',
       '{"id":"minas-frescal-puropeso-aprox500g","nome":"Minas Frescal Puro/Peso aprox.500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-frescal-puropeso-aprox500g.webp","tipo":"unidade","preco":25,"descricao":"O minas frescal é indicado para quem procura um queijo com menos gordura e com quantidade de sal pequena porem com sal pra dar um sabor a mais\nmuito indicado para quem esta fazendo dieta e restrição de gordura\nConhecido tambem pela sobremesa \"Romeu e Julieta\"\ncomposto por Queijo e Goiabada","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-frescal-puropeso-aprox500g.webp"},{"url":"/produtos/ola/minas-frescal-puropeso-aprox500g-2.webp"}]}'::jsonb,
       117, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-frescal-temppeso-aprox500g', 'Minas Frescal Temp/Peso aprox.500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/minas-frescal-temppeso-aprox500g.webp',
       '{"id":"minas-frescal-temppeso-aprox500g","nome":"Minas Frescal Temp/Peso aprox.500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-frescal-temppeso-aprox500g.webp","tipo":"unidade","preco":25,"descricao":"tempero somente por fora sendo eles Chimichurri, Orégano e Pimenta Calabresa\nO minas frescal é indicado para quem procura um queijo com menos gordura e com quantidade de sal pequena porem com sal pra dar um sabor a mais\nmuito indicado para quem esta fazendo dieta e restrição"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-frescal-temppeso-aprox500g.webp"},{"url":"/produtos/ola/minas-frescal-temppeso-aprox500g-2.webp"}]}'::jsonb,
       118, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-barra-puro-leite', 'Requeijão Barra Puro Leite', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/requeijao-barra-puro-leite.webp',
       '{"id":"requeijao-barra-puro-leite","nome":"Requeijão Barra Puro Leite","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-barra-puro-leite.webp","tipo":"unidade","preco":40,"descricao":"Requeijão em barra muito saboroso e textura macia ao paladar\npode ser acompanhado com uma goiabada ou ele sozinho\n\nPeso em torno de 400 a 450 gramas"}'::jsonb,
       '{}'::jsonb,
       119, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-barra-c-raspa-do-tacho', 'Requeijão Barra c/ Raspa do Tacho', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/requeijao-barra-c-raspa-do-tacho.webp',
       '{"id":"requeijao-barra-c-raspa-do-tacho","nome":"Requeijão Barra c/ Raspa do Tacho","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-barra-c-raspa-do-tacho.webp","tipo":"unidade","preco":42,"descricao":"Requeijão em barra muito saboroso e textura macia ao paladar\nem sua massa contendo a raspa do tacho\ntrazendo um saborzinho a mais e a lembrança da fazenda\n\nPeso em torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       120, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-ricota-bom-da-fazenda', 'Creme de Ricota Bom da Fazenda', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 10::numeric, '/produtos/ola/creme-de-ricota-bom-da-fazenda.webp',
       '{"id":"creme-de-ricota-bom-da-fazenda","nome":"Creme de Ricota Bom da Fazenda","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/creme-de-ricota-bom-da-fazenda.webp","tipo":"unidade","preco":10,"descricao":"O Creme de Ricota Bom da Fazenda é uma ótima opção para quem gosta de acrescentar cremosidade ao seu lanche de forma mais saudável.\nCom o sabor suave, cremoso e saboroso, o creme de ricota é ideal para passar em pães, bolachas e torradas, no café da manhã ou em lanches"}'::jsonb,
       '{}'::jsonb,
       121, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-cremoso-400g', 'Requeijão Cremoso 400g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/requeijao-cremoso-400g.webp',
       '{"id":"requeijao-cremoso-400g","nome":"Requeijão Cremoso 400g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-cremoso-400g.webp","tipo":"unidade","preco":30,"descricao":"Requeijao muito gostoso sendo assim sem amido nenhum em sua composição\ncom uma cremosidade absurdamente\nnao tem coisa mió\nacompanhado de uma torradinha ainda e um cafezin"}'::jsonb,
       '{}'::jsonb,
       122, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-ricota-sabor-peito-de-peru', 'Creme de Ricota sabor Peito de Peru', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 10::numeric, '/produtos/ola/creme-de-ricota-sabor-peito-de-peru.webp',
       '{"id":"creme-de-ricota-sabor-peito-de-peru","nome":"Creme de Ricota sabor Peito de Peru","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/creme-de-ricota-sabor-peito-de-peru.webp","tipo":"unidade","preco":10,"descricao":"200 gramas\n\nO Creme de Ricota sabor peito de peru Bom da Fazenda é uma ótima opção para quem gosta de acrescentar cremosidade ao seu lanche de forma mais saudável.\nCom o sabor suave de peito de peru cremoso e saboroso, o creme de ricota é ideal para passar em pães, bolachas e torradas, no café da manhã ou em lanches","esgotado":true}'::jsonb,
       '{}'::jsonb,
       123, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-fresco-do-serro', 'Queijo minas fresco do Serro', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/queijo-minas-fresco-do-serro.webp',
       '{"id":"queijo-minas-fresco-do-serro","nome":"Queijo minas fresco do Serro","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-fresco-do-serro.webp","tipo":"unidade","preco":40,"descricao":"Queijo minas fresco Quilombo, o tradicional queijinho mineiro branquinho e fresquinho. Queijo frescal de Minas Gerais. Queijo Minas artesanal produzido na região do Serro-MG. Também conhecido como Queijo Quilombo do Ivacy. Dentre as várias premiações do laticínio Quilombo, as que mais se destacam são as duas Medalhas de Ouro recebidas por dois anos consecutivos (2018 e 2019) no Concurso Queijo do Serro e a Medalha de Bronze no Mondial du Fromage de 2019, realizado na França.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-minas-fresco-do-serro.webp"},{"url":"/produtos/ola/queijo-minas-fresco-do-serro-2.webp"}]}'::jsonb,
       124, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cream-cheese-200g', 'Cream Cheese 200g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 18::numeric, '/produtos/ola/cream-cheese-200g.webp',
       '{"id":"cream-cheese-200g","nome":"Cream Cheese 200g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cream-cheese-200g.webp","tipo":"unidade","preco":18,"descricao":"textura macia e cremosa , sabor delicado com notas lácteas."}'::jsonb,
       '{}'::jsonb,
       125, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canastra-capao-grande-peso-980g', 'Canastra Capão Grande peso 980g', 'Queijo Canastra', 'unidade'::tipo_preco, 138::numeric, '/produtos/ola/canastra-capao-grande-peso-980g.webp',
       '{"id":"canastra-capao-grande-peso-980g","nome":"Canastra Capão Grande peso 980g","categoria":"Queijo Canastra","icone":"nutrition","img":"/produtos/ola/canastra-capao-grande-peso-980g.webp","tipo":"unidade","preco":138,"descricao":"O Queijo Capão Grande é produzido por Carlos Henrique Soares, na Fazenda Capão Grande, na região da Serra da Canastra, em São Roque de Minas-MG.\nOs Queijos da Fazenda Capão Grande são produzidos desde 1944, mantendo sempre a tradição de serem fabricados com Leite Cru de Gado criado livre no pasto, sal na medida, pingo e coalho, ou seja, sem nenhum aditivo ou conservante.\nEsse queijn Canastra apresenta casca lisa amarela, consistência externa firme, e o interior super macio Possui um sabor suav","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canastra-capao-grande-peso-980g.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-980g-2.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-980g-3.webp"}]}'::jsonb,
       126, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lqueijo-feta-130g', 'lQueijo feta. 130g', 'Queijo de cabra', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/lqueijo-feta-130g.webp',
       '{"id":"lqueijo-feta-130g","nome":"lQueijo feta. 130g","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/lqueijo-feta-130g.webp","tipo":"unidade","preco":30,"descricao":"O queijo feta Minas Cabra é uma releitura artesanal de um dos queijos mais tradicionais da Grécia, elaborado com leite de cabra selecionado e produzido em Minas Gerais, na cidade de São Gotardo. Reconhecido por sua coloração branca, textura macia e levemente quebradiça, este queijo oferece um sabor marcante, equilibrando notas salgadas, ácidas e delicadamente picantes. Medalha de Ouro no Prêmio Queijo Brasil 2024.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       127, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-carota-190g', 'Queijo Carota 190g', 'Queijo de cabra', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/queijo-carota-190g.webp',
       '{"id":"queijo-carota-190g","nome":"Queijo Carota 190g","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/queijo-carota-190g.webp","tipo":"unidade","preco":44,"descricao":"O Queijo Carota é um queijo de cabra artesanal inspirado no estilo Gouda, mas com identidade totalmente brasileira. Produzido em Minas Gerais, ele traduz bem aquilo que a Sassá acredita: tradição reinterpretada com personalidade.\n\nSua massa firme e levemente quebradiça revela uma textura granulada, macia e amanteigada ao paladar. A coloração naturalmente alaranjada vem do urucum, um ingrediente que faz referência direta a São Gotardo (MG) — conhecida nacionalmente como a capital da cenoura."}'::jsonb,
       '{}'::jsonb,
       128, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'boursin-cabra-tradicional', 'Boursin Cabra tradicional', 'Queijo de cabra', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/boursin-cabra-tradicional.webp',
       '{"id":"boursin-cabra-tradicional","nome":"Boursin Cabra tradicional","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/boursin-cabra-tradicional.webp","tipo":"unidade","preco":50,"descricao":"O Boursin de cabra tradicional é a escolha perfeita para quem aprecia a pureza e a suavidade do queijo de cabra.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       129, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'boursin-cabra-pimenta', 'Boursin Cabra Pimenta', 'Queijo de cabra', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/boursin-cabra-pimenta.webp',
       '{"id":"boursin-cabra-pimenta","nome":"Boursin Cabra Pimenta","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/boursin-cabra-pimenta.webp","tipo":"unidade","preco":50,"descricao":"O Boursin de cabra tradicional com ervas pimenta é a escolha perfeita para quem aprecia a pureza e a suavidade do queijo de cabra.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       130, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'boursin-cabra-ervas-finas', 'Boursin Cabra ervas finas', 'Queijo de cabra', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/boursin-cabra-ervas-finas.webp',
       '{"id":"boursin-cabra-ervas-finas","nome":"Boursin Cabra ervas finas","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/boursin-cabra-ervas-finas.webp","tipo":"unidade","preco":50,"descricao":"O Boursin de cabra tradicional com ervas finas é a escolha perfeita para quem aprecia a pureza e a suavidade do queijo de cabra.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       131, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lendario-meia-cura-fazgenerosa', 'Lendário | Meia Cura Faz.Generosa', 'Queijo meia cura', 'unidade'::tipo_preco, 68::numeric, '/produtos/ola/lendario-meia-cura-fazgenerosa.webp',
       '{"id":"lendario-meia-cura-fazgenerosa","nome":"Lendário | Meia Cura Faz.Generosa","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/lendario-meia-cura-fazgenerosa.webp","tipo":"unidade","preco":68,"descricao":"Lendário da Generosa é um queijo autoral, produzido na Fazenda Generosa desde os anos 80, de média maturação, ficando descansando por 40 dias, sendo virado diariamente. Um queijo com notas tas frutadas, textura macia, sabor suave, mas presente.\nO Lendário da Generosa ganhou medalha de Ouro nos dois concursos que disputou, Mundial de 2021 e no concurso Brasil CNA em 2022 e medalha de Bronze no Mundial do Queijo 2022. No Pais de Gales em 2022"}'::jsonb,
       '{}'::jsonb,
       132, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-fazenda-do-padre-360g', 'Queijo Fazenda do Padre 360g', 'Queijo meia cura', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/queijo-fazenda-do-padre-360g.webp',
       '{"id":"queijo-fazenda-do-padre-360g","nome":"Queijo Fazenda do Padre 360g","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/queijo-fazenda-do-padre-360g.webp","tipo":"unidade","preco":44,"descricao":"Diretamente de Barbacena, Minas Gerais, o Queijo do Padre é um Minas padrão artesanal, produzido com todo cuidado desde 2001.\n\nCremoso e delicado, tem textura macia e sabor marcante, com notas lácteas e uma acidez frutada que conquista no primeiro pedaço.\n\nUm queijo com alma mineira e reconhecimento nacional\n\nMedalhista no concurso de 2024."}'::jsonb,
       '{}'::jsonb,
       133, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'meia-cura-peso-aprox-790g', 'Meia Cura peso aprox 790g', 'Queijo meia cura', 'unidade'::tipo_preco, 84::numeric, '/produtos/ola/meia-cura-peso-aprox-790g.webp',
       '{"id":"meia-cura-peso-aprox-790g","nome":"Meia Cura peso aprox 790g","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/meia-cura-peso-aprox-790g.webp","tipo":"unidade","preco":84,"descricao":"Autêntico da Serra da Canastra, o Minas Vila Caipira segue uma receita centenária e muito conceituada. São só 3 ingredientes: leite integral, coalho e sal, nada mais! Maturado em câmaras especiais e de cor dourado brilhante, possui massa consistente, com uma casquinha por fora e cremoso por dentro. Uma delícia! Combina perfeitamente com um cafezinho."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/meia-cura-peso-aprox-790g.webp"},{"url":"/produtos/ola/meia-cura-peso-aprox-790g-2.webp"}]}'::jsonb,
       134, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-meia-cura-aprox-400g', 'Minas Meia Cura aprox 400g', 'Queijo meia cura', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/minas-meia-cura-aprox-400g.webp',
       '{"id":"minas-meia-cura-aprox-400g","nome":"Minas Meia Cura aprox 400g","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/minas-meia-cura-aprox-400g.webp","tipo":"unidade","preco":48,"descricao":"o Receita que veio do avô do nosso diretor, o Queijo Fazenda Real é uma homenagem da nossa família para a sua. É um queijo minas meia cura, produzido com leite de vaca a pasto, sem conservantes e sem corantes artificiais, 100% puro e natural."}'::jsonb,
       '{}'::jsonb,
       135, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cremosinho-de-bufala-500g', 'Cremosinho de Búfala 500g', 'Queijo de búfala', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/cremosinho-de-bufala-500g.webp',
       '{"id":"cremosinho-de-bufala-500g","nome":"Cremosinho de Búfala 500g","categoria":"Queijo de búfala","icone":"nutrition","img":"/produtos/ola/cremosinho-de-bufala-500g.webp","tipo":"unidade","preco":55,"descricao":": O delicioso queijem sua versão cremosa de búfala."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cremosinho-de-bufala-500g.webp"},{"url":"/produtos/ola/cremosinho-de-bufala-500g-2.webp"}]}'::jsonb,
       136, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-de-bufala-ynah', 'Doce de Leite de Búfala', 'Queijo de búfala', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-de-leite-de-bufala-ynah.webp',
       '{"id":"doce-de-leite-de-bufala-ynah","nome":"Doce de Leite de Búfala","categoria":"Queijo de búfala","icone":"nutrition","img":"/produtos/ola/doce-de-leite-de-bufala-ynah.webp","tipo":"unidade","preco":45,"categoriasExtras":["Doces"],"descricao":"Doce de leite búfala feito por processo artesanal garante um produto cremoso e irresistível que leva o sabor da fazenda para sua mesa ."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-de-leite-de-bufala-ynah.webp"},{"url":"/produtos/ola/doce-de-leite-de-bufala-ynah-2.webp"}]}'::jsonb,
       137, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-de-bufala-zero-acucar', 'Doce de Leite de Búfala zero açúcar', 'Queijo de búfala', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/doce-de-leite-de-bufala-zero-acucar.webp',
       '{"id":"doce-de-leite-de-bufala-zero-acucar","nome":"Doce de Leite de Búfala zero açúcar","categoria":"Queijo de búfala","icone":"nutrition","img":"/produtos/ola/doce-de-leite-de-bufala-zero-acucar.webp","tipo":"unidade","preco":40,"descricao":"zero adição de acucares\n280g\nDoce de leite búfala feito por processo artesanal garante um produto cremoso e irresistível que leva o sabor da fazenda para sua mesa ."}'::jsonb,
       '{}'::jsonb,
       138, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'parmesao-tradicional-500g', 'Parmesão tradicional 500g', 'Parmesão', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/parmesao-tradicional-500g.webp',
       '{"id":"parmesao-tradicional-500g","nome":"Parmesão tradicional 500g","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/parmesao-tradicional-500g.webp","tipo":"unidade","preco":55,"descricao":"O Queijo Parmesão Artesanal da Família Silva. A tradição começou de forma simples, em Alagoa – Minas Gerais, cidade conhecida por produzir alguns dos melhores queijos parmesão do Brasil. O Queijo Silva é feito com leite cru, com as mãos e com paciência.O resultado é um parmesão de textura firme, sabor intenso e levemente picante, com cristais naturais que surgem da longa cura – como se a própria serra deixasse sua marca ali."}'::jsonb,
       '{}'::jsonb,
       139, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'parmesao-defumado-metade', 'Parmesão defumado metade', 'Parmesão', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/parmesao-defumado-metade.webp',
       '{"id":"parmesao-defumado-metade","nome":"Parmesão defumado metade","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/parmesao-defumado-metade.webp","tipo":"unidade","preco":58,"categoriasExtras":["Promoção"],"descricao":"Parmesão defumado com podas de laranjeiras.\nA defumação a frio da a cor e aroma semelhante ao provolone.\nQueijo com diversas premiações e reconhecimento de um legítimo parmesão defumado produzido artesanalmente pela Família Fonseca que passa de geração a geração."}'::jsonb,
       '{}'::jsonb,
       140, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-quincas-terroir-370g', 'Queijo Quincas Terroir 370g', 'Parmesão', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/queijo-quincas-terroir-370g.webp',
       '{"id":"queijo-quincas-terroir-370g","nome":"Queijo Quincas Terroir 370g","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/queijo-quincas-terroir-370g.webp","tipo":"unidade","preco":55,"descricao":"sabor e tradição em cada pedaço! O Queijo Parmesão Quincas Terroir é maturado por 40 dias com uma textura e um sabor únicos para os amantes de queijos especiais. Perfeito para harmonizar com vinhos ou dar aquele toque especial nas suas receitas!\n\nA Fazenda Generosa fica na região montanhosa do sul de Minas, fazendo parte do circuito da Serra de Ibitipoca, a 905 metros acima do nível do mar.\n\nCom receitas autorais Joaquim é responsável por produzir diversos queijos","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-quincas-terroir-370g.webp"},{"url":"/produtos/ola/queijo-quincas-terroir-370g-2.webp"}]}'::jsonb,
       141, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'grana-padano-granparma-210g', 'Grana Padano GranParma 210g', 'Parmesão', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/grana-padano-granparma-210g.webp',
       '{"id":"grana-padano-granparma-210g","nome":"Grana Padano GranParma 210g","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/grana-padano-granparma-210g.webp","tipo":"unidade","preco":40,"descricao":"Proveniente de Piemonte, Lombardia, Emilia Romagna, Veneto e Trentino, mundialmente conhecido como o “Rei dos Queijos”, o Queijo Tipo Grana Granparma segue rigidamente a fórmula ancestral italiana, produzida a muitas gerações. Elaborado com leite cru de vaca, apresenta em seu exterior, casca muito dura, de cor amarelo forte, de textura lisa e normalmente oleosa\nO Granparma passa por um período de maturação até gerarem as propriedades típicas destes produtos, como sabor, aroma e granulação"}'::jsonb,
       '{}'::jsonb,
       142, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goa-120-dias', 'Goa 120 dias', 'Zero lactose', 'unidade'::tipo_preco, 120::numeric, '/produtos/ola/goa-120-dias.webp',
       '{"id":"goa-120-dias","nome":"Goa 120 dias","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/goa-120-dias.webp","tipo":"unidade","preco":120,"descricao":"GOA 120 dias, um queijo de cor amarronzada, casca lisa e massa compacta e lisa, não apresenta furos, tem textura de corte macia, que derrete e se funde na boca com o calor do corpo liberando sua complexidade de sabores e aromas.\n\nNotas amendoadas que lembram castanha e avelã. Na boca um dulçor inicial e amendoado, trazendo além de castanha e avelã um toque de funghi e manteiga,\nIngredientes: Leite Cru integral de vaca, Fermento Natural (Pingo), Sal, Coagulante.\n Produtor: Artesanal GOA","esgotado":true}'::jsonb,
       '{}'::jsonb,
       143, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-goa-9-peso-aprox-520g', 'Queijo Goa #9. peso aprox. 520g', 'Zero lactose', 'unidade'::tipo_preco, 95::numeric, '/produtos/ola/queijo-goa-9-peso-aprox-520g.webp',
       '{"id":"queijo-goa-9-peso-aprox-520g","nome":"Queijo Goa #9. peso aprox. 520g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/queijo-goa-9-peso-aprox-520g.webp","tipo":"unidade","preco":95,"descricao":"O queijo GOA é produzido na Fazenda da Lage, em Aiuruoca, região da Mantiqueira, sul de Minas, a partir de leite cru. Sua massa semi-cozida passa por um processo laborioso de fabricação, salga, secagem e cura para obter sua textura firme e sabor marcante. Pode ser servido puro ou derretido, em massas, pratos quentes, saladas, sanduíches e acompanhado por vinhos, cervejas e cafés.\nPeso em torno de 550 a 650 gramas"}'::jsonb,
       '{}'::jsonb,
       144, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 10/13 · etapa-5-catalogo-6-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 6 de 8
--
-- Carrega os produtos 146 a 174 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 174 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 146 a 174: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canastra-capao-grande-peso-900g', 'Canastra Capão Grande peso 900g', 'Zero lactose', 'unidade'::tipo_preco, 138::numeric, '/produtos/ola/canastra-capao-grande-peso-900g.webp',
       '{"id":"canastra-capao-grande-peso-900g","nome":"Canastra Capão Grande peso 900g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/canastra-capao-grande-peso-900g.webp","tipo":"unidade","preco":138,"descricao":"O Queijo Capão Grande é produzido por Carlos Henrique Soares, na Fazenda Capão Grande, na região da Serra da Canastra, em São Roque de Minas-MG.\nOs Queijos da Fazenda Capão Grande são produzidos desde 1944, mantendo sempre a tradição de serem fabricados com Leite Cru de Gado criado livre no pasto, sal na medida, pingo e coalho, ou seja, sem nenhum aditivo ou conservante.\nEsse queijn Canastra apresenta casca lisa amarela, consistência externa firme, e o interior super macio Possui um sabor suav"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canastra-capao-grande-peso-900g.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-900g-2.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-900g-3.webp"}]}'::jsonb,
       145, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canastra-capao-grande-frac-450g', 'Canastra Capão Grande frac 450g', 'Zero lactose', 'unidade'::tipo_preco, 72::numeric, '/produtos/ola/canastra-capao-grande-frac-450g.webp',
       '{"id":"canastra-capao-grande-frac-450g","nome":"Canastra Capão Grande frac 450g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/canastra-capao-grande-frac-450g.webp","tipo":"unidade","preco":72,"descricao":"O Queijo Capão Grande é produzido por Carlos Henrique Soares, na Fazenda Capão Grande, na região da Serra da Canastra, em São Roque de Minas-MG.\nOs Queijos da Fazenda Capão Grande são produzidos desde 1944, mantendo sempre a tradição de serem fabricados com Leite Cru de Gado criado livre no pasto, sal na medida, pingo e coalho, ou seja, sem nenhum aditivo ou conservante.\nEsse queijn Canastra apresenta casca lisa amarela, consistência externa firme, e o interior super macio Possui um sabor suav"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canastra-capao-grande-frac-450g.webp"},{"url":"/produtos/ola/canastra-capao-grande-frac-450g-2.webp"},{"url":"/produtos/ola/canastra-capao-grande-frac-450g-3.webp"}]}'::jsonb,
       146, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tradicional-lininho-zero-lact', 'Queijo tradicional Lininho ZERO LACT', 'Zero lactose', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/queijo-tradicional-lininho-zero-lact.webp',
       '{"id":"queijo-tradicional-lininho-zero-lact","nome":"Queijo tradicional Lininho ZERO LACT","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/queijo-tradicional-lininho-zero-lact.webp","tipo":"unidade","preco":55,"descricao":"O Queijo Lininho é produzido de forma artesanal, seguindo as técnicas tradicionais que garantem um sabor autêntico e uma textura única. O leite A2, utilizado em sua produção, é conhecido por ser mais fácil de digerir e por trazer benefícios para quem tem sensibilidade ao leite comum. Além disso, é completamente livre de lactose, tornando-o ideal para pessoas com intolerância ou para quem prefere uma alimentação sem lactose.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       147, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-padrao-zero-lactose-550g', 'Minas Padrão Zero Lactose 550g', 'Zero lactose', 'unidade'::tipo_preco, 65::numeric, '/produtos/ola/minas-padrao-zero-lactose-550g.webp',
       '{"id":"minas-padrao-zero-lactose-550g","nome":"Minas Padrão Zero Lactose 550g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/minas-padrao-zero-lactose-550g.webp","tipo":"unidade","preco":65,"descricao":"Produzido com leite integral e com um fermento especial. Maturado e com sabor e textura marcantes, e o melhor, 0% de lactose!\nPerfeito para seu café da manhã e dietas com restrições à lactose\n\nMedalha de ouro na Expo Queijo Araxá Internacional\nPeso em torno de 600 gramas"}'::jsonb,
       '{}'::jsonb,
       148, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mussarela-zero-lactose-500g', 'Mussarela Zero Lactose 500g', 'Zero lactose', 'unidade'::tipo_preco, 60::numeric, '/produtos/ola/mussarela-zero-lactose-500g.webp',
       '{"id":"mussarela-zero-lactose-500g","nome":"Mussarela Zero Lactose 500g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/mussarela-zero-lactose-500g.webp","tipo":"unidade","preco":60,"descricao":"Em formato de barra, ideal para lanches rápidos e dietas com restrições à lactose\nzero lactose porém com muito sabor envolvido\npeso em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       149, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-padrao-zero-lactose-400g', 'Minas padrão zero lactose 400g', 'Zero lactose', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/minas-padrao-zero-lactose-400g.webp',
       '{"id":"minas-padrao-zero-lactose-400g","nome":"Minas padrão zero lactose 400g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/minas-padrao-zero-lactose-400g.webp","tipo":"unidade","preco":48,"descricao":"O queijo Minas Padrão Zero Lactose Paladar de Minas, é a opção de queijo tradicional para aqueles com dieta com restrição de lactose. Ideal para consumo puro, mas também pode ser usado como acompanhamento de doces ou em receitas"}'::jsonb,
       '{}'::jsonb,
       150, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-zero-lactose-400g', 'Doce de Leite zero lactose 400g', 'Zero lactose', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-de-leite-zero-lactose-400g.webp',
       '{"id":"doce-de-leite-zero-lactose-400g","nome":"Doce de Leite zero lactose 400g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/doce-de-leite-zero-lactose-400g.webp","tipo":"unidade","preco":45,"descricao":"O doce leite zero lactose BLU foi feito pensando em você que tem intolerância e não vive sem o seu docinho!\nEm seus ingredientes possui a enzima lactase que ajuda na digestão da lactose."}'::jsonb,
       '{}'::jsonb,
       151, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'meia-cura-zero-lactose-aprox-400g', 'Meia Cura zero lactose aprox. 400g', 'Zero lactose', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/meia-cura-zero-lactose-aprox-400g.webp',
       '{"id":"meia-cura-zero-lactose-aprox-400g","nome":"Meia Cura zero lactose aprox. 400g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/meia-cura-zero-lactose-aprox-400g.webp","tipo":"unidade","preco":45,"descricao":"O queijo Meia Cura Zero Lactose Paladar de Minas, é a opção de queijo tradicional para aqueles com dieta com restrição de lactose. Ideal para consumo puro, mas também pode ser usado como acompanhamento de doces ou em receitas.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/meia-cura-zero-lactose-aprox-400g.webp"},{"url":"/produtos/ola/meia-cura-zero-lactose-aprox-400g-2.webp"}]}'::jsonb,
       152, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-zero-lactose', 'Provolone Desidratado Zero Lactose', 'Zero lactose', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-zero-lactose.webp',
       '{"id":"provolone-desidratado-zero-lactose","nome":"Provolone Desidratado Zero Lactose","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/provolone-desidratado-zero-lactose.webp","tipo":"unidade","preco":25,"descricao":"Chips de Provolone da Serra da Canastra desidratado\nporem sem lactose para quem tem restrição\npara comer sem preocupação\npeso em torno de 150 gramas"}'::jsonb,
       '{}'::jsonb,
       153, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-cremoso-zero-lactose', 'Requeijão cremoso zero lactose', 'Zero lactose', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/requeijao-cremoso-zero-lactose.webp',
       '{"id":"requeijao-cremoso-zero-lactose","nome":"Requeijão cremoso zero lactose","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/requeijao-cremoso-zero-lactose.webp","tipo":"unidade","preco":32,"descricao":"Requeijão cremoso Bom da Fazenda zero lactose\nPote com 400grs"}'::jsonb,
       '{}'::jsonb,
       154, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-com-sal-zero-lactose-200g', 'Manteiga com sal zero lactose 200g', 'Zero lactose', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/manteiga-com-sal-zero-lactose-200g.webp',
       '{"id":"manteiga-com-sal-zero-lactose-200g","nome":"Manteiga com sal zero lactose 200g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/manteiga-com-sal-zero-lactose-200g.webp","tipo":"unidade","preco":36,"descricao":"A Manteiga Real Zero Lactose é produzida em Varginha, Minas Gerais, com ingredientes selecionados que preservam o sabor autêntico da manteiga tradicional em uma versão sem lactose.\nProduzida apenas com creme de leite pasteurizado. Apresenta textura cremosa, sabor marcante e equilibrado, ideal para acompanhar pães, torradas, receitas e preparações do dia a dia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/manteiga-com-sal-zero-lactose-200g.webp"},{"url":"/produtos/ola/manteiga-com-sal-zero-lactose-200g-2.webp"}]}'::jsonb,
       155, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-vicosa-zero-zero-400g', 'Doce leite viçosa zero zero 400g', 'Zero açúcar e zero lactose', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/doce-leite-vicosa-zero-zero-400g.webp',
       '{"id":"doce-leite-vicosa-zero-zero-400g","nome":"Doce leite viçosa zero zero 400g","categoria":"Zero açúcar e zero lactose","icone":"eco","img":"/produtos/ola/doce-leite-vicosa-zero-zero-400g.webp","tipo":"unidade","preco":48,"descricao":"Doce de Leite Viçosa Zero 400g Sem Açúcar e Sem Lactose Original Apresentamos o Doce de Leite Viçosa Zero, desenvolvido para quem busca uma alternativa sem adição de açúcar e sem lactose, sem abrir mão do sabor tradicional que tornou a marca uma referência nacional. Agora você pode aproveitar o verdadeiro doce de leite Viçosa com a mesma cremosidade, textura e qualidade reconhecida, em uma versão pensada para atender necessidades alimentares específicas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-vicosa-zero-zero-400g.webp"},{"url":"/produtos/ola/doce-leite-vicosa-zero-zero-400g-2.webp"}]}'::jsonb,
       156, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-sem-adicao-de-acucar', 'Goiabada Zelia sem adição de açúcar', 'Zero açúcar', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/goiabada-zelia-sem-adicao-de-acucar.webp',
       '{"id":"goiabada-zelia-sem-adicao-de-acucar","nome":"Goiabada Zelia sem adição de açúcar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar.webp","tipo":"unidade","preco":40,"descricao":"Goiabada Zélia Cascão Cremosa Zero Açúcar – Tradição mineira desde 1950\n\nDireto de Ponte Nova, Minas Gerais, a Goiabada Zélia Cascão Cremosa é um clássico reinventado para quem busca o sabor verdadeiro da fruta, mas sem abrir mão de cuidar da saúde. Feita com goiabas selecionadas e a tradição de uma receita familiar que atravessa gerações desde 1950, ela entrega o doce mais mineiro de todos com apenas o açúcar natural da fruta.\n\n✨ Zero açúcar adicionado. Zero corantes. 100% sabor.\nCada"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar.webp"},{"url":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar-2.webp"},{"url":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar-3.webp"}]}'::jsonb,
       157, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-damasco-c-laranja-zero-acucar', 'Geleia Damasco c laranja zero açúcar', 'Zero açúcar', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-damasco-c-laranja-zero-acucar.webp',
       '{"id":"geleia-damasco-c-laranja-zero-acucar","nome":"Geleia Damasco c laranja zero açúcar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-damasco-c-laranja-zero-acucar.webp","tipo":"unidade","preco":39,"descricao":"Essa geleia foi elaborada para pessoas que estão em processo ou já eliminara o açúcar da alimentação, pois ela só tem o açúcar proveniente das frutas em sua composição. Por isso seu sabor é suave, ressaltando bem o damasco e com um toque sutil de canela. Ideal para acompanhar pães, iogurtes, drinks e também faz uma excelente harmonização com bacon e outras carnes suínas."}'::jsonb,
       '{}'::jsonb,
       158, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-goiaba-zero-acucar', 'Geleia de Goiaba Zero Açúcar', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-de-goiaba-zero-acucar.webp',
       '{"id":"geleia-de-goiaba-zero-acucar","nome":"Geleia de Goiaba Zero Açúcar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-de-goiaba-zero-acucar.webp","tipo":"unidade","preco":28,"descricao":"Pote contém 200 gramas\nZero adição de açúcares\nfeito em Minas Gerais"}'::jsonb,
       '{}'::jsonb,
       159, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-zero-acucar-210g', 'Doce de Leite Zero Açúcar 210g', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-de-leite-zero-acucar-210g.webp',
       '{"id":"doce-de-leite-zero-acucar-210g","nome":"Doce de Leite Zero Açúcar 210g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/doce-de-leite-zero-acucar-210g.webp","tipo":"unidade","preco":28,"descricao":"O Doce de Leite Zero Açúcar é uma opção deliciosa e saudável para quem deseja controlar a ingestão de açúcar na dieta, pode ser consumido por pessoas que possuem restrições alimentares, como diabéticos. Ele pode ser utilizado em diversas receitas, como cobertura de bolos e tortas, recheio de pães de queijo e acompanhamento de frutas."}'::jsonb,
       '{}'::jsonb,
       160, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-zero-adicao-acuc', 'Doce Leite zero adição açúc', 'Zero açúcar', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-leite-zero-adicao-acuc.webp',
       '{"id":"doce-leite-zero-adicao-acuc","nome":"Doce Leite zero adição açúc","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/doce-leite-zero-adicao-acuc.webp","tipo":"unidade","preco":45,"descricao":"Doce de leite Blu zero adição de açúcar deixa seus dias mais doces, de forma leve, com sua fórmula sem açúcar, sem aditivos e sem conservantes.\nNosso doce é 100% artesanal, da Fazenda para sua mesa!!"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-zero-adicao-acuc.webp"},{"url":"/produtos/ola/doce-leite-zero-adicao-acuc-2.webp"}]}'::jsonb,
       161, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bananada-zelia-s-adicao-acucar-250g', 'Bananada Zélia s/ adição açúcar 250g', 'Zero açúcar', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/bananada-zelia-s-adicao-acucar-250g.webp',
       '{"id":"bananada-zelia-s-adicao-acucar-250g","nome":"Bananada Zélia s/ adição açúcar 250g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/bananada-zelia-s-adicao-acucar-250g.webp","tipo":"unidade","preco":25,"descricao":"Bananada da Zélia, a receita da família mineira❤️"}'::jsonb,
       '{}'::jsonb,
       162, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-c-ameixa-zero-acucar-210', 'Doce leite c/ ameixa Zero Açúcar 210', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-leite-c-ameixa-zero-acucar-210.webp',
       '{"id":"doce-leite-c-ameixa-zero-acucar-210","nome":"Doce leite c/ ameixa Zero Açúcar 210","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/doce-leite-c-ameixa-zero-acucar-210.webp","tipo":"unidade","preco":28,"descricao":"Desfrute da incrível combinação do tradicional doce de leite com a doçura suculenta da ameixa na versão dietética de alta qualidade. Apresentamos o Doce de Leite com Ameixa Diet SÃO LOURENÇO, uma opção irresistível para quem busca equilíbrio sem abrir mão do sabor autêntico.\n\nInformações Importantes:\n\nIdeal para quem busca uma alternativa de indulgência sem açúcares adicionados, o Doce de Leite com Ameixa Diet SÃO LOURENÇO"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-c-ameixa-zero-acucar-210.webp"},{"url":"/produtos/ola/doce-leite-c-ameixa-zero-acucar-210-2.webp"}]}'::jsonb,
       163, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-goiaba-zero-acucar-200g', 'Geleia de goiaba Zero Açúcar 200g', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-de-goiaba-zero-acucar-200g.webp',
       '{"id":"geleia-de-goiaba-zero-acucar-200g","nome":"Geleia de goiaba Zero Açúcar 200g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-de-goiaba-zero-acucar-200g.webp","tipo":"unidade","preco":28,"descricao":"PESO: 200g\n\nIngredientes: Polpa de goiaba; Edulcorantes Sorbitol e Sucralose; Estabilizante Pectina cítrica; Acidulante Ácido Citrico e Conservador: Sorbato de potássio.\n\nVEGANO. NÃO CONTÉM GLÚTEN. ZERO ADIÇÃO DE AÇÚCARES\n\nContém açúcares próprios dos ingredientes."}'::jsonb,
       '{}'::jsonb,
       164, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-amora-zero-adicao-acucar-200g', 'Geleia amora Zero adição açucar 200g', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-amora-zero-adicao-acucar-200g.webp',
       '{"id":"geleia-amora-zero-adicao-acucar-200g","nome":"Geleia amora Zero adição açucar 200g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-amora-zero-adicao-acucar-200g.webp","tipo":"unidade","preco":28,"descricao":"A Geleia Diet Amora da marca São Lourenço é a escolha ideal para quem quer desfrutar de um saboroso e saudável café da manhã. Com sua fórmula dietética, ela é produzida sem a adição de açúcares, tornando-se uma opção saudável e deliciosa para incluir em sua dieta.\n\nA Geleia Diet da marca São Lourenço é versátil e pode ser utilizada em diversas receitas, como em torradas, pães ou como recheio de bolos e tortas. Além disso, ela é fácil de usar e pode ser armazenada por muito tempo, g","esgotado":true}'::jsonb,
       '{}'::jsonb,
       165, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-morango-zero-adicao-acucar', 'Geleia morango Zero adição açucar', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-morango-zero-adicao-acucar.webp',
       '{"id":"geleia-morango-zero-adicao-acucar","nome":"Geleia morango Zero adição açucar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-morango-zero-adicao-acucar.webp","tipo":"unidade","preco":28,"descricao":"Apresentamos a Geleia Diet de Morango SÃO LOURENÇO 200g – uma opção deliciosa e saudável para quem não quer abrir mão do sabor e se preocupa com uma dieta equilibrada. Feita com polpa de morango de alta qualidade e adoçantes naturais, como sorbitol e sucralose, essa geleia é perfeita para quem busca um produto sem adição de açúcares. Com uma textura leve e sabor irresistível, ela é ideal para acompanhar torradas, pães ou ser usada em receitas de sobremesas."}'::jsonb,
       '{}'::jsonb,
       166, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-uva-220g', 'Geleia de uva 220g', 'Zero açúcar', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/geleia-de-uva-220g.webp',
       '{"id":"geleia-de-uva-220g","nome":"Geleia de uva 220g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-de-uva-220g.webp","tipo":"unidade","preco":32,"descricao":"Elaborada através da concentração de uvas frescas e maduras, selecionadas manualmente em dois estágios, na colheita e na esteira de classificação, a geleia recebe em sua formulação suco de maçã concentrado, sendo este o responsável pela doçura do produto. Mantendo as características das frutas frescas, possui um alto padrão qualitativo, sem adição de conservantes nem sacarose (açúcar)."}'::jsonb,
       '{}'::jsonb,
       167, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-de-queijo-canastra-1kg', 'Pão de Queijo Canastra 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/pao-de-queijo-canastra-1kg.webp',
       '{"id":"pao-de-queijo-canastra-1kg","nome":"Pão de Queijo Canastra 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-de-queijo-canastra-1kg.webp","tipo":"unidade","preco":34,"descricao":"Diretamente da Serra da Canastra, esse pão de queijo é feito com o legítimo queijo Canastra, trazendo aquele sabor marcante e inconfundível que conquista à primeira mordida. A casquinha crocante por fora, combinada com um interior macio e cheio de sabor. Produzido artesanalmente com ingredientes especiais como: ovo caipira e queijo Canastra"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pao-de-queijo-canastra-1kg.webp"},{"url":"/produtos/ola/pao-de-queijo-canastra-1kg-2.webp"}]}'::jsonb,
       168, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-recheado-requeijao500g', 'Pão Queijo recheado requeijão500g', 'Pão de queijo', 'unidade'::tipo_preco, 18::numeric, '/produtos/ola/pao-queijo-recheado-requeijao500g.webp',
       '{"id":"pao-queijo-recheado-requeijao500g","nome":"Pão Queijo recheado requeijão500g","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-recheado-requeijao500g.webp","tipo":"unidade","preco":18,"descricao":"Pão de queijo recheado\ncom requeijão.\nO que é bom ainda por melhorar...."}'::jsonb,
       '{}'::jsonb,
       169, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-empanado-parmesao', 'Pão queijo empanado parmesão', 'Pão de queijo', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/pao-queijo-empanado-parmesao.webp',
       '{"id":"pao-queijo-empanado-parmesao","nome":"Pão queijo empanado parmesão","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-empanado-parmesao.webp","tipo":"unidade","preco":36,"descricao":"peso 800g\nProduzido com ingredientes de qualidade e a tradicional receita mineira, esse pão de queijo empanado no parmesão\nCrocante por fora, macio por dentro e com aquele gostinho de queijo que todo mundo adora, ele é ideal para o café da manhã, o lanche da tarde ou qualquer pausa que mereça um mimo especial."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pao-queijo-empanado-parmesao.webp"},{"url":"/produtos/ola/pao-queijo-empanado-parmesao-2.webp"}]}'::jsonb,
       170, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'biscoito-chipa-3-queijos-800g', 'Biscoito Chipa 3 queijos 800g', 'Pão de queijo', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/biscoito-chipa-3-queijos-800g.webp',
       '{"id":"biscoito-chipa-3-queijos-800g","nome":"Biscoito Chipa 3 queijos 800g","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/biscoito-chipa-3-queijos-800g.webp","tipo":"unidade","preco":34,"descricao":"Descubra o sabor autêntico da chipa de queijo artesanal da Serra da Canastra\nCrocante por fora e macio por dentro .\nCombinação perfeita entre queijo Canastra provolone e parmesão.\n Ideal para quem valoriza o gostinho caseiro e a tradição mineira."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/biscoito-chipa-3-queijos-800g.webp"},{"url":"/produtos/ola/biscoito-chipa-3-queijos-800g-2.webp"}]}'::jsonb,
       171, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-gourmet-xodo-1kg', 'Pão Queijo Gourmet Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/pao-queijo-gourmet-xodo-1kg.webp',
       '{"id":"pao-queijo-gourmet-xodo-1kg","nome":"Pão Queijo Gourmet Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-gourmet-xodo-1kg.webp","tipo":"unidade","preco":38,"descricao":"O Pão de Queijo Gourmet* *Xodó de Minas é uma versão premium do nosso clássico mineiro.Feito com ingredientes selecionados e uma receita exclusiva, ele oferece um sabor refinado e uma textura equilibrada, extremamente crocante por fora e macio por dentro."}'::jsonb,
       '{}'::jsonb,
       172, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-recheado-requeijao-xodo-1kg', 'Pão Queijo Recheado Requeijão Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 46::numeric, '/produtos/ola/pao-queijo-recheado-requeijao-xodo-1kg.webp',
       '{"id":"pao-queijo-recheado-requeijao-xodo-1kg","nome":"Pão Queijo Recheado Requeijão Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-recheado-requeijao-xodo-1kg.webp","tipo":"unidade","preco":46,"descricao":"O Pão de Queijo Recheado com requeijão Xodó de Minas combina o autêntico sabor mineiro com ingredientes de alta qualidade, garantindo uma experiência deliciosa a cada mordida. Com sua textura crocante por fora e macia por dentro recheado com frango ele traz o gostinho da tradição,sendo perfeito para qualquer momento do dia."}'::jsonb,
       '{}'::jsonb,
       173, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 11/13 · etapa-5-catalogo-7-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 7 de 8
--
-- Carrega os produtos 175 a 203 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 203 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 175 a 203: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'biscoito-3-queijos-xodo-1kg', 'Biscoito 3 Queijos Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/biscoito-3-queijos-xodo-1kg.webp',
       '{"id":"biscoito-3-queijos-xodo-1kg","nome":"Biscoito 3 Queijos Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/biscoito-3-queijos-xodo-1kg.webp","tipo":"unidade","preco":36,"descricao":"O Biscoitinho 3 Queijos Xodó de Minas combina a intensidade do parmesão e provolone com o toque especial do queijo canastra mineiro, trazendo um ,trazendo um sabor inconfundível e uma textura deliciosa, crocante por fora e macia por dentro."}'::jsonb,
       '{}'::jsonb,
       174, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijotradicional-xodo-1kg', 'Pão QueijoTradicional Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/pao-queijotradicional-xodo-1kg.webp',
       '{"id":"pao-queijotradicional-xodo-1kg","nome":"Pão QueijoTradicional Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijotradicional-xodo-1kg.webp","tipo":"unidade","preco":36,"descricao":"O Pão de Queijo Tradicional Xodó de Minas combina o autêntico sabor mineiro com ingredientes de alta qualidade, garantindo uma experiência deliciosa a cada mordida. Com sua textura crocante por fora e macia por dentro, ele traz o gostinho da tradição,sendo perfeito para qualquer momento do dia."}'::jsonb,
       '{}'::jsonb,
       175, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tomate-seco-do-rancho-220g', 'Tomate seco Do Rancho 220g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/tomate-seco-do-rancho-220g.webp',
       '{"id":"tomate-seco-do-rancho-220g","nome":"Tomate seco Do Rancho 220g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/tomate-seco-do-rancho-220g.webp","tipo":"unidade","preco":38,"descricao":"Super suculentos, nossos tomates são produzidos de forma orgânica no nosso Rancho e por isso tem o sabor bem puro e adocicado, deixando esse produto com sabor agridoce. Ele fica perfeito em saladas, massas, pizzas e risotos. E podem ser usados para fazer patês e bruschettas"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/tomate-seco-do-rancho-220g.webp"},{"url":"/produtos/ola/tomate-seco-do-rancho-220g-2.webp"}]}'::jsonb,
       176, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-de-bacalhau', 'Antepasto de Bacalhau', 'Molhos e antepastos', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/antepasto-de-bacalhau.webp',
       '{"id":"antepasto-de-bacalhau","nome":"Antepasto de Bacalhau","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-de-bacalhau.webp","tipo":"unidade","preco":48,"descricao":"ntepasto de Bacalhau é uma iguaria irresistível que combina tradição e sabor em um único produto. Feito com bacalhau de alta qualidade, este antepasto é ideal para ser servido como aperitivo ou acompanhamento em refeições.\n\nCom uma mistura perfeita de temperos e ingredientes frescos, cada colherada traz a riqueza do mar para a sua mesa"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/antepasto-de-bacalhau.webp"},{"url":"/produtos/ola/antepasto-de-bacalhau-2.webp"}]}'::jsonb,
       177, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-abacaxi-do-rancho-210g', 'Antepasto abacaxi Do Rancho 210g', 'Molhos e antepastos', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/antepasto-abacaxi-do-rancho-210g.webp',
       '{"id":"antepasto-abacaxi-do-rancho-210g","nome":"Antepasto abacaxi Do Rancho 210g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-abacaxi-do-rancho-210g.webp","tipo":"unidade","preco":35,"categoriasExtras":["Promoção"],"descricao":"Com sabor agridoce, esse antepasto tem ingredientes naturais que se complementam e trazem uma explosão de sabores.Já é pronto para consumo e pode ser servido com torradas, queijos (especialmente os mais amarelos), charcutaria e carnes","precoAntigo":44}'::jsonb,
       '{}'::jsonb,
       178, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'molho-pesto-do-rancho-200g', 'Molho Pesto Do Rancho 200g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/molho-pesto-do-rancho-200g.webp',
       '{"id":"molho-pesto-do-rancho-200g","nome":"Molho Pesto Do Rancho 200g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/molho-pesto-do-rancho-200g.webp","tipo":"unidade","preco":38,"descricao":"Feito com manjericão fresco e orgânico, azeite, alho e nozes, esse molho é um coringa. Ela fica perfeito em massas, saladas, carnes brancas e queijos. Combina com vinhos brancos, dê preferência os vinhos elaborados com uva Sauvignon Blanc, que tem ótima acidez e corpo leve."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/molho-pesto-do-rancho-200g.webp"},{"url":"/produtos/ola/molho-pesto-do-rancho-200g-2.webp"},{"url":"/produtos/ola/molho-pesto-do-rancho-200g-3.webp"}]}'::jsonb,
       179, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'sardella-premium-lapetisse-220g', 'Sardella Premium L’apetisse 220g', 'Molhos e antepastos', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/sardella-premium-lapetisse-220g.webp',
       '{"id":"sardella-premium-lapetisse-220g","nome":"Sardella Premium L’apetisse 220g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/sardella-premium-lapetisse-220g.webp","tipo":"unidade","preco":36,"descricao":"selecionados e preparo artesanal. Feita com especialmente com aliches, tomates frescos, azeite de oliva\nextra virgem, e um toque único de pimenta, nossa Sardella é ideal para os amantes da gastronomia\nitaliana.\nDeliciosamente versátil, pode ser apreciada como entrada, acompanhamento ou até mesmo como recheio\nde deliciosos sanduíches. Permita-se desfrutar de um pedacinho da Itália em cada colherada"}'::jsonb,
       '{}'::jsonb,
       180, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'melado-de-cana-420g', 'Melado de Cana 420g', 'Molhos e antepastos', 'unidade'::tipo_preco, 15::numeric, '/produtos/ola/melado-de-cana-420g.webp',
       '{"id":"melado-de-cana-420g","nome":"Melado de Cana 420g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/melado-de-cana-420g.webp","tipo":"unidade","preco":15,"descricao":"O Melado de Cana é um produto tradicional e delicioso, produzido a partir da cana-de-açúcar. Com seu sabor doce e intenso, ele é perfeito para ser utilizado como acompanhamento para diversos pratos, como queijo coalho, por exemplo. O contraste do sabor salgado do queijo com o adocicado do melado de cana é simplesmente irresistível."}'::jsonb,
       '{}'::jsonb,
       181, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-de-cogumelos-200g-vegano', 'Antepasto de Cogumelos 200g Vegano', 'Molhos e antepastos', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/antepasto-de-cogumelos-200g-vegano.webp',
       '{"id":"antepasto-de-cogumelos-200g-vegano","nome":"Antepasto de Cogumelos 200g Vegano","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-de-cogumelos-200g-vegano.webp","tipo":"unidade","preco":44,"descricao":"Explore o sabor autêntico do Antepasto de Cogumelos Conditto, uma delícia que traz cogumelos Shitake e Funghi, cuidadosamente selecionados e mergulhados em azeite de oliva extra virgem. Com uma textura rica e um sabor envolvente, este antepasto é perfeito para petiscar, como acompanhamento ou para dar um toque especial a seus pratos favoritos."}'::jsonb,
       '{}'::jsonb,
       182, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cebolinha-com-biquinho-300g', 'Cebolinha com Biquinho 300g', 'Molhos e antepastos', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/cebolinha-com-biquinho-300g.webp',
       '{"id":"cebolinha-com-biquinho-300g","nome":"Cebolinha com Biquinho 300g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/cebolinha-com-biquinho-300g.webp","tipo":"unidade","preco":28,"descricao":"Peso líquido 300g\nPeso drenado 180g\nCebolinha com Pimenta Biquinho, da marca Pimenta Foguim do Chicão. É um produto em conserva com baixo nível de ardência, ideal para ser consumido como petisco ou acompanhamento em diversas receitas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cebolinha-com-biquinho-300g.webp"},{"url":"/produtos/ola/cebolinha-com-biquinho-300g-2.webp"}]}'::jsonb,
       183, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tapenade-azeitonas-pretas-210g', 'Tapenade Azeitonas Pretas 210g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/tapenade-azeitonas-pretas-210g.webp',
       '{"id":"tapenade-azeitonas-pretas-210g","nome":"Tapenade Azeitonas Pretas 210g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/tapenade-azeitonas-pretas-210g.webp","tipo":"unidade","preco":38,"descricao":"O clássico sabor da Provence em sua mesa: a união marcante de azeitonas selecionadas, alcaparras e azeite de oliva extra virgem.\n Coringa nas Entradas e Jantares: O acompanhamento perfeito para transformar pães artesanais, torradas e bruschetas em uma recepção de alto padrão.\n\n🌱 100% Inclusiva, Low Carb & Vegana: Receita naturalmente Vegana, Low Carb, Sem Glúten e Sem Lactose, feita com ingredientes puros e sem conservantes artificiais."}'::jsonb,
       '{}'::jsonb,
       184, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-berinjela-200g', 'Antepasto Berinjela 200g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/antepasto-berinjela-200g.webp',
       '{"id":"antepasto-berinjela-200g","nome":"Antepasto Berinjela 200g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-berinjela-200g.webp","tipo":"unidade","preco":38,"descricao":"O Antepasto de Berinjela Conditto é uma receita exclusiva desenvolvida pela casa para surpreender o seu paladar. Combinamos berinjela macia com temperos 100% naturais — como cebola, alho, pimentão vermelho, orégano, pimenta e especiarias selecionadas —, tudo imerso em um azeite de oliva de altíssima qualidade. O resultado é uma explosão de sabor e textura aveludada a cada colherada.\n🌱 100% Inclusivo, Low Carb & Vegano: Receita naturalmente Vegana, Low Carb, Sem Glúten e Sem Lactose."}'::jsonb,
       '{}'::jsonb,
       185, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'figo-ramy-carameli-conhaque-frances', 'Figo Ramy carameli conhaque francês', 'Doces', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/figo-ramy-carameli-conhaque-frances.webp',
       '{"id":"figo-ramy-carameli-conhaque-frances","nome":"Figo Ramy carameli conhaque francês","categoria":"Doces","icone":"cake","img":"/produtos/ola/figo-ramy-carameli-conhaque-frances.webp","tipo":"unidade","preco":58,"descricao":"O Doce de Figo Ramy – 600g\nO Doce de Figo Ramy, em sua embalagem de 600g, é uma escolha perfeita para os amantes de sabores autênticos e sofisticados. Feito com figos frescos e cuidadosamente selecionados, esse doce passa por um processo de cozimento lento, que preserva a textura suculenta e o sabor intenso da fruta. A doçura natural do figo é complementada por uma calda suave e levemente caramelizada, criando uma sobremesa que agrada aos mais variados paladares."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/figo-ramy-carameli-conhaque-frances.webp"},{"url":"/produtos/ola/figo-ramy-carameli-conhaque-frances-2.webp"}]}'::jsonb,
       186, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'figo-lata-ramy-caramelizado-500g', 'Figo lata Ramy caramelizado 500g', 'Doces', 'unidade'::tipo_preco, 62::numeric, '/produtos/ola/figo-lata-ramy-caramelizado-500g.webp',
       '{"id":"figo-lata-ramy-caramelizado-500g","nome":"Figo lata Ramy caramelizado 500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/figo-lata-ramy-caramelizado-500g.webp","tipo":"unidade","preco":62,"categoriasExtras":["Novidades"],"descricao":"Tudo começou há meio século com um tacho de cobre e um fogão improvisado no quintal. A produção era maior que o consumo da família. Os vizinhos compravam o excesso e a fama da qualidade se espalhava. A casa à beira da estrada logo se transformou numa parada obrigatória para se comprar doce. Mais tarde surgiu a indústria Doces David, sempre preocupada em manter a excelência do padrão que fez fama. Hoje, tachos de inox e processos modernos produzem compotas, geléias, frutas cristalizadas,","novidade":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/figo-lata-ramy-caramelizado-500g.webp"},{"url":"/produtos/ola/figo-lata-ramy-caramelizado-500g-2.webp"},{"url":"/produtos/ola/figo-lata-ramy-caramelizado-500g-3.webp"}]}'::jsonb,
       187, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-com-amendoim-270g', 'Doce leite com amendoim 270g', 'Doces', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/doce-leite-com-amendoim-270g.webp',
       '{"id":"doce-leite-com-amendoim-270g","nome":"Doce leite com amendoim 270g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-leite-com-amendoim-270g.webp","tipo":"unidade","preco":24,"descricao":"O Doce de Leite Serra Bella Barra com Amendoim combina a cremosidade do doce de leite com pedaços crocantes de amendoim, criando uma textura"}'::jsonb,
       '{}'::jsonb,
       188, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-cremosa-400g', 'Goiabada Zélia Cremosa 400g', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/goiabada-zelia-cremosa-400g.webp',
       '{"id":"goiabada-zelia-cremosa-400g","nome":"Goiabada Zélia Cremosa 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-zelia-cremosa-400g.webp","tipo":"unidade","preco":28,"descricao":"A Goiabada Zélia Cremosa é uma deliciosa sobremesa tradicional feita com ingredientes simples e com um toque especial. Preparada artesanalmente em fogão a lenha, essa goiabada é feita com apenas goiaba e açúcar, sem a adição de conservantes ou corantes. Sua textura cremosa e sabor intenso de goiaba tornam essa sobremesa uma verdadeira tentação para os amantes de doces."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-zelia-cremosa-400g.webp"},{"url":"/produtos/ola/goiabada-zelia-cremosa-400g-2.webp"}]}'::jsonb,
       189, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-300g', 'Goiabada Zelia 300g', 'Doces', 'unidade'::tipo_preco, 16::numeric, '/produtos/ola/goiabada-zelia-300g.webp',
       '{"id":"goiabada-zelia-300g","nome":"Goiabada Zelia 300g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-zelia-300g.webp","tipo":"unidade","preco":16,"descricao":"🍯 Goiabada de Corte Zélia – Sabor da Roça\nA Goiabada de Corte Zélia é um clássico da doçaria mineira, produzida de forma artesanal com goiabas selecionadas e ingredientes naturais. Sua textura firme e macia ao corte, combinada com um sabor intenso e adocicado na medida certa, remete às receitas tradicionais feitas no tacho.\nIdeal para ser apreciada pura, como sobremesa, ou para harmonizar com queijos artesanais — formando o famoso e irresistível Romeu e Julieta.\nSem aditivos artificiais,"}'::jsonb,
       '{}'::jsonb,
       190, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bananada-zelia-barra-250g', 'Bananada Zélia barra 250g', 'Doces', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/bananada-zelia-barra-250g.webp',
       '{"id":"bananada-zelia-barra-250g","nome":"Bananada Zélia barra 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bananada-zelia-barra-250g.webp","tipo":"unidade","preco":20,"descricao":"Bananada da Zélia, a receita da família mineira❤️"}'::jsonb,
       '{}'::jsonb,
       191, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-cascao-zelia-500grs', 'Goiabada cascão Zélia 500grs', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/goiabada-cascao-zelia-500grs.webp',
       '{"id":"goiabada-cascao-zelia-500grs","nome":"Goiabada cascão Zélia 500grs","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-cascao-zelia-500grs.webp","tipo":"unidade","preco":28,"descricao":"Quem conhece sabe que o sabor da goiabada Zélia é incomparável.Essa marca familiar trabalha com matéria-prima selecionada, resultando em produtos com menos concentração de açúcar e um sabor que conquistou o paladar de todo Brasil.Além disso , a Zélia foi eleita um das melhores goiabadas do país , se tornando sinônimo de qualidade e tradição!"}'::jsonb,
       '{}'::jsonb,
       192, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-light-250g', 'Goiabada Zélia Light 250g', 'Doces', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/goiabada-zelia-light-250g.webp',
       '{"id":"goiabada-zelia-light-250g","nome":"Goiabada Zélia Light 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-zelia-light-250g.webp","tipo":"unidade","preco":20,"descricao":"A Goiabada Zélia agora possui uma versão light, com 50% menos açúcares que a versão comum, mantendo todo o sabor e qualidade artesanal da marca. Elaborada somente com goiabada e açúcar, feitos em processo tradicional no fogão a lenha, essa delícia é uma opção saudável e irresistível para quem quer manter uma alimentação equilibrada sem abrir mão do prazer de saborear uma boa goiabad"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-zelia-light-250g.webp"},{"url":"/produtos/ola/goiabada-zelia-light-250g-2.webp"}]}'::jsonb,
       193, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mangada-zelia-cremosa-400g', 'Mangada Zelia Cremosa 400g', 'Doces', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/mangada-zelia-cremosa-400g.webp',
       '{"id":"mangada-zelia-cremosa-400g","nome":"Mangada Zelia Cremosa 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/mangada-zelia-cremosa-400g.webp","tipo":"unidade","preco":34,"descricao":"Produzida em tacho de cobre e no fogão a lenha, a Mangada Zélia tem como ingredientes apenas manga e açúcar. Cremoso na medida certa, é um doce"}'::jsonb,
       '{}'::jsonb,
       194, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'figo-em-calda', 'Figo em Calda', 'Doces', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/figo-em-calda.webp',
       '{"id":"figo-em-calda","nome":"Figo em Calda","categoria":"Doces","icone":"cake","img":"/produtos/ola/figo-em-calda.webp","tipo":"unidade","preco":48,"descricao":"O figo em calda é uma sobremesa feita a partir de figos cozidos em calda de açúcar e especiarias, resultando em um doce macio e saboroso. É uma opção versátil, que pode ser consumida pura ou acompanhada de sorvete, iogurte, queijo ou outras frutas. Além disso, o figo em calda é rico em nutrientes como fibras, vitaminas e minerais, tornando-se uma sobremesa saudável e nutritiva. Experimente essa deliciosa opção de doce em sua próxima refeição!"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/figo-em-calda.webp"},{"url":"/produtos/ola/figo-em-calda-2.webp"}]}'::jsonb,
       195, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-tradicional-rocca-400g', 'Doce de Leite TRADICIONAL rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-tradicional-rocca-400g.webp',
       '{"id":"doce-de-leite-tradicional-rocca-400g","nome":"Doce de Leite TRADICIONAL rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-tradicional-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Doce de Leite Puro ROOCA é um doce de leite artesanal, feito apenas com leite e açúcar, sem adição de conservantes ou aromatizantes. Produzido em pequenas quantidades, esse doce de leite tem um sabor autêntico e cremoso, que remete aos doces de leite caseiros feitos pelas avós. Ideal para ser degustado puro, com pão ou como ingrediente em diversas sobremesas."}'::jsonb,
       '{}'::jsonb,
       196, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-cavela-rocca-400g', 'Doce de Leite c/AVELÂ rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-cavela-rocca-400g.webp',
       '{"id":"doce-de-leite-cavela-rocca-400g","nome":"Doce de Leite c/AVELÂ rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-cavela-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Doce de Leite com Avelã ROOCA é uma deliciosa combinação entre o doce de leite puro e a crocância das avelãs. Produzido de forma artesanal e utilizando apenas ingredientes selecionados, esse doce tem um sabor único e irresistível. A doçura do leite condensado é balanceada pela presença das avelãs, criando uma experiência sensorial completa. O Doce de Leite com Avelã ROOCA pode ser consumido puro, como sobremesa, ou utilizado em diversas receitas, como recheios de bolos e tortas."}'::jsonb,
       '{}'::jsonb,
       197, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-c-pistache-rocca-400g', 'Doce de Leite c/ PISTACHE rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-c-pistache-rocca-400g.webp',
       '{"id":"doce-de-leite-c-pistache-rocca-400g","nome":"Doce de Leite c/ PISTACHE rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-c-pistache-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Rocca Doce De Leite C/ Pistache 400g - Sabor De Minas é um produto de alta qualidade da marca Rocca, conhecida por sua excelência em doces. Este doce de leite clássico é enriquecido com pistache, proporcionando um sabor único e irresistível. Além disso, é livre de glúten, tornando-o uma opção segura para pessoas com doença celíaca ou sensibilidade ao glúten. No entanto, não é orgânico nem vegano, portanto, pode não ser adequado para todos os estilos de vida."}'::jsonb,
       '{}'::jsonb,
       198, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-c-cacau-rocca-400g', 'Doce de Leite c/ CACAU rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-c-cacau-rocca-400g.webp',
       '{"id":"doce-de-leite-c-cacau-rocca-400g","nome":"Doce de Leite c/ CACAU rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-c-cacau-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"Doce de Leite com Cacau Rocca 400g. Produzido em Minas Gerais com receita artesanal e ingredientes selecionados. Possui textura cremosa e sabor intenso que combina o doce de leite tradicional com o toque equilibrado do cacau. Ideal para consumo puro, com pães, torradas, sobremesas ou como ingrediente em diversas preparações culinárias. Produto direto da fazenda com qualidade e procedência."}'::jsonb,
       '{}'::jsonb,
       199, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-c-cafe-rocca-400g', 'Doce de Leite c/ CAFÉ rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-c-cafe-rocca-400g.webp',
       '{"id":"doce-de-leite-c-cafe-rocca-400g","nome":"Doce de Leite c/ CAFÉ rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-c-cafe-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Doce de Leite com Café ROOCA é uma combinação perfeita para os amantes de café e doce de leite. Feito com leite fresco, açúcar e café selecionado, esse doce tem um sabor equilibrado e sofisticado, com um toque de amargor do café que harmoniza perfeitamente com a doçura do leite. Ideal para ser consumido puro, com pão, torradas ou para ser utilizado em receitas de sobremesas"}'::jsonb,
       '{}'::jsonb,
       200, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-vicosa-400g', 'Doce de Leite Viçosa 400g', 'Doces', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/doce-de-leite-vicosa-400g.webp',
       '{"id":"doce-de-leite-vicosa-400g","nome":"Doce de Leite Viçosa 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-vicosa-400g.webp","tipo":"unidade","preco":38,"descricao":"O Doce de Leite Viçosa é uma iguaria típica de Minas Gerais, produzida na cidade de Viçosa com leite de vaca selecionado e açúcar. O doce é cozido em fogo baixo por horas, até atingir a textura cremosa e o sabor característico. O Doce de Leite Viçosa pode ser apreciado puro, com pães e torradas, ou utilizado em diversas receitas de sobremesas. É uma opção deliciosa e tradicional da culinária mineira, que encanta paladares de todas as idades"}'::jsonb,
       '{}'::jsonb,
       201, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cerejas-em-caldas-375g', 'Cerejas em Caldas 375g', 'Doces', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/cerejas-em-caldas-375g.webp',
       '{"id":"cerejas-em-caldas-375g","nome":"Cerejas em Caldas 375g","categoria":"Doces","icone":"cake","img":"/produtos/ola/cerejas-em-caldas-375g.webp","tipo":"unidade","preco":38,"descricao":"A cereja em calda Tesouro Real consiste em um produto alimentício processado, classificado tecnicamente na categoria de conservas vegetais. O item é composto por frutos selecionados, imersos em uma solução de calda açucarada que atua como meio de conservação para o produto."}'::jsonb,
       '{}'::jsonb,
       202, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 12/13 · etapa-5-catalogo-8-de-8.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 8 de 8
--
-- Carrega os produtos 204 a 232 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 232 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 204 a 232: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bala-de-doce-de-leite-400g', 'Bala de Doce de Leite 400g', 'Doces', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/bala-de-doce-de-leite-400g.webp',
       '{"id":"bala-de-doce-de-leite-400g","nome":"Bala de Doce de Leite 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bala-de-doce-de-leite-400g.webp","tipo":"unidade","preco":36,"descricao":"Com casquinha crocante por fora e cremosa por dentro, a Bala de Doce de Leite Puxa-Puxa é daquelas que fazem a gente voltar no tempo. Tem sabor de infância, de casa de vó, de mimo guardado na latinha da cozinha.\n\nFeita com somente leite e açúcar, ingredientes de qualidade, essa bala encanta logo na primeira mordida. E o mais curioso: ela matura com o tempo. Recém-feita, é cremosa e macia. Depois de alguns dias, fica mais firme e cristalizada por fora – e as duas versões são deliciosas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bala-de-doce-de-leite-400g.webp"},{"url":"/produtos/ola/bala-de-doce-de-leite-400g-2.webp"}]}'::jsonb,
       203, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-vimilk-lata-800g', 'Doce de Leite Vimilk Lata 800g', 'Doces', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-de-leite-vimilk-lata-800g.webp',
       '{"id":"doce-de-leite-vimilk-lata-800g","nome":"Doce de Leite Vimilk Lata 800g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-vimilk-lata-800g.webp","tipo":"unidade","preco":45,"descricao":"O Doce de Leite Vimilk é um produto tradicional e saboroso, fabricado com leite de qualidade e seguindo rigorosos processos de produção. Esse doce de leite possui uma textura cremosa e um sabor delicado, ideal para acompanhar pães, torradas, bolos e diversas sobremesas. Com um peso de 800g, o Doce de Leite Vimilk é perfeito para quem deseja uma opção de qualidade e sabor para suas receitas ou simplesmente para consumir puro."}'::jsonb,
       '{}'::jsonb,
       204, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-dom-pastoso-420g', 'Doce leite DOM pastoso 420g', 'Doces', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-leite-dom-pastoso-420g.webp',
       '{"id":"doce-leite-dom-pastoso-420g","nome":"Doce leite DOM pastoso 420g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-leite-dom-pastoso-420g.webp","tipo":"unidade","preco":45,"descricao":"Experimente o sabor autêntico da tradição mineira com o nosso doce de leite DOM! Feito com leite fresco, logo após a ordenha da manhã, esse doce é o resultado da combinação de ingredientes de alta qualidade, sem aditivos ou conservantes, que são cuidadosamente selecionados e processados em uma fazenda local na região do Campo das Vertentes. O doce de leite DOM é um produto artesanal, pasteurizado e com pouca adição de açúcar, o que resulta em um sabor suave, mas incrivelmente saboroso."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-dom-pastoso-420g.webp"},{"url":"/produtos/ola/doce-leite-dom-pastoso-420g-2.webp"}]}'::jsonb,
       205, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'fondant-de-leite-em-tablete500g', 'Fondant de Leite em Tablete/500g', 'Doces', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/fondant-de-leite-em-tablete500g.webp',
       '{"id":"fondant-de-leite-em-tablete500g","nome":"Fondant de Leite em Tablete/500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/fondant-de-leite-em-tablete500g.webp","tipo":"unidade","preco":25}'::jsonb,
       '{}'::jsonb,
       206, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-fazenda-generosa-500g', 'Doce leite Fazenda Generosa 500g', 'Doces', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/doce-leite-fazenda-generosa-500g.webp',
       '{"id":"doce-leite-fazenda-generosa-500g","nome":"Doce leite Fazenda Generosa 500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-leite-fazenda-generosa-500g.webp","tipo":"unidade","preco":38,"descricao":"O verdadeiro sabor do clássico doce de leite mineiro para deixar cafés da manhã, lanches e sobremesas ainda mais especiais. O Doce de Leite Tradicional Fazenda Generosa é produzido em Andrelândia, Minas Gerais, por uma marca que destaca sua tradição familiar desde 1945. Com apresentação cremosa e sabor característico, é uma opção versátil para consumir puro, passar no pão ou utilizar em diferentes receitas."}'::jsonb,
       '{}'::jsonb,
       207, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-cascao-500g', 'Goiabada Cascão 500g', 'Doces', 'unidade'::tipo_preco, 16::numeric, '/produtos/ola/goiabada-cascao-500g.webp',
       '{"id":"goiabada-cascao-500g","nome":"Goiabada Cascão 500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-cascao-500g.webp","tipo":"unidade","preco":16,"descricao":"feita na Serra da Canastra em Minas Gerais com ingredientes selecionados e cuidadosamente preparada para garantir o sabor único e autêntico da goiaba. Composto apenas de goiaba e uma pitada de açúcar, esse doce tradicional é a opção perfeita para quem busca uma experiência gastronômica autêntica e saudável.\né um produto artesanal, produzido com muito carinho e dedicação pelos produtores locais, o que garante uma qualidade superior e um sabor inigualável"}'::jsonb,
       '{}'::jsonb,
       208, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-cascao-1kg', 'Goiabada Cascão 1kg', 'Doces', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/goiabada-cascao-1kg.webp',
       '{"id":"goiabada-cascao-1kg","nome":"Goiabada Cascão 1kg","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-cascao-1kg.webp","tipo":"unidade","preco":32,"descricao":"feita na Serra da Canastra em Minas Gerais com ingredientes selecionados e cuidadosamente preparada para garantir o sabor único e autêntico da goiaba. Composto apenas de goiaba e uma pitada de açúcar, esse doce tradicional é a opção perfeita para quem busca uma experiência gastronômica autêntica e saudável.\né um produto artesanal, produzido com muito carinho e dedicação pelos produtores locais, o que garante uma qualidade superior e um sabor inigualável"}'::jsonb,
       '{}'::jsonb,
       209, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-tradicional-em-cubos', 'Doce De Leite Tradicional Em Cubos', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-de-leite-tradicional-em-cubos.webp',
       '{"id":"doce-de-leite-tradicional-em-cubos","nome":"Doce De Leite Tradicional Em Cubos","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-tradicional-em-cubos.webp","tipo":"unidade","preco":28,"descricao":"Nosso delicioso Doce de Leite Tropical está localizado na cidade de Alterosa - MG, situada ao sul do estado de Minas Gerais. Cada cubo desse doce é cuidadosamente produzido, garantindo a excelência e a qualidade que caracterizam essa especialidade. Feito de forma artesanal, esse doce de leite é elaborado com ingredientes selecionados e com todo o carinho que só um processo manual pode oferecer. Cada cubo é resultado de uma produção cuidadosa, proporcionando uma textura suave e um sabor marcante,"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-de-leite-tradicional-em-cubos.webp"},{"url":"/produtos/ola/doce-de-leite-tradicional-em-cubos-2.webp"}]}'::jsonb,
       210, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-em-pedacos-leite-cafe-em-cubos', 'Doce em pedaços leite café em cubos', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos.webp',
       '{"id":"doce-em-pedacos-leite-cafe-em-cubos","nome":"Doce em pedaços leite café em cubos","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos.webp","tipo":"unidade","preco":28,"descricao":"Nosso delicioso Doce de Leite Tropical está localizado na cidade de Alterosa - MG, situada ao sul do estado de Minas Gerais. Cada cubo desse doce é cuidadosamente produzido, garantindo a excelência e a qualidade que caracterizam essa especialidade. Feito de forma artesanal, esse doce de leite é elaborado com ingredientes selecionados e com todo o carinho que só um processo manual pode oferecer. Cada cubo é resultado de uma produção cuidadosa, proporcionando uma textura suave e um sabor marcante,"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos.webp"},{"url":"/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos-2.webp"}]}'::jsonb,
       211, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-pedacos-leite-nozes-cubos', 'Doce pedaços leite nozes cubos', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-pedacos-leite-nozes-cubos.webp',
       '{"id":"doce-pedacos-leite-nozes-cubos","nome":"Doce pedaços leite nozes cubos","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-pedacos-leite-nozes-cubos.webp","tipo":"unidade","preco":28,"descricao":"Nosso delicioso Doce de Leite Tropical está localizado na cidade de Alterosa - MG, Cada cubo desse doce é cuidadosamente produzido, garantindo a excelência e a qualidade que caracterizam essa especialidade. Feito de forma artesanal, esse doce de leite é elaborado com ingredientes selecionados e com todo o carinho que só um processo manual pode oferecer. Cada cubo é resultado de uma produção cuidadosa, proporcionando uma textura suave com sabor nozes"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-pedacos-leite-nozes-cubos.webp"},{"url":"/produtos/ola/doce-pedacos-leite-nozes-cubos-2.webp"}]}'::jsonb,
       212, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bala-na-palha-tradicional-250g-e4cl', 'Bala na Palha tradicional 250g', 'Doces', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/bala-na-palha-tradicional-250g-e4cl.webp',
       '{"id":"bala-na-palha-tradicional-250g-e4cl","nome":"Bala na Palha tradicional 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bala-na-palha-tradicional-250g-e4cl.webp","tipo":"unidade","preco":25,"descricao":"com aproximadamente 25 und.\nDescubra a deliciosa Bala na palha Pingo de Leite uma iguaria tradicional que traz toda a riqueza da culinária mineira e de outras regiões do Brasil para a sua mesa. Feita com amor e carinho, essa bala é uma verdadeira viagem no tempo, repleta de sabor e nostalgia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bala-na-palha-tradicional-250g-e4cl.webp"},{"url":"/produtos/ola/bala-na-palha-tradicional-250g-e4cl-2.webp"}]}'::jsonb,
       213, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bala-na-palha-cafe-250g-ooxa', 'Bala na Palha café 250g', 'Doces', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/bala-na-palha-cafe-250g-ooxa.webp',
       '{"id":"bala-na-palha-cafe-250g-ooxa","nome":"Bala na Palha café 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bala-na-palha-cafe-250g-ooxa.webp","tipo":"unidade","preco":25,"descricao":"com aproximadamente 25 und.\nDescubra a deliciosa Bala na palha Pingo de Leite uma iguaria tradicional que traz toda a riqueza da culinária mineira e de outras regiões do Brasil para a sua mesa. Feita com amor e carinho, essa bala é uma verdadeira viagem no tempo, repleta de sabor e nostalgia.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bala-na-palha-cafe-250g-ooxa.webp"},{"url":"/produtos/ola/bala-na-palha-cafe-250g-ooxa-2.webp"}]}'::jsonb,
       214, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-cremoso-300g', 'Mel Cremoso 300g', 'Mel', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/mel-cremoso-300g.webp',
       '{"id":"mel-cremoso-300g","nome":"Mel Cremoso 300g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-cremoso-300g.webp","tipo":"unidade","preco":54,"descricao":"Um mel extremamente raro, único no Brasil, de textura cremosa (não cristalizada), atingida através de um tratamento térmico que o deixa com uma consistência mais firme.\nÓtimo sobre queijos, pois sua textura impede que ele escorra, mantendo o mel inteiramente sobre a fatia, com o dulçor característico, mas muito bem equilibrado com notas levemente cítricas e florais. Perfeito com queijos de mofo azul, como Gorgonzola, ou mesmo com queijos Brie e Camembert"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/mel-cremoso-300g.webp"},{"url":"/produtos/ola/mel-cremoso-300g-2.webp"}]}'::jsonb,
       215, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'favo-de-mel-500g', 'Favo de Mel 500g', 'Mel', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/favo-de-mel-500g.webp',
       '{"id":"favo-de-mel-500g","nome":"Favo de Mel 500g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/favo-de-mel-500g.webp","tipo":"unidade","preco":50,"descricao":"O Favo de Mel é um produto produzido pelas abelhas a partir do néctar das flores e é considerado um dos alimentos mais nutritivos e saudáveis que existem. Além de ser rico em vitaminas, minerais e antioxidantes, o Favo de Mel é também uma fonte natural de energia, que ajuda a manter o corpo saudável e equilibrado.\n\nCom uma textura única e um sabor doce e suave, o Favo de Mel é ideal para ser consumido puro, como sobremesa ou como ingrediente em receitas culinárias."}'::jsonb,
       '{}'::jsonb,
       216, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pote-de-mel-silvestre-800g', 'Pote de Mel Silvestre. 800g', 'Mel', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/pote-de-mel-silvestre-800g.webp',
       '{"id":"pote-de-mel-silvestre-800g","nome":"Pote de Mel Silvestre. 800g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/pote-de-mel-silvestre-800g.webp","tipo":"unidade","preco":54,"descricao":"O mel é produzidos pelas abelhas a partir do néctar recolhido de flores e processado pelas enzimas desses insetos, sendo armazenado em favos em suas colmeias para servir-lhes de alimento. É o único produto doce que contém proteínas e diversos sais minerais e vitaminas essenciais à nossa saúde. Além do alto valor energético, possui conhecidas propriedades medicinais, sendo um alimento de reconhecida ação antibacteriana.\n\nProduzido com carinho na região da Canastra!"}'::jsonb,
       '{}'::jsonb,
       217, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-mel-florad-reserva-imperador-500g', 'Mel Mel Florad Reserva Imperador 500g', 'Mel', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/mel-mel-florad-reserva-imperador-500g.webp',
       '{"id":"mel-mel-florad-reserva-imperador-500g","nome":"Mel Mel Florad Reserva Imperador 500g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-mel-florad-reserva-imperador-500g.webp","tipo":"unidade","preco":48,"descricao":"Mel Florada Silvestre Reserva do Imperador – 500g\nO mel florada silvestre Reserva do Imperador é um produto artesanal de alta qualidade, produzido na cidade de Capitólio (MG), região conhecida por sua rica biodiversidade e flora variada. Extraído diretamente do apiário, esse mel é resultado do néctar coletado de diversas flores silvestres, o que garante um perfil sensorial único, com sabor marcante, aroma complexo e coloração que varia conforme a florada."}'::jsonb,
       '{}'::jsonb,
       218, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bisnaga-de-mel-silvestre-500g', 'Bisnaga de Mel Silvestre 500g', 'Mel', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/bisnaga-de-mel-silvestre-500g.webp',
       '{"id":"bisnaga-de-mel-silvestre-500g","nome":"Bisnaga de Mel Silvestre 500g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/bisnaga-de-mel-silvestre-500g.webp","tipo":"unidade","preco":38,"descricao":"O mel é produzidos pelas abelhas a partir do néctar recolhido de flores e processado pelas enzimas desses insetos, sendo armazenado em favos em suas colmeias para servir-lhes de alimento. É o único produto doce que contém proteínas e diversos sais minerais e vitaminas essenciais à nossa saúde. Além do alto valor energético, possui conhecidas propriedades medicinais, sendo um alimento de reconhecida ação antibacteriana.\n\nProduzido com carinho na região da Canastra!"}'::jsonb,
       '{}'::jsonb,
       219, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-mel-florad-reserva-imperador-280', 'Mel Mel Florad Reserva Imperador 280', 'Mel', 'unidade'::tipo_preco, 26::numeric, '/produtos/ola/mel-mel-florad-reserva-imperador-280.webp',
       '{"id":"mel-mel-florad-reserva-imperador-280","nome":"Mel Mel Florad Reserva Imperador 280","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-mel-florad-reserva-imperador-280.webp","tipo":"unidade","preco":26,"descricao":"Mel Florada Silvestre Reserva do Imperador – 280g\nO mel florada silvestre Reserva do Imperador é um produto artesanal de alta qualidade, produzido na cidade de Capitólio (MG), região conhecida por sua rica biodiversidade e flora variada. Extraído diretamente do apiário, esse mel é resultado do néctar coletado de diversas flores silvestres, o que garante um perfil sensorial único, com sabor marcante, aroma complexo e coloração que varia conforme a florada."}'::jsonb,
       '{}'::jsonb,
       220, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-favo-apiario-santa-rita-250g', 'Mel favo Apiário Santa Rita 250g', 'Mel', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/mel-favo-apiario-santa-rita-250g.webp',
       '{"id":"mel-favo-apiario-santa-rita-250g","nome":"Mel favo Apiário Santa Rita 250g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-favo-apiario-santa-rita-250g.webp","tipo":"unidade","preco":28,"descricao":"mel silvestre puro, extraído de floradas nativas da Serra da Canatra como assa-peixe, cipó-uva e aroeira.\nA marca conquistou prêmios importantes de qualidade no setor apícola, incluindo o título de melhor mel da Serra da Canastra e do Sudeste Mineiro em 2025. Além disso, conta com certificação do Instituto Mineiro de Agropecuária (IMA)\ncristalização. Isso não significa que o mel estragou ou tem adição de açúcar, mas sim que ele é puro e reagiu às variações de temperatura"}'::jsonb,
       '{}'::jsonb,
       221, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'serra-do-alvelhe', 'SERRA DO ALVELHE', 'Queijo de ovelha', 'unidade'::tipo_preco, 64::numeric, '/produtos/ola/serra-do-alvelhe.webp',
       '{"id":"serra-do-alvelhe","nome":"SERRA DO ALVELHE","categoria":"Queijo de ovelha","icone":"nutrition","img":"/produtos/ola/serra-do-alvelhe.webp","tipo":"unidade","preco":64,"descricao":"Queijo Serra Alvelhe é queijo produzido por leite de ovelha e cabra\namanteigado, curado, com pasta mole de cor branca e casca maleável e de cor amarelada. Sua fabricação é realizada pontualmente ao longo do ano, sendo por isso considerados edições limitadas e numeradas. Pequenas peças individuais embaladas à vácuo. Acompanha uma linda e delicada cestinha de palha como embalagem. Possui selo de inspeção SIF."}'::jsonb,
       '{}'::jsonb,
       222, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-de-ovelha-com-mofo-branco', 'Queijo de Ovelha com Mofo Branco', 'Queijo de ovelha', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/queijo-de-ovelha-com-mofo-branco.webp',
       '{"id":"queijo-de-ovelha-com-mofo-branco","nome":"Queijo de Ovelha com Mofo Branco","categoria":"Queijo de ovelha","icone":"nutrition","img":"/produtos/ola/queijo-de-ovelha-com-mofo-branco.webp","tipo":"unidade","preco":44,"descricao":"Produzido pelo Laticínio Alvorada, em Soledade de Minas (MG), este queijo artesanal é elaborado com leite pasteurizado de ovelha e pertence à tradicional família dos queijos de massa mole com casca florida. Maturado por 21 dias, desenvolve uma textura extremamente cremosa e um perfil sensorial elegante, no qual a riqueza natural do leite de ovelha encontra o delicado trabalho dos mofos brancos.\nSeu paladar combina notas lácteas e amanteigadas, delicados aromas fermentados e um leve dulçor natur","esgotado":true}'::jsonb,
       '{"variantes":[{"id":"queijo-de-ovelha-com-mofo-branco-v1","nome":"210 g","preco":44},{"id":"queijo-de-ovelha-com-mofo-branco-v2","nome":"260 g","preco":54}]}'::jsonb,
       223, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-biquinho-pote-430g', 'Pimenta biquinho pote 430g', 'Pimentas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pimenta-biquinho-pote-430g.webp',
       '{"id":"pimenta-biquinho-pote-430g","nome":"Pimenta biquinho pote 430g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-biquinho-pote-430g.webp","tipo":"unidade","preco":30,"descricao":"peso drenado 230g\npeso líquido 430g\nA Pimenta Biquinho é conhecida por seu sabor suave e levemente adocicado, com baixa ardência.\nÉ ideal para ser consumida como aperitivo, em saladas, ou para acompanhar pratos principais, adicionando um toque de sabor e cor."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pimenta-biquinho-pote-430g.webp"},{"url":"/produtos/ola/pimenta-biquinho-pote-430g-2.webp"}]}'::jsonb,
       224, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-bode-vermelha-430g', 'Pimenta Bode Vermelha 430g', 'Pimentas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pimenta-bode-vermelha-430g.webp',
       '{"id":"pimenta-bode-vermelha-430g","nome":"Pimenta Bode Vermelha 430g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-bode-vermelha-430g.webp","tipo":"unidade","preco":30,"descricao":"peso drenado 230g\npeso líquido 430g\nA pimenta bode vermelha é uma variedade brasileira da espécie Capsicum chinense, conhecida por seu sabor marcante e picância moderada a alta, ideal para molhos, conservas e temperos.\nÉ especialmente popular na culinária do Centro-Oeste e Nordeste do Brasil, usada em pratos como galinhada, feijoada e tutu de feijão."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pimenta-bode-vermelha-430g.webp"},{"url":"/produtos/ola/pimenta-bode-vermelha-430g-2.webp"}]}'::jsonb,
       225, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-malagueta-vermelha-430g', 'Pimenta Malagueta Vermelha 430g', 'Pimentas', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/pimenta-malagueta-vermelha-430g.webp',
       '{"id":"pimenta-malagueta-vermelha-430g","nome":"Pimenta Malagueta Vermelha 430g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-malagueta-vermelha-430g.webp","tipo":"unidade","preco":35,"descricao":"Peso Drenado 230g\nPeso Líquido 430g\n Pimenta malagueta é uma variedade de pimenta (Capsicum frutescens) muito popular no Brasil, conhecida por seu alto nível de ardência\nÉ rica em vitaminas A, E e C, que possuem propriedades antioxidantes e auxiliam no fortalecimento do sistema imunológico"}'::jsonb,
       '{}'::jsonb,
       226, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-dedo-de-moca-400g', 'Pimenta Dedo de Moça 400g', 'Pimentas', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/pimenta-dedo-de-moca-400g.webp',
       '{"id":"pimenta-dedo-de-moca-400g","nome":"Pimenta Dedo de Moça 400g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-dedo-de-moca-400g.webp","tipo":"unidade","preco":32,"descricao":"Peso drenado 150g\nPeso líquido 400g\nÉ uma das pimentas mais populares na culinária brasileira, conhecida por seu sabor frutado e picância moderada. Ela é usada em molhos, pratos com frutos do mar, carnes e saladas.\nBenefícios: A pimenta Dedo de Moça contém capsaicina, que é responsável pela ardência e tem propriedades anti-inflamatórias e antioxidantes. Ela também é fonte de vitaminas A, C e E, e pode contribuir para a saúde cardiovascular."}'::jsonb,
       '{}'::jsonb,
       227, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-mista-300g', 'Pimenta Mista 300g', 'Pimentas', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/pimenta-mista-300g.webp',
       '{"id":"pimenta-mista-300g","nome":"Pimenta Mista 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-mista-300g.webp","tipo":"unidade","preco":34,"descricao":"Peso Líquido 300g\nPeso drenado 180g\n: Pimenta Malagueta, Pimenta Biquinho, Pimenta Bodinho."}'::jsonb,
       '{}'::jsonb,
       228, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-habanero-300g', 'Pimenta Habanero 300g', 'Pimentas', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/pimenta-habanero-300g.webp',
       '{"id":"pimenta-habanero-300g","nome":"Pimenta Habanero 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-habanero-300g.webp","tipo":"unidade","preco":24,"descricao":"Peso Líquido 300g\nPeso drenado 110g\n pimenta Habanero, da marca \"Foguin do Chicão\". A pimenta Habanero é conhecida por ser uma das mais picantes do mundo, com um sabor frutado e aroma marcante"}'::jsonb,
       '{}'::jsonb,
       229, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-cumari-verde-300g', 'Pimenta Cumari Verde 300g', 'Pimentas', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/pimenta-cumari-verde-300g.webp',
       '{"id":"pimenta-cumari-verde-300g","nome":"Pimenta Cumari Verde 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-cumari-verde-300g.webp","tipo":"unidade","preco":32,"descricao":"Peso líquido 300g\nPesos drenado 180g\nA pimenta cumari é uma variedade nativa do Brasil, valorizada pelo seu sabor frutado e ardência moderada."}'::jsonb,
       '{}'::jsonb,
       230, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-cumari-vermelha-300g', 'Pimenta Cumari Vermelha 300g', 'Pimentas', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/pimenta-cumari-vermelha-300g.webp',
       '{"id":"pimenta-cumari-vermelha-300g","nome":"Pimenta Cumari Vermelha 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-cumari-vermelha-300g.webp","tipo":"unidade","preco":32,"descricao":"Peso líquido 300g\nPesos drenado 180g\nA pimenta cumari é uma variedade nativa do Brasil, valorizada pelo seu sabor frutado e ardência moderada."}'::jsonb,
       '{}'::jsonb,
       231, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;


-- ############################################################
-- 13/13 · etapa-6-fechamento.sql
-- ############################################################
-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 6 de 6: fechamento do catálogo
--
-- Confere se os 232 produtos entraram, grava a ordem das categorias, refaz a
-- cópia de reserva e marca o catálogo como carregado. Depois disto, rodar as
-- partes do catálogo de novo não muda nada — o que você editar no painel fica.
-- Precisa das 8 partes da etapa 5.
-- Resultado esperado: "Catálogo completo e fechado", com produtos_no_catalogo = 232.
-- Se aparecer "FALTAM PRODUTOS", rode as partes que ficaram para trás e esta de novo.
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- 1) Abre o fechamento — só se os 232 produtos estão no catálogo e ele ainda
--    não foi fechado.
with esperado (app_id) as (values
  ('cafe-gourmet-torrado-e-moido-250g'), ('queijo-figueira-fazenda-atalaia'), ('queijo-emmental-fracionado'), ('kit-3-sabores-com-cafe-400g'),
  ('goiabada-e-marrom-glace-em-lata-jugu'), ('queijo-coalho-430g'), ('queijo-coalho-possamai-ate-590gcopy'), ('queijo-esmeralda-peso-aprox-430g'),
  ('queijo-tetra-c-parmesao-capa-preta-muny'), ('queijo-tetra'), ('kit-provolone-s-lombo-defumado'), ('queijo-reino-cuia'),
  ('gouda-vila-caipira-aprox-370g'), ('meia-cura-defumado-com-mel-calamel'), ('pimentinha-peso-aprox-290'), ('reino-coracaopeso-aprox380g'),
  ('palito-temperado'), ('palito-puro'), ('bolinha-defumada-temperada'), ('bolinha-defumada'),
  ('tranca-defumada'), ('provolone-defumado'), ('palito-temperado-sagrado-queijo'), ('palito-puro-sagrado-queijo'),
  ('grana-padano-granparma'), ('provolone-defumado-sagrado-queijo'), ('tranca-c-tomate-seco-e-ervas-finas'), ('tranca-c-alho-ervas-sagrado-queijo'),
  ('queijo-a-tal-chica-tipo-gouda-550g'), ('kit-3-sabores-com-ao-vinho-400g'), ('escondidinho-de-carne-de-sol-600g'), ('lasanha-de-frango-500g-zg3w'),
  ('lasanha-de-carne-500g'), ('catado-de-aratu'), ('quibe-para-airfryer-500g'), ('pizza-calabresa-c-limao-siciliano'),
  ('pizza-carne-do-sol-com-banana-terra'), ('pizza-frango-com-gorgonzola'), ('pizza-peito-de-peru-com-alho-poro'), ('caipim-camarao-com-cream-cheese-va8a'),
  ('caipim-file-mignon-molho-gorgonzola-xk9o'), ('caldo-carne-do-sol-com-aipim-500g'), ('creme-de-cabotia-com-gengibre-500g'), ('queijo-jordao-pasta-mole-0300g'),
  ('torradas-super-finas-44g'), ('palitos-crocantes-grissini-90g'), ('canudinhos-200g-de-35-a-40-unid'), ('risoto-pomodori-200g'),
  ('risoto-cogumelos-200g'), ('tostata-de-tomate-seco-180g'), ('provolone-desidratado-puro'), ('provolone-desidratado-c-goiabada'),
  ('provolone-desidratado-gouda'), ('provolone-desidratado-reino'), ('pururuca-sabor-pim120g'), ('pururuca-tradicional-120g'),
  ('pururuca-limao-l-120g'), ('burrata-de-vaca'), ('manteiga-artesanal-real'), ('manteiga-artesanal-patricia-500g'),
  ('manteiga-garrafa-500ml'), ('manteiga-premiada-generosa-500g'), ('pate-de-gorgonzola-220g'), ('fondue-queijo-400g-hz78'),
  ('pate-de-gorgonzola-c-damasco-220g'), ('recheado-c-requeijao-vertente-350g'), ('metade-recheado-damasco-e-avela'), ('metade-recheado-c-carne-seca'),
  ('creme-de-gorgonzola-bisnaga-90g'), ('creme-de-brie-bisnaga-90g'), ('guanciale-fracionado-270g'), ('salame-italiano-redinha'),
  ('salame-de-frango-def-provolone'), ('salame-nobre-defumado-c-biquinho'), ('salame-italiano-fatiado-100g'), ('linguica-de-cordeiro-apimentada-300g'),
  ('linguica-de-costela-apimentada-300g'), ('torresmao-premium-1kg'), ('kit-fatiado-450g'), ('torresmo-de-rolo-defumado-500g'),
  ('linguica-frango-dfumo-da-serra-500g'), ('costela-suina-defumada-500g'), ('bacon-panceta-defumada-250g'), ('linguica-pernil-tradicional'),
  ('geleia-mexerica-do-rancho-280g'), ('geleia-abacaxi-com-pimenta-280g'), ('geleia-pimenta-defumada-280g'), ('mini-geleia-deli-chat-40g'),
  ('geleia-pimenta-abacaxi-vermont'), ('geleia-frutas-vermelhas-vermont'), ('geleia-de-cebola-vermont'), ('geleia-de-amora-vermont'),
  ('geleia-pimenta-c-cereja-uai'), ('geleia-pimenta-c-maracuja-uai'), ('geleia-pimenta-c-damasco-uai'), ('geleia-pimenta-c-amora-uai'),
  ('geleia-pimenta-c-morango-uai'), ('geleia-pimenta-c-abacaxi-uai'), ('geleia-pimenta-extra-forte-uai'), ('molho-agr-pimenta-e-alho-carameliza'),
  ('molho-agridoce-pimenta-defumada'), ('geleia-pimenta-c-frutas-ver'), ('queijo-minas-frescal-potinho'), ('requeijao-manteiga-com-raspa'),
  ('queijo-tradicional-lininho'), ('minas-padrao-puro-leite'), ('queijo-minas-padrao-ze-luiz'), ('queijo-colonial-peso-aprox600g'),
  ('cabacinha-tradicional-400g'), ('queijo-manteiga'), ('cabacinha-com-goiabada-aprox-400g'), ('cabacinha-temperada-400g'),
  ('queijo-minas-padrao'), ('ricota-fresca-peso-aprox500g'), ('ricota-fresca-defumada-500g'), ('ricota-fresca-temperada-500g'),
  ('minas-frescal-potinho-prox-450g'), ('minas-frescal-puropeso-aprox500g'), ('minas-frescal-temppeso-aprox500g'), ('requeijao-barra-puro-leite'),
  ('requeijao-barra-c-raspa-do-tacho'), ('creme-de-ricota-bom-da-fazenda'), ('requeijao-cremoso-400g'), ('creme-de-ricota-sabor-peito-de-peru'),
  ('queijo-minas-fresco-do-serro'), ('cream-cheese-200g'), ('canastra-capao-grande-peso-980g'), ('lqueijo-feta-130g'),
  ('queijo-carota-190g'), ('boursin-cabra-tradicional'), ('boursin-cabra-pimenta'), ('boursin-cabra-ervas-finas'),
  ('lendario-meia-cura-fazgenerosa'), ('queijo-fazenda-do-padre-360g'), ('meia-cura-peso-aprox-790g'), ('minas-meia-cura-aprox-400g'),
  ('cremosinho-de-bufala-500g'), ('doce-de-leite-de-bufala-ynah'), ('doce-de-leite-de-bufala-zero-acucar'), ('parmesao-tradicional-500g'),
  ('parmesao-defumado-metade'), ('queijo-quincas-terroir-370g'), ('grana-padano-granparma-210g'), ('goa-120-dias'),
  ('queijo-goa-9-peso-aprox-520g'), ('canastra-capao-grande-peso-900g'), ('canastra-capao-grande-frac-450g'), ('queijo-tradicional-lininho-zero-lact'),
  ('minas-padrao-zero-lactose-550g'), ('mussarela-zero-lactose-500g'), ('minas-padrao-zero-lactose-400g'), ('doce-de-leite-zero-lactose-400g'),
  ('meia-cura-zero-lactose-aprox-400g'), ('provolone-desidratado-zero-lactose'), ('requeijao-cremoso-zero-lactose'), ('manteiga-com-sal-zero-lactose-200g'),
  ('doce-leite-vicosa-zero-zero-400g'), ('goiabada-zelia-sem-adicao-de-acucar'), ('geleia-damasco-c-laranja-zero-acucar'), ('geleia-de-goiaba-zero-acucar'),
  ('doce-de-leite-zero-acucar-210g'), ('doce-leite-zero-adicao-acuc'), ('bananada-zelia-s-adicao-acucar-250g'), ('doce-leite-c-ameixa-zero-acucar-210'),
  ('geleia-de-goiaba-zero-acucar-200g'), ('geleia-amora-zero-adicao-acucar-200g'), ('geleia-morango-zero-adicao-acucar'), ('geleia-de-uva-220g'),
  ('pao-de-queijo-canastra-1kg'), ('pao-queijo-recheado-requeijao500g'), ('pao-queijo-empanado-parmesao'), ('biscoito-chipa-3-queijos-800g'),
  ('pao-queijo-gourmet-xodo-1kg'), ('pao-queijo-recheado-requeijao-xodo-1kg'), ('biscoito-3-queijos-xodo-1kg'), ('pao-queijotradicional-xodo-1kg'),
  ('tomate-seco-do-rancho-220g'), ('antepasto-de-bacalhau'), ('antepasto-abacaxi-do-rancho-210g'), ('molho-pesto-do-rancho-200g'),
  ('sardella-premium-lapetisse-220g'), ('melado-de-cana-420g'), ('antepasto-de-cogumelos-200g-vegano'), ('cebolinha-com-biquinho-300g'),
  ('tapenade-azeitonas-pretas-210g'), ('antepasto-berinjela-200g'), ('figo-ramy-carameli-conhaque-frances'), ('figo-lata-ramy-caramelizado-500g'),
  ('doce-leite-com-amendoim-270g'), ('goiabada-zelia-cremosa-400g'), ('goiabada-zelia-300g'), ('bananada-zelia-barra-250g'),
  ('goiabada-cascao-zelia-500grs'), ('goiabada-zelia-light-250g'), ('mangada-zelia-cremosa-400g'), ('figo-em-calda'),
  ('doce-de-leite-tradicional-rocca-400g'), ('doce-de-leite-cavela-rocca-400g'), ('doce-de-leite-c-pistache-rocca-400g'), ('doce-de-leite-c-cacau-rocca-400g'),
  ('doce-de-leite-c-cafe-rocca-400g'), ('doce-de-leite-vicosa-400g'), ('cerejas-em-caldas-375g'), ('bala-de-doce-de-leite-400g'),
  ('doce-de-leite-vimilk-lata-800g'), ('doce-leite-dom-pastoso-420g'), ('fondant-de-leite-em-tablete500g'), ('doce-leite-fazenda-generosa-500g'),
  ('goiabada-cascao-500g'), ('goiabada-cascao-1kg'), ('doce-de-leite-tradicional-em-cubos'), ('doce-em-pedacos-leite-cafe-em-cubos'),
  ('doce-pedacos-leite-nozes-cubos'), ('bala-na-palha-tradicional-250g-e4cl'), ('bala-na-palha-cafe-250g-ooxa'), ('mel-cremoso-300g'),
  ('favo-de-mel-500g'), ('pote-de-mel-silvestre-800g'), ('mel-mel-florad-reserva-imperador-500g'), ('bisnaga-de-mel-silvestre-500g'),
  ('mel-mel-florad-reserva-imperador-280'), ('mel-favo-apiario-santa-rita-250g'), ('serra-do-alvelhe'), ('queijo-de-ovelha-com-mofo-branco'),
  ('pimenta-biquinho-pote-430g'), ('pimenta-bode-vermelha-430g'), ('pimenta-malagueta-vermelha-430g'), ('pimenta-dedo-de-moca-400g'),
  ('pimenta-mista-300g'), ('pimenta-habanero-300g'), ('pimenta-cumari-verde-300g'), ('pimenta-cumari-vermelha-300g')
)
insert into config_app (id, dados)
select 'carga-catalogo',
       jsonb_build_object('estado', 'fechando', 'coletadoEm', '2026-12-12', 'produtos', 232, 'em', now())
 where not exists (
         select 1 from esperado e
          where not exists (select 1 from produtos p where p.app_id = e.app_id))
on conflict (id) do nothing;

-- 2) Ordem das categorias na loja (a do cardápio) — só neste fechamento.
insert into config_app (id, dados)
select 'principal', jsonb_build_object('categorias', '["Café gourmet","Novidades","Promoção","Coalho","Tábua de frios","Congelados","Queijo casca florida","Desidratados, grissini e risoto","Trufados, patês e manteigas","Charcutaria e defumados","Geleias","Queijos para o dia a dia","Queijo Canastra","Queijo de cabra","Queijo meia cura","Queijo de búfala","Parmesão","Zero lactose","Zero açúcar e zero lactose","Zero açúcar","Pão de queijo","Molhos e antepastos","Doces","Mel","Queijo de ovelha","Pimentas"]'::jsonb)
 where exists (select 1 from config_app where id = 'carga-catalogo' and dados->>'estado' = 'fechando')
on conflict (id) do update
   set dados = jsonb_set(coalesce(config_app.dados, '{}'::jsonb), '{categorias}', excluded.dados->'categorias'),
       atualizado_em = now();

-- 3) Cópia de reserva em JSON (a mesma que o painel refaz a cada salvamento):
--    assim uma cópia antiga nunca volta por engano.
insert into catalogo_app (id, produtos, cfg, atualizado_em)
select 'principal',
       jsonb_agg(dados order by ordem),
       coalesce(jsonb_object_agg(app_id, coalesce(cfg, '{}'::jsonb)), '{}'::jsonb),
       now()
  from produtos
 where app_id is not null
   and exists (select 1 from config_app where id = 'carga-catalogo' and dados->>'estado' = 'fechando')
having count(*) > 0
on conflict (id) do update
   set produtos = excluded.produtos, cfg = excluded.cfg, atualizado_em = excluded.atualizado_em;

-- 4) Fecha: a partir daqui as partes do catálogo não mudam mais nada.
update config_app
   set dados = dados || jsonb_build_object('estado', 'concluida'), atualizado_em = now()
 where id = 'carga-catalogo' and dados->>'estado' = 'fechando';

-- Resultado.
select case when exists (select 1 from config_app where id = 'carga-catalogo')
            then 'Catálogo completo e fechado'
            else 'FALTAM PRODUTOS: rode as partes da etapa 5 que ficaram para trás e depois esta etapa de novo'
       end as resultado,
       count(*) filter (where app_id is not null) as produtos_no_catalogo,
       count(*) filter (where app_id is not null and (dados->>'esgotado')::boolean) as esgotados,
       count(distinct categoria) filter (where app_id is not null) as categorias
  from produtos;
