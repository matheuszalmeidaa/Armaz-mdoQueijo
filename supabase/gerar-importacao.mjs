// Gera os scripts de banco a partir do catálogo conferido.
//   node supabase/gerar-importacao.mjs
//
// Lê   public/dados/catalogo-ola.json (a cópia do catálogo publicada com o site)
//      e os arquivos schema-*.sql desta pasta
// Grava supabase/etapas/*.sql           — o banco em etapas pequenas, para colar
//                                         uma de cada vez no SQL Editor
//       supabase/importar-produtos.sql  — só o catálogo (as partes juntas)
//       supabase/00-instalar-tudo.sql   — todas as etapas num arquivo só
//
// Os arquivos gerados NÃO são para editar à mão: mude o catálogo (ou os
// arquivos schema-*.sql) e rode este gerador de novo.
//
// Regras de formato (aprendidas colando no Supabase):
//  * Nada de bloco grande. Cada produto é um comando pequeno e completo — um
//    texto colado pela metade nunca fica "com um bloco aberto".
//  * Nada de tabela temporária nem de apagar tabela: ao confirmar o aviso de
//    proteção (RLS), o editor acrescenta comandos para cada tabela criada.
//  * Nada de "drop", "delete" ou "truncate": o editor pede confirmação e assusta.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ler = (f) => fs.readFileSync(path.join(AQUI, f), "utf8");
const catalogo = JSON.parse(ler("../public/dados/catalogo-ola.json"));

const txt = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const json = (o) => txt(JSON.stringify(o)) + "::jsonb";

const N = catalogo.itens.length;
const itens = catalogo.itens.map(({ produto, cfg }, ordem) => ({
  ordem,
  app_id: produto.id,
  nome: produto.nome,
  categoria: produto.categoria,
  tipo: produto.tipo === "peso" ? "peso" : "unidade",
  preco: produto.tipo === "unidade" ? Number(produto.preco) : null,
  img: produto.img || null,
  dados: produto,
  cfg: cfg ?? {},
}));

const PARTES_CATALOGO = 8;
const porParte = Math.ceil(N / PARTES_CATALOGO);
const TOTAL_ETAPAS = 6;

const cab = (numero, titulo, linhas) => `-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA ${numero} de ${TOTAL_ETAPAS}: ${titulo}
--
${linhas.map((l) => `-- ${l}`.trimEnd()).join("\n")}
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================
`;

// ---------------------------------------------------------------------------
// Etapas 1 a 4 — estrutura e proteção
// ---------------------------------------------------------------------------
const etapa1 =
  cab(1, "tabelas", [
    "Cria as tabelas do sistema. O que já existir fica como está.",
    'Resultado esperado: "Success. No rows returned".',
  ]) + ler("schema.sql");

const etapa2 =
  cab(2, "catálogo e pedidos", [
    "Colunas que o catálogo e os pedidos usam. Precisa da etapa 1.",
    'Resultado esperado: uma linha "etapa 2 concluída", com 4 e 4.',
  ]) +
  ["schema-produtos-relacional.sql", "schema-pedidos-refino.sql"]
    .map((f) => `\n-- ---------- ${f} ----------\n${ler(f)}`)
    .join("") +
  `
-- Conferência da etapa 2.
select 'etapa 2 concluída' as resultado,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'produtos'
           and column_name in ('app_id', 'dados', 'cfg', 'ordem')) as colunas_do_catalogo,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'pedidos'
           and column_name in ('historico', 'pago_status', 'valor_pago', 'observacao')) as colunas_dos_pedidos;
`;

const etapa3 =
  cab(3, "atacado, perfis e login", [
    "Tabelas de perfis e usuários, campos do atacado e a função de login por",
    "usuário. Precisa da etapa 1. A loja e o painel funcionam sem esta etapa",
    "(o painel entra com a senha ADMIN_SENHA); ela prepara o que vem depois.",
    'Resultado esperado: uma linha "etapa 3 concluída", com 3 e 1.',
  ]) +
  ["schema-atacado-v2.sql", "schema-login.sql"]
    .map((f) => `\n-- ---------- ${f} ----------\n${ler(f)}`)
    .join("") +
  `
-- Conferência da etapa 3.
select 'etapa 3 concluída' as resultado,
       (select count(*) from pg_tables
         where schemaname = 'public' and tablename in ('perfis', 'usuarios', 'auditoria')) as tabelas_novas,
       (select count(*) from pg_proc where proname = 'verificar_login') as funcao_de_login;
`;

