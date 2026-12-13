alter table produtos add column if not exists app_id  text;
create unique index if not exists idx_produtos_app_id_unico on produtos (app_id);
alter table produtos add column if not exists dados   jsonb;
alter table produtos add column if not exists cfg     jsonb;
alter table produtos add column if not exists ordem   integer not null default 0;

alter table pedidos add column if not exists historico    jsonb not null default '[]'::jsonb;
alter table pedidos add column if not exists pago_status   text  not null default 'pendente'; -- pendente|pago|parcial
alter table pedidos add column if not exists valor_pago    numeric(10,2) not null default 0;
alter table pedidos add column if not exists observacao    text;

select 'etapa 2 concluída' as resultado,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'produtos'
           and column_name in ('app_id', 'dados', 'cfg', 'ordem')) as colunas_do_catalogo,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'pedidos'
           and column_name in ('historico', 'pago_status', 'valor_pago', 'observacao')) as colunas_dos_pedidos;
