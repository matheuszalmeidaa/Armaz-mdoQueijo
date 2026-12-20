// Gera os scripts de banco a partir do catálogo conferido.
//   node supabase/gerar-importacao.mjs
//
// Lê   public/dados/catalogo-ola.json (a cópia do catálogo publicada com o site)
//      e os arquivos schema-*.sql desta pasta
// Grava supabase/etapas/*.sql           — o banco em etapas pequenas, para colar
//                                         uma de cada vez no SQL Editor
//       supabase/etapas/LEIA-ME.md      — o que cada etapa faz e o resultado esperado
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
//  * Nenhuma linha de comentário nos arquivos: o primeiro caractere já é código.
//    Colar a partir do meio de um comentário (um tracinho a menos) dava erro de
//    sintaxe na linha 1. As explicações vão para etapas/LEIA-ME.md, e cada
//    etapa termina com uma linha de resultado ("etapa N concluída").

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ler = (f) => fs.readFileSync(path.join(AQUI, f), "utf8");
const catalogo = JSON.parse(ler("../public/dados/catalogo-ola.json"));

const txt = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const json = (o) => txt(JSON.stringify(o)) + "::jsonb";

// Só código: tira as linhas de comentário (nenhuma fica dentro de função ou de
// texto entre aspas) e as linhas em branco repetidas.
const limpo = (sql) =>
  sql
    .split("\n")
    .filter((l) => !/^\s*--/.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim() + "\n";

// O bloco de comentários do início de um arquivo, sem os "-- " (vai para o LEIA-ME).
const REPETIDAS = /^(Cole este arquivo|Pode rodar de novo sem problema|Gerado por|Rode depois|=+$)/;
const cabecalho = (sql) => {
  const linhas = [];
  let reguas = 0; // o bloco abre e fecha com uma linha de "===="
  for (const l of sql.split("\n")) {
    if (!/^\s*--/.test(l)) {
      if (linhas.length) break;
      continue;
    }
    const texto = l.replace(/^\s*-- ?/, "");
    linhas.push(texto);
    if (/^=+$/.test(texto.trim()) && ++reguas === 2) break;
  }
  return linhas.filter((l) => !REPETIDAS.test(l.trim()));
};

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

const cab = (numero, titulo, linhas, rotulo = ` de ${TOTAL_ETAPAS}`) => `-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA ${numero}${rotulo}: ${titulo}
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
    'Resultado esperado: "etapa 1 concluída".',
  ]) +
  ler("schema.sql") +
  `
select 'etapa 1 concluída' as resultado,
       (select count(*) from pg_tables where schemaname = 'public') as tabelas;
`;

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
    'Resultado esperado: "etapa 4 concluída", com tabelas_sem_protecao = 0.',
  ]) +
  ler("schema-seguranca.sql") +
  `
select 'etapa 4 concluída' as resultado,
       (select count(*) from pg_tables where schemaname = 'public') as tabelas,
       (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tabelas_sem_protecao;
`;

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
        `Resultado esperado: "etapa 5, parte ${p + 1} de ${PARTES_CATALOGO} concluída", com produtos_no_catalogo = ${ate} (rodando as partes na ordem).`,
      ]) +
      `
${PREPARO}
-- Produtos ${p * porParte + 1} a ${ate}: um comando por produto.
${fatia.map(comandoDoProduto).join("\n\n")}

select 'etapa 5, parte ${p + 1} de ${PARTES_CATALOGO} concluída' as resultado,
       count(*) as produtos_no_catalogo
  from produtos
 where app_id is not null;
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
// Etapa 7 (opcional) — Catálogo de Natal
// ---------------------------------------------------------------------------
// A lista da campanha de Natal 2026 — a mesma da página da bio: o Queijo do
// Reino em destaque e os "mais pedidos pra ceia". O dono muda depois no painel
// (Organizar catálogo → Catálogo de Natal).
// Selo vazio = selo padrão "Natal". Na loja, quem tem selo próprio aparece
// primeiro: só o Reino tem, para abrir a seção de Natal.
const NATAL = [
  ["queijo-reino-cuia", "A Rainha do Natal"],
  ["queijo-tetra", ""],
  ["kit-provolone-s-lombo-defumado", ""],
  ["salame-italiano-redinha", ""],
  ["geleia-pimenta-defumada-280g", ""],
];
for (const [id, selo] of NATAL) {
  if (!itens.some((i) => i.app_id === id)) throw new Error(`Natal: ${id} não está no catálogo`);
  if (selo.length > 28) throw new Error(`Natal: selo grande demais: ${selo}`);
}
const nomeDe = (id) => itens.find((i) => i.app_id === id).nome;

const GUARDA_ETAPA_2 = `-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;`;

const etapa7 =
  cab(
    7,
    "Catálogo de Natal",
    [
      "Coloca no Catálogo de Natal os produtos da campanha (a mesma lista da",
      "página da bio), cada um com o seu selo:",
      ...NATAL.map(([id, selo]) =>
        selo ? `  • ${nomeDe(id)} — selo "${selo}" (aparece primeiro)` : `  • ${nomeDe(id)} — selo "Natal"`
      ),
      "Precisa do catálogo no banco (etapas 5 e 6, ou o botão Importar do painel).",
      "Marca uma vez só: rodar de novo não muda nada, e o que você mudar no painel",
      "(Organizar catálogo → Catálogo de Natal) fica.",
      `Resultado esperado: "Catálogo de Natal pronto", com produtos_de_natal = ${NATAL.length}.`,
    ],
    " (opcional, depois da 6)"
  ) +
  `
${GUARDA_ETAPA_2}

-- 1) Marca os produtos — uma vez só, e só quando todos já estão no catálogo.
with lista (app_id, selo) as (values
${NATAL.map(([id, selo]) => `  (${txt(id)}, ${txt(selo)})`).join(",\n")}
),
marca as (
  insert into config_app (id, dados)
  select 'natal-2026', jsonb_build_object('em', now(), 'produtos', (select count(*) from lista))
   where (select count(*) from produtos p join lista l on l.app_id = p.app_id
           where coalesce(p.dados->>'img', '') not like '%olaclick%') = (select count(*) from lista)
  on conflict (id) do nothing
  returning id
)
update produtos p
   set dados = (p.dados - 'seloNatal')
               || jsonb_strip_nulls(jsonb_build_object('natal', true, 'seloNatal', nullif(l.selo, '')))
  from lista l
 where p.app_id = l.app_id
   and exists (select 1 from marca);

-- 2) A cópia de reserva em JSON acompanha (a mesma que o painel refaz ao salvar).
insert into catalogo_app (id, produtos, cfg, atualizado_em)
select 'principal',
       jsonb_agg(dados order by ordem),
       coalesce(jsonb_object_agg(app_id, coalesce(cfg, '{}'::jsonb)), '{}'::jsonb),
       now()
  from produtos
 where app_id is not null
having count(*) > 0
on conflict (id) do update
   set produtos = excluded.produtos, cfg = excluded.cfg, atualizado_em = excluded.atualizado_em;

-- Resultado.
select case when exists (select 1 from config_app where id = 'natal-2026')
            then 'Catálogo de Natal pronto'
            else 'O catálogo ainda não está no banco: rode antes as etapas 5 e 6 e depois esta de novo'
       end as resultado,
       count(*) filter (where (dados->>'natal')::boolean) as produtos_de_natal,
       string_agg(nome || ' — ' || coalesce(dados->>'seloNatal', 'Natal'), ' · '
                  order by (dados ? 'seloNatal') desc, ordem)
         filter (where (dados->>'natal')::boolean) as quais
  from produtos
 where app_id is not null;
`;

// ---------------------------------------------------------------------------
// Conferência — mostra em que pé está o banco e qual o próximo passo
// ---------------------------------------------------------------------------
const conferir = `-- ============================================================
-- ARMAZÉM DO QUEIJO — CONFERÊNCIA DO BANCO
--
-- Mostra em que pé está o banco e qual é o próximo passo. Não muda nada:
-- pode rodar quantas vezes quiser, antes, durante ou depois das etapas.
-- Precisa só da etapa 1 (tabelas).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

select case
         when s.colunas_do_catalogo < 4 then 'Rode a etapa 2'
         when s.tabelas_da_etapa_3 < 3 then 'Rode a etapa 3'
         when s.tabelas_sem_protecao > 0 or s.chave_publica_le_pedidos then 'Rode a etapa 4'
         when s.produtos_antigos_na_loja > 0
           then 'Rode qualquer parte da etapa 5: ela tira da loja o catálogo antigo (fotos do ola.click)'
         when s.catalogo is distinct from 'concluida' and s.produtos_no_catalogo < ${N}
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
for (const [nome, conteudo] of arquivos) fs.writeFileSync(path.join(ETAPAS, nome), limpo(conteudo));

// Etapa 8 — equipe do painel (criar pessoas e trocar senhas pelo painel).
const etapa8 =
  cab(
    8,
    "equipe do painel",
    [
      "Perfis Administrador e Vendedor, login por nome e sobrenome, e as funções",
      "para criar pessoas, trocar senha e perfil em Admin → Equipe. A senha é",
      "guardada só como hash: quem cria o hash é o banco, e ela nunca fica em",
      "texto. Precisa da etapa 3. Pode rodar de novo.",
      'Resultado esperado: "etapa 8 concluída", com funcoes = 2, login_por_nome = 1 e perfis = 2.',
    ],
    " (equipe)"
  ) + ler("schema-equipe.sql");

// Etapa 9 — análises da loja (jornada anônima do cliente).
const etapa9 =
  cab(
    9,
    "análises da loja",
    [
      "Cria a tabela que guarda a jornada anônima dos clientes na loja (o que foi",
      "visto e posto no carrinho, sem nome, telefone ou endereço), liga o pedido à",
      "visita e cria o resumo usado em Admin → Análises: funil, carrinhos parados,",
      "ticket médio e o que o Combina com vendeu. Só o servidor lê e grava.",
      "Precisa da etapa 2. Pode rodar de novo.",
      'Resultado esperado: "etapa 9 concluída", com colunas_de_eventos = 14,',
      "colunas_no_pedido = 2, funcoes = 1 e chave_publica_le_eventos = false.",
    ],
    " (análises)"
  ) + ler("schema-analises.sql");

// Fora dos arquivos juntos: o Natal é opcional, e a conferência não muda nada.
const avulsos = [
  ["etapa-7-natal.sql", etapa7],
  ["etapa-8-equipe.sql", etapa8],
  ["etapa-9-analises.sql", etapa9],
  ["conferir.sql", conferir],
];
for (const [nome, conteudo] of avulsos) fs.writeFileSync(path.join(ETAPAS, nome), limpo(conteudo));

const leiaMe = `# Banco do Armazém do Queijo — em etapas

Cole **um arquivo inteiro por vez** no SQL Editor do Supabase e clique em **Run**,
na ordem dos números. Para copiar: abra o arquivo, use **Selecionar tudo**
(Ctrl+A) e **Copiar**.

Os arquivos não têm comentários: o texto colado começa direto no código. Se a
primeira linha colada não for a primeira do arquivo, a cópia veio pela metade —
copie de novo. Quando dá erro, nada daquela colagem é gravado.

Todas as etapas podem rodar de novo sem problema. Na dúvida de onde parou, rode
\`conferir.sql\`: ele mostra o próximo passo.

Gerado por \`supabase/gerar-importacao.mjs\` — não edite à mão.
${[...arquivos, ...avulsos]
  .map(([nome, conteudo]) => {
    const [titulo, ...resto] = cabecalho(conteudo).filter((l) => l.trim() !== "");
    const t = titulo.replace(/^ARMAZÉM DO QUEIJO — (banco em etapas · )?/, "");
    return `\n## ${nome}\n\n**${t}**\n\n${resto.join("\n")}\n`;
  })
  .join("")}`;
fs.writeFileSync(path.join(ETAPAS, "LEIA-ME.md"), leiaMe);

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
fs.writeFileSync(path.join(AQUI, "importar-produtos.sql"), limpo(importar));

const instalar = junta(
  "instalação completa do banco, num arquivo só",
  [
    "São as etapas 1 a 6, a 8 (equipe) e a 9 (análises) da pasta supabase/etapas/, juntas. Prefira as etapas: são",
    "pequenas e, se alguma der erro, as anteriores já ficaram feitas.",
    "Serve para projeto novo e para projeto antigo restaurado; pode rodar de novo:",
    "não apaga nada e não desfaz o que foi mudado no painel.",
    `No fim aparece "Catálogo completo e fechado", com produtos_no_catalogo = ${N}.`,
  ],
  [...arquivos, ["etapa-8-equipe.sql", etapa8], ["etapa-9-analises.sql", etapa9]]
);
fs.writeFileSync(path.join(AQUI, "00-instalar-tudo.sql"), limpo(instalar));

console.log("etapas/:");
for (const [nome, conteudo] of [...arquivos, ...avulsos])
  console.log(`  ${nome.padEnd(34)} ${String(Math.round(Buffer.byteLength(limpo(conteudo)) / 1024)).padStart(3)} KB`);
console.log(`importar-produtos.sql  ${Math.round(Buffer.byteLength(limpo(importar)) / 1024)} KB`);
console.log(`00-instalar-tudo.sql   ${Math.round(Buffer.byteLength(limpo(instalar)) / 1024)} KB`);
const maior = Math.max(...itens.map((i) => Buffer.byteLength(comandoDoProduto(i))));
console.log(`maior comando de produto: ${maior} bytes`);