const etapa4 =
  cab(4, "proteção dos dados", [
    "Liga a proteção (RLS) em todas as tabelas e tira o acesso direto da chave",
    "pública: os dados só saem pelas rotas do sistema, que conferem o login.",
    "Rode depois das etapas 1 a 3 (e de novo, se criar tabelas depois).",
    "Resultado esperado: a lista das tabelas, todas com rls = true.",
  ]) + ler("schema-seguranca.sql");

// ---------------------------------------------------------------------------
// Etapa 5 — catálogo, em partes. Um comando pequeno e completo por produto.
// ---------------------------------------------------------------------------
// Vale para todas as partes, em qualquer ordem:
//  * só inclui o produto que ainda não existe (não muda o que já está lá);
//  * não faz nada depois que o catálogo foi fechado (etapa 6) — assim, rodar de
//    novo nunca desfaz nem devolve o que foi mudado ou tirado no painel;
//  * se achar o catálogo antigo (importação de outubro, com fotos puxadas do
//    ola.click), guarda uma cópia e tira esses produtos da loja, sem apagar.
const PREPARO = `-- Precisa da etapa 2 (a coluna app_id tem de existir).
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
`;

const comandoDoProduto = (i) =>
  `insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select ${txt(i.app_id)}, ${txt(i.nome)}, ${txt(i.categoria)}, ${txt(i.tipo)}::tipo_preco, ${
    i.preco === null ? "null::numeric" : `${i.preco}::numeric`
  }, ${i.img ? txt(i.img) : "null"},
       ${json(i.dados)},
       ${json(i.cfg)},
       ${i.ordem}, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;`;

const partesCatalogo = [];
for (let p = 0; p < PARTES_CATALOGO; p++) {
  const fatia = itens.slice(p * porParte, (p + 1) * porParte);
  const ate = Math.min((p + 1) * porParte, N);
  partesCatalogo.push({
    nome: `etapa-5-catalogo-${p + 1}-de-${PARTES_CATALOGO}.sql`,
    ate,
    conteudo:
      cab(5, `catálogo, parte ${p + 1} de ${PARTES_CATALOGO}`, [
        `Carrega os produtos ${p * porParte + 1} a ${ate} de ${N} (fotos do próprio site).`,
        "Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já",
        "existe, e não faz nada depois que o catálogo foi fechado (etapa 6).",
        "As partes podem ser rodadas em qualquer ordem.",
        `Resultado esperado: produtos_no_catalogo = ${ate} (rodando as partes na ordem).`,
      ]) +
      `
${PREPARO}
-- Produtos ${p * porParte + 1} a ${ate}: um comando por produto.
${fatia.map(comandoDoProduto).join("\n\n")}

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
`,
  });
}

// ---------------------------------------------------------------------------
// Etapa 6 — fechamento do catálogo
// ---------------------------------------------------------------------------
const codigosEmLinhas = itens
  .map((i) => `(${txt(i.app_id)})`)
  .reduce((linhas, c, k) => {
    if (k % 4 === 0) linhas.push([]);
    linhas[linhas.length - 1].push(c);
    return linhas;
  }, [])
  .map((l) => "  " + l.join(", "))
  .join(",\n");

