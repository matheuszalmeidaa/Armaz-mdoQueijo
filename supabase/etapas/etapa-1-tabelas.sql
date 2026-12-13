create extension if not exists "pgcrypto";

create table if not exists lojas (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  aberta       boolean not null default true,   -- aberta AGORA (operacional)
  ativa        boolean not null default true,    -- soft delete (loja arquivada)
  arquivada_em timestamptz,
  criado_em    timestamptz not null default now()
);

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
  pesos_sugeridos integer[] not null default '{200,300,400,500}',
  foto_url       text,
  video_url      text,                       -- vídeo do produto (URL)
  vinculado_id   uuid references produtos(id) on delete set null, -- "Vai bem com"
  ativo          boolean not null default true, -- soft delete
  arquivado_em   timestamptz,
  criado_em      timestamptz not null default now()
);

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

create table if not exists faixas_preco (
  id           uuid primary key default gen_random_uuid(),
  produto_id   uuid not null references produtos(id) on delete cascade,
  peso_min_g   integer not null,             -- vale a partir deste peso
  preco_por_kg numeric(10,2) not null,
  unique (produto_id, peso_min_g)
);
create index if not exists idx_faixas_produto on faixas_preco (produto_id, peso_min_g);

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
  peso_estimado_g integer,                  -- preset escolhido no pedido
  peso_real_g     integer,                  -- pesado ao cortar/embalar (PDV/expedição)
  preco_unit     numeric(10,2) not null,    -- preço/un OU preço/kg congelado na venda
  subtotal       numeric(10,2) not null
);
create index if not exists idx_itens_venda on itens_venda (venda_id);
create index if not exists idx_itens_produto on itens_venda (produto_id);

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

create table if not exists config_app (
  id            text primary key default 'principal',
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table config_app enable row level security;

create table if not exists catalogo_app (
  id            text primary key default 'principal',
  produtos      jsonb not null default '[]'::jsonb,
  cfg           jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table catalogo_app enable row level security;

create table if not exists estoque_app (
  id            text primary key default 'principal',
  saldos        jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table estoque_app enable row level security;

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

create or replace view estoque_atual as
select
  l.produto_id,
  l.loja_id,
  sum(l.quantidade) as saldo,
  min(l.validade) filter (where l.quantidade > 0) as proxima_validade
from lotes l
group by l.produto_id, l.loja_id;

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

select 'etapa 1 concluída' as resultado,
       (select count(*) from pg_tables where schemaname = 'public') as tabelas;
