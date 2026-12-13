// Gera os scripts de banco a partir do catálogo conferido.
//   node supabase/gerar-importacao.mjs
//
// Lê   public/dados/catalogo-ola.json (a cópia do catálogo publicada com o site)
// Grava supabase/importar-produtos.sql  — só a carga do catálogo
//       supabase/00-instalar-tudo.sql   — banco completo num arquivo só (projeto novo ou antigo)
//
// Os dois arquivos gerados NÃO são para editar à mão: mude o catálogo (ou os
// arquivos schema-*.sql) e rode este gerador de novo.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ler = (f) => fs.readFileSync(path.join(AQUI, f), "utf8");
const catalogo = JSON.parse(ler("../public/dados/catalogo-ola.json"));

const txt = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const json = (o) => txt(JSON.stringify(o)) + "::jsonb";

const linhas = catalogo.itens.map(({ produto, cfg }, ordem) => {
  const preco = produto.tipo === "unidade" ? Number(produto.preco) : null;
  return `(${ordem}, ${txt(produto.id)}, ${txt(produto.nome)}, ${txt(produto.categoria)}, ${
    preco === null ? "null" : preco
  }, ${json(produto)}, ${json(cfg ?? {})})`;
});
const categorias = catalogo.categorias.map((c, i) => `(${i}, ${txt(c)})`);
const N = catalogo.itens.length;

const importar = `-- ============================================================
-- CATÁLOGO — carga dos ${N} produtos do catálogo novo na tabela \`produtos\`.
--
-- Gerado por supabase/gerar-importacao.mjs a partir de
-- public/dados/catalogo-ola.json (conferido com o ola.click em ${catalogo.coletadoEm}).
-- Não edite à mão: mude o catálogo e gere de novo.
--
-- O que este arquivo faz, conforme o que encontra no banco:
--   * sem produtos ............ carrega os ${N}.
--   * catálogo ANTIGO ......... (importação de outubro, com fotos puxadas do
--                               ola.click) troca por este e guarda uma cópia do
--                               antigo em config_app, id 'catalogo-anterior'.
--   * este catálogo já carregado, ou produtos cadastrados pelo painel ...
--                               não muda nada e avisa. Rodar de novo por engano
--                               nunca desfaz o que foi refinado no painel.
-- Para forçar a troca do catálogo que já existe por este, mude "substituir"
-- para true logo abaixo. Em qualquer troca, os produtos fora desta lista saem
-- da loja mas não são apagados.
--
-- Fotos: as do próprio site (/produtos/ola/...), não as do ola.click.
-- ============================================================

-- Colunas do catálogo na tabela produtos (caso ainda não existam).
alter table produtos add column if not exists app_id text;
create unique index if not exists idx_produtos_app_id on produtos (app_id);
alter table produtos add column if not exists dados  jsonb;
alter table produtos add column if not exists cfg    jsonb;
alter table produtos add column if not exists ordem  integer not null default 0;

create temporary table _catalogo_novo (
  ordem integer, app_id text, nome text, categoria text, preco numeric, dados jsonb, cfg jsonb
);
create temporary table _categorias_novas (ordem integer, nome text);

insert into _catalogo_novo (ordem, app_id, nome, categoria, preco, dados, cfg) values
${linhas.join(",\n")};

insert into _categorias_novas (ordem, nome) values
${categorias.join(",\n")};

do $carga$
declare
  substituir boolean := false;  -- true = força a troca do catálogo que já existe por este
  ja_tem integer;               -- produtos hoje no catálogo
  antigos integer;              -- os da importação antiga (foto puxada do ola.click)
  ja_carregado boolean;         -- este arquivo (ou outro igual) já rodou neste banco
begin
  select count(*) into ja_tem from produtos where app_id is not null;
  select count(*) into antigos from produtos
   where app_id is not null and dados->>'img' like '%olaclick%';
  select exists (select 1 from config_app where id = 'carga-catalogo') into ja_carregado;

  if ja_tem > 0 and not substituir then
    if ja_carregado or antigos = 0 then
      raise notice 'Já existem % produtos no catálogo: nada foi alterado. Para trocar pelo catálogo deste arquivo, mude "substituir" para true.', ja_tem;
      return;
    end if;
    raise notice 'Catálogo antigo encontrado (% produtos com foto do ola.click): trocando pelo catálogo novo.', antigos;
    substituir := true;
  end if;

  if substituir and ja_tem > 0 then
    -- Cópia do catálogo que está saindo (nada se perde).
    insert into config_app (id, dados)
    select 'catalogo-anterior',
           jsonb_build_object('guardadoEm', now(), 'produtos',
             jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
      from produtos where app_id is not null
    on conflict (id) do update set dados = excluded.dados, atualizado_em = now();

    -- Sai da loja (sem apagar) o que não está nesta lista.
    update produtos
       set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
     where app_id is not null
       and app_id not in (select app_id from _catalogo_novo);
  end if;

  insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
  select c.app_id, c.nome, c.categoria,
         (case when c.dados->>'tipo' = 'peso' then 'peso' else 'unidade' end)::tipo_preco,
         c.preco, nullif(c.dados->>'img', ''), c.dados, c.cfg, c.ordem, true
    from _catalogo_novo c
   order by c.ordem
  on conflict (app_id) do update
     set nome = excluded.nome, categoria = excluded.categoria, tipo_preco = excluded.tipo_preco,
         preco_venda = excluded.preco_venda, foto_url = excluded.foto_url, dados = excluded.dados,
         cfg = excluded.cfg, ordem = excluded.ordem, ativo = true, arquivado_em = null;

  -- Ordem das categorias na loja (a do cardápio).
  insert into config_app (id, dados)
  values ('principal', jsonb_build_object('categorias',
          (select jsonb_agg(nome order by ordem) from _categorias_novas)))
  on conflict (id) do update
     set dados = jsonb_set(coalesce(config_app.dados, '{}'::jsonb), '{categorias}', excluded.dados->'categorias'),
         atualizado_em = now();

  -- Cópia de reserva em JSON (a mesma que o painel refaz a cada salvamento):
  -- assim uma cópia antiga nunca volta por engano.
  insert into catalogo_app (id, produtos, cfg, atualizado_em)
  select 'principal',
         jsonb_agg(dados order by ordem),
         coalesce(jsonb_object_agg(app_id, coalesce(cfg, '{}'::jsonb)), '{}'::jsonb),
         now()
    from produtos where app_id is not null
  on conflict (id) do update
     set produtos = excluded.produtos, cfg = excluded.cfg, atualizado_em = excluded.atualizado_em;

  -- Marca que este catálogo já foi carregado: rodar de novo não mexe em nada.
  insert into config_app (id, dados)
  values ('carga-catalogo', jsonb_build_object('coletadoEm', ${txt(catalogo.coletadoEm)},
          'produtos', (select count(*) from _catalogo_novo), 'em', now()))
  on conflict (id) do update set dados = excluded.dados, atualizado_em = now();

  raise notice 'Catálogo carregado: % produtos em % categorias.',
    (select count(*) from _catalogo_novo), (select count(*) from _categorias_novas);
end
$carga$;

drop table _catalogo_novo;
drop table _categorias_novas;

select count(*) filter (where app_id is not null) as produtos_no_catalogo,
       count(*) filter (where app_id is not null and (dados->>'esgotado')::boolean) as esgotados,
       count(distinct categoria) filter (where app_id is not null) as categorias
  from produtos;
`;