const etapa6 =
  cab(6, "fechamento do catálogo", [
    `Confere se os ${N} produtos entraram, grava a ordem das categorias, refaz a`,
    "cópia de reserva e marca o catálogo como carregado. Depois disto, rodar as",
    "partes do catálogo de novo não muda nada — o que você editar no painel fica.",
    `Precisa das ${PARTES_CATALOGO} partes da etapa 5.`,
    `Resultado esperado: "Catálogo completo e fechado", com produtos_no_catalogo = ${N}.`,
    'Se aparecer "FALTAM PRODUTOS", rode as partes que ficaram para trás e esta de novo.',
  ]) +
  `
-- 1) Abre o fechamento — só se os ${N} produtos estão no catálogo e ele ainda
--    não foi fechado.
with esperado (app_id) as (values
${codigosEmLinhas}
)
insert into config_app (id, dados)
select 'carga-catalogo',
       jsonb_build_object('estado', 'fechando', 'coletadoEm', ${txt(catalogo.coletadoEm)}, 'produtos', ${N}, 'em', now())
 where not exists (
         select 1 from esperado e
          where not exists (select 1 from produtos p where p.app_id = e.app_id))
on conflict (id) do nothing;

-- 2) Ordem das categorias na loja (a do cardápio) — só neste fechamento.
insert into config_app (id, dados)
select 'principal', jsonb_build_object('categorias', ${json(catalogo.categorias)})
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
`;

// ---------------------------------------------------------------------------
// Grava
// ---------------------------------------------------------------------------
const ETAPAS = path.join(AQUI, "etapas");
fs.rmSync(ETAPAS, { recursive: true, force: true });
fs.mkdirSync(ETAPAS);

const arquivos = [
  ["etapa-1-tabelas.sql", etapa1],
  ["etapa-2-catalogo-e-pedidos.sql", etapa2],
  ["etapa-3-atacado-e-login.sql", etapa3],
  ["etapa-4-protecao.sql", etapa4],
  ...partesCatalogo.map((p) => [p.nome, p.conteudo]),
  ["etapa-6-fechamento.sql", etapa6],
];
for (const [nome, conteudo] of arquivos) fs.writeFileSync(path.join(ETAPAS, nome), conteudo);

const junta = (titulo, linhas, partes) =>
  `-- ============================================================
-- ARMAZÉM DO QUEIJO — ${titulo}
--
${linhas.map((l) => `-- ${l}`.trimEnd()).join("\n")}
--
-- Gerado por supabase/gerar-importacao.mjs — não edite à mão.
-- ============================================================
${partes
  .map(
    ([nome, conteudo], i) => `
-- ############################################################
-- ${i + 1}/${partes.length} · ${nome}
-- ############################################################
${conteudo}`
  )
  .join("\n")}`;

const importar = junta(
  `catálogo: os ${N} produtos (conferidos com o ola.click em ${catalogo.coletadoEm})`,
  [
    "São as etapas 5 e 6 juntas, num arquivo só. Se o editor reclamar do tamanho,",
    "use os arquivos pequenos da pasta supabase/etapas/, na ordem.",
    "Só inclui produto que ainda não existe; depois de fechado, rodar de novo não",
    "muda nada. Catálogo antigo (fotos do ola.click) sai da loja e fica guardado.",
  ],
  arquivos.slice(4)
);
fs.writeFileSync(path.join(AQUI, "importar-produtos.sql"), importar);

const instalar = junta(
  "instalação completa do banco, num arquivo só",
  [
    "São as 6 etapas da pasta supabase/etapas/ juntas. Prefira as etapas: são",
    "pequenas e, se alguma der erro, as anteriores já ficaram feitas.",
    "Serve para projeto novo e para projeto antigo restaurado; pode rodar de novo:",
    "não apaga nada e não desfaz o que foi mudado no painel.",
    `No fim aparece "Catálogo completo e fechado", com produtos_no_catalogo = ${N}.`,
  ],
  arquivos
);
fs.writeFileSync(path.join(AQUI, "00-instalar-tudo.sql"), instalar);

console.log("etapas/:");
for (const [nome, conteudo] of arquivos)
  console.log(`  ${nome.padEnd(34)} ${String(Math.round(Buffer.byteLength(conteudo) / 1024)).padStart(3)} KB`);
console.log(`importar-produtos.sql  ${Math.round(Buffer.byteLength(importar) / 1024)} KB`);
console.log(`00-instalar-tudo.sql   ${Math.round(Buffer.byteLength(instalar) / 1024)} KB`);
const maior = Math.max(...itens.map((i) => Buffer.byteLength(comandoDoProduto(i))));
console.log(`maior comando de produto: ${maior} bytes`);
