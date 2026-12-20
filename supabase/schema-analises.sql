-- Análises da loja: a jornada do cliente, medida de forma anônima.
--
-- Cada aparelho recebe um código aleatório (visitante). Os eventos guardam o
-- que foi visto e posto no carrinho — nunca nome, telefone ou endereço. O
-- pedido guarda o código do visitante: é assim que o painel sabe se um
-- carrinho abandonado é de alguém que já comprou.
--
-- Só as rotas do servidor (service_role) leem e gravam: RLS ligado, sem
-- nenhuma permissão para a chave pública.

create table if not exists eventos (
  id        bigint generated always as identity primary key,
  em        timestamptz not null default now(),
  visitante text not null,            -- código aleatório do aparelho
  sessao    text not null,            -- uma visita (nova depois de 30 min parado)
  tipo      text not null,            -- visita, ver_produto, busca, add, tira, carrinho, etapa, oferta, pedido, erro
  produto   text,                     -- id do produto no catálogo
  origem    text,                     -- de onde veio (vitrine, produto, combina-oferta, anúncio…)
  etapa     text,                     -- carrinho, identificacao, endereco, revisao
  valor     numeric(10,2),
  qtd       numeric(10,3),
  ms        integer,
  texto     text,                     -- termo buscado ou mensagem de erro (curto)
  dados     jsonb,                    -- retrato do carrinho, par do combina…
  equipe    boolean not null default false  -- aparelho de quem está logado no painel
);
create index if not exists idx_eventos_em on eventos (em);
create index if not exists idx_eventos_sessao on eventos (sessao, em);
create index if not exists idx_eventos_visitante on eventos (visitante, em);
create index if not exists idx_eventos_tipo_em on eventos (tipo, em);
alter table eventos enable row level security;
revoke all on table eventos from public, anon, authenticated;

alter table pedidos add column if not exists visitante text;
alter table pedidos add column if not exists sessao    text;
create index if not exists idx_pedidos_visitante on pedidos (visitante) where visitante is not null;