fs.writeFileSync(path.join(AQUI, "importar-produtos.sql"), importar);

// ---------- instalação completa (projeto novo ou antigo) ----------
const PARTES = [
  ["schema.sql", "Tabelas do sistema"],
  ["schema-produtos-relacional.sql", "Catálogo em linhas"],
  ["schema-atacado-v2.sql", "Atacado, multi-loja e perfis"],
  ["schema-login.sql", "Login do painel"],
  ["schema-pedidos-refino.sql", "Pedidos: histórico, pagamento, observação"],
  ["schema-seguranca.sql", "Proteção do banco (RLS)"],
  ["importar-produtos.sql", `Carga do catálogo (${N} produtos)`],
];

const instalar = `-- ============================================================
-- ARMAZÉM DO QUEIJO — instalação completa do banco, num arquivo só.
--
-- Como usar:
--   1. No painel do Supabase, abra "SQL Editor" e crie uma consulta nova.
--   2. Cole este arquivo inteiro e clique em "Run".
--   3. No fim aparece uma linha com "produtos_no_catalogo = ${N}".
--
-- Serve para projeto NOVO (vazio) e para projeto ANTIGO restaurado:
--   * novo ....... cria as tabelas, liga a proteção dos dados e carrega o catálogo.
--   * antigo ..... mantém pedidos, configurações e estoque; cria o que faltar;
--                  liga a proteção dos dados; troca o catálogo antigo (fotos do
--                  ola.click) pelo novo, guardando uma cópia do antigo.
-- Pode rodar de novo: não apaga nada e não desfaz o que foi mudado no painel.
-- Se der erro no meio, nada é aplicado (o Supabase desfaz tudo).
--
-- Gerado por supabase/gerar-importacao.mjs — não edite à mão.
-- ============================================================
${PARTES.map(
  ([arquivo, titulo], i) => `
-- ############################################################
-- ${i + 1}/${PARTES.length} · ${titulo}  (${arquivo})
-- ############################################################
${arquivo === "importar-produtos.sql" ? importar : ler(arquivo)}`
).join("\n")}`;

fs.writeFileSync(path.join(AQUI, "00-instalar-tudo.sql"), instalar);

console.log(
  `importar-produtos.sql: ${N} produtos, ${catalogo.categorias.length} categorias, ${Math.round(importar.length / 1024)} KB`
);
console.log(`00-instalar-tudo.sql: ${PARTES.length} partes, ${Math.round(instalar.length / 1024)} KB`);