-- Resumo de um período, pronto para a tela Admin → Análises.
create or replace function analise_loja(p_de timestamptz, p_ate timestamptz, p_equipe boolean default false)
returns jsonb
language sql
stable
set search_path = public
as $fn$
with
ev as (
  select * from eventos
   where em >= p_de and em < p_ate and (p_equipe or not equipe)
),
ses as (
  select sessao,
         min(visitante) as visitante,
         min(em) as inicio,
         max(em) as fim,
         bool_or(tipo = 'ver_produto') as viu_produto,
         bool_or(tipo = 'add') as adicionou,
         bool_or(tipo = 'etapa' and etapa = 'carrinho') as e_carrinho,
         bool_or(tipo = 'etapa' and etapa = 'identificacao') as e_identificacao,
         bool_or(tipo = 'etapa' and etapa = 'endereco') as e_endereco,
         bool_or(tipo = 'etapa' and etapa = 'revisao') as e_revisao,
         bool_or(tipo = 'pedido') as pediu,
         count(*) filter (where tipo = 'add') as adds,
         min(em) filter (where tipo = 'add') as primeiro_add,
         max(em) filter (where tipo = 'add') as ultimo_add,
         min(em) filter (where tipo = 'etapa' and etapa = 'carrinho') as t_carrinho,
         min(em) filter (where tipo = 'etapa' and etapa = 'identificacao') as t_identificacao,
         min(em) filter (where tipo = 'etapa' and etapa = 'endereco') as t_endereco,
         min(em) filter (where tipo = 'etapa' and etapa = 'revisao') as t_revisao,
         min(em) filter (where tipo = 'pedido') as t_pedido,
         max(origem) filter (where tipo = 'visita') as origem
    from ev
   group by sessao
),
ult_carrinho as (
  select distinct on (sessao) sessao, valor, dados
    from ev
   where tipo = 'carrinho'
   order by sessao, em desc, id desc
),
-- Carrinho com produto, sem pedido depois (nem nesta visita, nem numa seguinte).
parados as (
  select distinct on (s.visitante)
         s.visitante, s.sessao, s.inicio, s.fim, s.primeiro_add, s.origem,
         c.valor, c.dados->'itens' as itens,
         case when s.e_revisao then 'revisao'
              when s.e_endereco then 'endereco'
              when s.e_identificacao then 'identificacao'
              when s.e_carrinho then 'carrinho'
              else 'vitrine' end as parou_em,
         s.fim > now() - interval '30 minutes' as agora
    from ses s
    join ult_carrinho c on c.sessao = s.sessao
   where not s.pediu
     and coalesce(c.valor, 0) > 0
     and not exists (select 1 from eventos e
                      where e.visitante = s.visitante and e.tipo = 'pedido' and e.em >= s.inicio)
     and not exists (select 1 from pedidos p
                      where p.visitante = s.visitante and p.criado_em >= s.inicio)
   order by s.visitante, s.fim desc
),
ped as (
  select id, canal, total, itens, jsonb_array_length(itens) as n_itens
    from pedidos
   where criado_em >= p_de and criado_em < p_ate and status <> 'Cancelado'
),
ped_ant as (
  select id, canal, total, jsonb_array_length(itens) as n_itens
    from pedidos
   where criado_em >= p_de - (p_ate - p_de) and criado_em < p_de and status <> 'Cancelado'
),
ped_combina as (
  select p.id, p.total,
         exists (select 1 from jsonb_array_elements(p.itens) i where i->>'origem' like 'combina%') as tem
    from ped p
   where p.canal = 'Delivery'
),
itens_combina as (
  select (i->>'preco')::numeric as preco
    from ped p, jsonb_array_elements(p.itens) i
   where i->>'origem' like 'combina%'
),
-- Produtos que saem no mesmo pedido (últimos 90 dias até o fim do período).
itens_ped as (
  select distinct p.id, i->>'produtoId' as pid
    from pedidos p, jsonb_array_elements(p.itens) i
   where p.criado_em >= p_ate - interval '90 days' and p.criado_em < p_ate
     and p.status <> 'Cancelado' and coalesce(i->>'produtoId', '') <> ''
),
juntos as (
  select a.pid as a, b.pid as b, count(*) as vezes
    from itens_ped a
    join itens_ped b on a.id = b.id and a.pid < b.pid
   group by 1, 2
  having count(*) >= 2
   order by 3 desc, 1, 2
   limit 15
),
nomes as (
  select app_id, nome, coalesce((dados->>'esgotado')::boolean, false) as esgotado
    from produtos
   where app_id is not null
)
select jsonb_build_object(
  'de', p_de,
  'ate', p_ate,
  'desde', (select min(em) from eventos where p_equipe or not equipe),

  'funil', (select jsonb_build_object(
      'visitas', count(*),
      'visitantes', count(distinct visitante),
      'viram_produto', count(*) filter (where viu_produto),
      'adicionaram', count(*) filter (where adicionou),
      'carrinho', count(*) filter (where e_carrinho),
      'identificacao', count(*) filter (where e_identificacao),
      'revisao', count(*) filter (where e_revisao),
      'pediram', count(*) filter (where pediu))
    from ses),

  'dias', coalesce((select jsonb_agg(jsonb_build_object(
        'dia', dia, 'visitas', visitas, 'carrinhos', carrinhos, 'pedidos', pedidos) order by dia)
    from (select (inicio at time zone 'America/Bahia')::date as dia,
                 count(*) as visitas,
                 count(*) filter (where adicionou) as carrinhos,
                 count(*) filter (where pediu) as pedidos
            from ses group by 1) d), '[]'::jsonb),

  'origens', coalesce((select jsonb_agg(jsonb_build_object(
        'origem', origem, 'visitas', visitas, 'carrinhos', carrinhos, 'pedidos', pedidos)
        order by visitas desc, origem)
    from (select coalesce(origem, 'direto') as origem,
                 count(*) as visitas,
                 count(*) filter (where adicionou) as carrinhos,
                 count(*) filter (where pediu) as pedidos
            from ses group by 1 order by 2 desc limit 12) o), '[]'::jsonb),

  'parados', jsonb_build_object(
      'total', (select count(*) from parados where not agora),
      'valor', (select coalesce(sum(valor), 0) from parados where not agora),
      'agora', (select count(*) from parados where agora),
      'voltaram', (select count(*) from ses s
                    where s.adicionou and not s.pediu
                      and exists (select 1 from pedidos p
                                   where p.visitante = s.visitante and p.criado_em >= s.fim)),
      'lista', coalesce((select jsonb_agg(l.linha order by l.fim desc)
        from (select a.fim, jsonb_build_object(
                'visitante', a.visitante,
                'inicio', coalesce(a.primeiro_add, a.inicio),
                'fim', a.fim,
                'agora', a.agora,
                'valor', a.valor,
                'itens', coalesce(a.itens, '[]'::jsonb),
                'parou_em', a.parou_em,
                'origem', a.origem,
                'cliente', cli.cliente,
                'telefone', cli.telefone,
                'compras', coalesce(cli.compras, 0)) as linha
                from parados a
                left join lateral (
                  select p.cliente, p.telefone,
                         (select count(*) from pedidos q
                           where q.visitante = a.visitante and q.status <> 'Cancelado') as compras
                    from pedidos p
                   where p.visitante = a.visitante
                   order by p.criado_em desc
                   limit 1) cli on true
               order by a.fim desc
               limit 60) l), '[]'::jsonb)),

  'ticket', jsonb_build_object(
      'atual', coalesce((select jsonb_object_agg(canal, jsonb_build_object(
            'pedidos', n, 'faturamento', soma, 'ticket', media, 'itens', itens))
          from (select canal, count(*) as n, coalesce(sum(total), 0) as soma,
                       round(avg(total), 2) as media, round(avg(n_itens), 2) as itens
                  from ped group by canal) t), '{}'::jsonb),
      'anterior', coalesce((select jsonb_object_agg(canal, jsonb_build_object(
            'pedidos', n, 'faturamento', soma, 'ticket', media, 'itens', itens))
          from (select canal, count(*) as n, coalesce(sum(total), 0) as soma,
                       round(avg(total), 2) as media, round(avg(n_itens), 2) as itens
                  from ped_ant group by canal) t), '{}'::jsonb)),

  'combina', jsonb_build_object(
      'ofertas', (select count(*) from ev where tipo = 'oferta'),
      'adicoes', (select count(*) from ev where tipo = 'add' and origem like 'combina%'),
      'adicoes_oferta', (select count(*) from ev where tipo = 'add' and origem = 'combina-oferta'),
      'adicoes_produto', (select count(*) from ev where tipo = 'add' and origem = 'combina-produto'),
      'adicoes_carrinho', (select count(*) from ev where tipo = 'add' and origem = 'combina-carrinho'),
      'pedidos_com', (select count(*) from ped_combina where tem),
      'pedidos_sem', (select count(*) from ped_combina where not tem),
      'ticket_com', (select round(avg(total), 2) from ped_combina where tem),
      'ticket_sem', (select round(avg(total), 2) from ped_combina where not tem),
      'itens_vendidos', (select count(*) from itens_combina),
      'valor_vendido', (select coalesce(sum(preco), 0) from itens_combina),
      'pares', coalesce((select jsonb_agg(jsonb_build_object(
            'de', x.de, 'de_nome', n1.nome, 'produto', x.produto, 'nome', n2.nome, 'vezes', x.vezes)
            order by x.vezes desc, x.de, x.produto)
          from (select dados->>'de' as de, produto, count(*) as vezes
                  from ev
                 where tipo = 'add' and origem like 'combina%' and dados->>'de' is not null
                 group by 1, 2 order by 3 desc limit 15) x
          left join nomes n1 on n1.app_id = x.de
          left join nomes n2 on n2.app_id = x.produto), '[]'::jsonb)),

  'juntos', coalesce((select jsonb_agg(jsonb_build_object(
        'a', j.a, 'a_nome', n1.nome, 'b', j.b, 'b_nome', n2.nome, 'vezes', j.vezes)
        order by j.vezes desc, j.a, j.b)
      from juntos j
      left join nomes n1 on n1.app_id = j.a
      left join nomes n2 on n2.app_id = j.b), '[]'::jsonb),

  'tempos', (select jsonb_build_object(
      'primeiro_ao_ultimo_item',
        percentile_cont(0.5) within group (order by extract(epoch from (ultimo_add - primeiro_add)))
          filter (where adds >= 2),
      'ate_pedir',
        percentile_cont(0.5) within group (order by extract(epoch from (t_pedido - primeiro_add)))
          filter (where pediu and t_pedido > primeiro_add),
      'ate_pedir_lento',
        percentile_cont(0.9) within group (order by extract(epoch from (t_pedido - primeiro_add)))
          filter (where pediu and t_pedido > primeiro_add),
      'no_carrinho',
        percentile_cont(0.5) within group (order by extract(epoch from (t_identificacao - t_carrinho)))
          filter (where t_identificacao > t_carrinho),
      'na_identificacao',
        percentile_cont(0.5) within group (order by extract(epoch from (coalesce(t_endereco, t_revisao) - t_identificacao)))
          filter (where coalesce(t_endereco, t_revisao) > t_identificacao),
      'no_endereco',
        percentile_cont(0.5) within group (order by extract(epoch from (t_revisao - t_endereco)))
          filter (where t_revisao > t_endereco),
      'na_revisao',
        percentile_cont(0.5) within group (order by extract(epoch from (t_pedido - t_revisao)))
          filter (where t_pedido > t_revisao))
    from ses),

  'erros', coalesce((select jsonb_agg(jsonb_build_object(
        'onde', onde, 'texto', texto, 'vezes', vezes, 'pessoas', pessoas, 'ultimo', ultimo)
        order by vezes desc, ultimo desc)
      from (select coalesce(origem, 'pagina') as onde, texto, count(*) as vezes,
                   count(distinct sessao) as pessoas, max(em) as ultimo
              from ev where tipo = 'erro'
             group by 1, 2 order by 3 desc limit 15) e), '[]'::jsonb),

  'buscas', coalesce((select jsonb_agg(jsonb_build_object(
        'termo', termo, 'vezes', vezes, 'sem_resultado', sem_resultado)
        order by vezes desc, termo)
      from (select lower(trim(texto)) as termo, count(*) as vezes,
                   count(*) filter (where qtd = 0) as sem_resultado
              from ev where tipo = 'busca' and coalesce(trim(texto), '') <> ''
             group by 1 order by 2 desc limit 15) b), '[]'::jsonb),

  'produtos', coalesce((select jsonb_agg(jsonb_build_object(
        'produto', x.produto, 'nome', n.nome, 'esgotado', coalesce(n.esgotado, false),
        'viram', x.viram, 'adicionaram', x.adicionaram)
        order by x.viram desc, x.adicionaram desc, x.produto)
      from (select produto,
                   count(distinct sessao) filter (where tipo = 'ver_produto') as viram,
                   count(distinct sessao) filter (where tipo = 'add') as adicionaram
              from ev
             where produto is not null and tipo in ('ver_produto', 'add')
             group by 1 order by 2 desc, 3 desc limit 20) x
      left join nomes n on n.app_id = x.produto), '[]'::jsonb)
);
$fn$;

revoke all on function analise_loja(timestamptz, timestamptz, boolean) from public, anon, authenticated;
grant execute on function analise_loja(timestamptz, timestamptz, boolean) to service_role;

select 'etapa 9 concluída' as resultado,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'eventos') as colunas_de_eventos,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'pedidos'
           and column_name in ('visitante', 'sessao')) as colunas_no_pedido,
       (select count(*) from pg_proc where proname = 'analise_loja') as funcoes,
       has_table_privilege('anon', 'public.eventos', 'select') as chave_publica_le_eventos;
