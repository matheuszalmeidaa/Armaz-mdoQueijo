// Ajustes pedidos pelo dono e aplicados pelo servidor, na CONFIGURAÇÃO da loja
// ou no catálogo. Cada um roda UMA vez (fica anotado no banco); depois disso
// vale o que o dono fizer no painel — o ajuste não volta a mexer.
//
// NUNCA importar em componente de cliente.

import { espelhar, lerLinhas, linhaDe, type Db, type ProdutoBanco } from "./catalogo-servidor";
import { BAIRROS_ITABUNA_NAS_AREAS, TAXA_AREAS_ITABUNA } from "./bairros-itabuna";

type Obj = Record<string, unknown>;
type Ajuste = {
  id: string;
  /** Muda a configuração da loja; devolve true se mudou algo. */
  config?: (dados: Obj) => boolean;
  /** Mexe no catálogo; devolve quantos produtos gravou. */
  catalogo?: (db: Db) => Promise<number>;
};

// Tranças ao vinho: existem no ola.click, mas estão OCULTAS lá — não aparecem
// no cardápio, então a conferência automática não as traz. Dados e fotos lidos
// das fichas de lá em 30/12/2026. Sem a marca do ola.click: enquanto estiverem
// ocultas lá, a conferência as trata como produto criado aqui e não as esconde;
// se voltarem ao cardápio de lá, casam pelo endereço e passam a acompanhar.
const TRANCAS_AO_VINHO: (ProdutoBanco & Obj)[] = [
  {
    id: "tranca-ao-vinho",
    nome: "Trança ao Vinho",
    categoria: "Tábua de frios",
    icone: "tapas",
    img: "/produtos/tranca-ao-vinho.webp",
    tipo: "unidade",
    preco: 45,
    descricao:
      "Queijo Trança de Mussarela de vaca\ntrançadas manualmente uma a uma sendo um trabalho artesanal\nsendo banhados por um período no barril de vinho mineiro e assim trazendo uma excelente harmonização e sabor a mais além de uma cor maravilhosa por fora\n\nPeso em torno de 500 a 550 gramas",
    esgotado: true, // no ola.click está como esgotada
    // Logo depois da "Trança Defumada", como na ordem de lá.
    ordemCat: { "Tábua de frios": 10.5 },
  },
  {
    id: "tranca-vinho-sagrado-queijo",
    nome: "Trança vinho Sagrado Queijo",
    categoria: "Tábua de frios",
    icone: "tapas",
    img: "/produtos/tranca-vinho-sagrado-queijo.webp",
    tipo: "unidade",
    preco: 55,
    // Entre o "Grana Padano" e o "Provolone defumado Sagrado Queijo", como lá.
    ordemCat: { "Tábua de frios": 11.5 },
  },
];

const semAcento = (t: unknown) =>
  String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Cadastra os produtos que ainda não existem (nem pelo endereço, nem pelo nome). */
async function trazerProdutos(db: Db, produtos: (ProdutoBanco & Obj)[]): Promise<number> {
  const linhas = await lerLinhas(db);
  // Catálogo ainda não carregado neste banco: não há onde encaixar.
  if (!linhas.length) return 0;
  const ids = new Set(linhas.map((l) => l.app_id));
  const nomes = new Set(linhas.map((l) => semAcento(l.dados?.nome)));
  let ordem = linhas.reduce((m, l) => Math.max(m, Number(l.ordem) || 0), -1);
  const novos = produtos
    .filter((p) => !ids.has(p.id) && !nomes.has(semAcento(p.nome)))
    .map((p) => ({ ...linhaDe(p, ++ordem), cfg: {} }));
  if (!novos.length) return 0;
  const { error } = await db.from("produtos").upsert(novos, { onConflict: "app_id" });
  if (error) throw new Error(error.message);
  await espelhar(db);
  return novos.length;
}

const AJUSTES: Ajuste[] = [
  // 30/12/2026 — o dono pediu a retirada na loja desligada no site novo, como
  // está no ola.click. Para religar: Configurações → "Retirada na loja".
  {
    id: "2026-12-30-retirada-desligada",
    config: (dados) => {
      if (dados.retiradaAtiva === false) return false;
      dados.retiradaAtiva = false;
      return true;
    },
  },
  // 30/12/2026 — o dono pediu no catálogo daqui as tranças que estão ocultas
  // no ola.click. Para tirar ou esgotar: Produtos.
  { id: "2026-12-30-trancas-ao-vinho", catalogo: (db) => trazerProdutos(db, TRANCAS_AO_VINHO) },
  // 30/12/2026 — o dono pediu a taxa de entrega por BAIRRO (no ola.click era
  // por área desenhada no mapa). A tabela começa com os bairros de Itabuna que
  // ficam dentro das áreas de R$ 7,00 de lá. Só preenche se estiver vazia;
  // depois vale o que o dono fizer em Configurações → Taxa por bairro.
  {
    id: "2026-12-30-bairros-de-itabuna",
    config: (dados) => {
      if (Array.isArray(dados.bairros) && dados.bairros.length > 0) return false;
      dados.bairros = BAIRROS_ITABUNA_NAS_AREAS.map((nome) => ({ nome, taxa: TAXA_AREAS_ITABUNA, zonaId: "itabuna" }));
      return true;
    },
  },
  // 30/12/2026 — o dono pediu para fechar o catálogo HOJE: quem quiser comprar
  // hoje compra na loja física. Entra como dia personalizado fechado e sem
  // pedidos pelo site; amanhã a loja volta sozinha ao horário normal. Para
  // reabrir antes: Configurações → Dias personalizados → apagar o dia 30/12.
  {
    id: "2026-12-30-so-loja-fisica-hoje",
    config: (dados) => {
      const DIA = "2026-12-30";
      const outras = (Array.isArray(dados.excecoes) ? dados.excecoes : []).filter(
        (e) => !(typeof e === "object" && e !== null && (e as { data?: unknown }).data === DIA),
      );
      dados.excecoes = [
        ...outras,
        { data: DIA, aberto: false, abre: "09:00", fecha: "18:30", motivo: "Hoje as compras são só na loja física.", semPedidos: true },
      ];
      // "Aberta agora" marcada na mão passaria por cima do dia fechado.
      if (dados.modoLoja === "aberta") {
        dados.modoLoja = "auto";
        delete dados.abertaAte;
      }
      return true;
    },
  },
  // 30/12/2026 — o dono corrigiu o recado: fechado está só o DELIVERY; as duas
  // lojas (Centro e São Caetano) atendem hoje até as 18h. Só troca o texto do
  // dia que o ajuste acima criou; se o dono já apagou o dia, não faz nada.
  {
    id: "2026-12-30-recado-delivery-fechado",
    config: (dados) => {
      const dia = (Array.isArray(dados.excecoes) ? dados.excecoes : []).find(
        (e) => typeof e === "object" && e !== null && (e as { data?: unknown }).data === "2026-12-30" && (e as { semPedidos?: unknown }).semPedidos === true,
      ) as { motivo?: string } | undefined;
      if (!dia) return false;
      dia.motivo = "Hoje estamos fechados para delivery, porém nossas lojas físicas (Centro e São Caetano) estão abertas até as 18h.";
      return true;
    },
  },
  // 31/12/2026 — o dono pediu o catálogo fechado hoje e até domingo (03/01):
  // quatro dias sem pedidos pelo site. Na segunda (04/01) a loja volta sozinha
  // ao horário normal. O recado não fala das lojas físicas nem de quando volta
  // (o dono não informou o horário delas nestes dias e pediu para não anunciar
  // a volta). Para mudar o texto ou reabrir antes: Configurações → Dias
  // personalizados.
  {
    id: "2026-12-31-delivery-fechado-ate-domingo",
    config: (dados) => {
      const DIAS = ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
      const outras = (Array.isArray(dados.excecoes) ? dados.excecoes : []).filter(
        (e) => !(typeof e === "object" && e !== null && DIAS.includes(String((e as { data?: unknown }).data))),
      );
      dados.excecoes = [
        ...outras,
        ...DIAS.map((data) => ({ data, aberto: false, abre: "09:00", fecha: "18:30", motivo: "Estamos fechados para delivery.", semPedidos: true })),
      ];
      // "Aberta agora" marcada na mão passaria por cima dos dias fechados.
      if (dados.modoLoja === "aberta") {
        dados.modoLoja = "auto";
        delete dados.abertaAte;
      }
      return true;
    },
  },
];

const LINHA_AJUSTES = "ajustes";
const LINHA_CONFIG = "principal";
let conferido = false; // por instância do servidor: depois de tudo aplicado, não consulta mais

export async function aplicarAjustesPendentes(db: Db): Promise<number> {
  if (conferido) return 0;
  const anotados = await db.from("config_app").select("dados").eq("id", LINHA_AJUSTES).maybeSingle();
  if (anotados.error) return 0; // tenta de novo na próxima visita
  const lista = (anotados.data?.dados as Obj | undefined)?.feitos;
  const feitos = Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string") : [];
  const pendentes = AJUSTES.filter((a) => !feitos.includes(a.id));
  if (!pendentes.length) {
    conferido = true;
    return 0;
  }

  let mudou = 0;
  const concluidos: string[] = [];

  // --- configuração da loja (uma gravação só para todos os ajustes dela) ---
  const deConfig = pendentes.filter((a) => a.config);
  if (deConfig.length) {
    const cfg = await db.from("config_app").select("dados").eq("id", LINHA_CONFIG).maybeSingle();
    if (!cfg.error) {
      let gravou = true;
      // Loja que ainda não salvou a configuração: não há o que ajustar (e nada
      // de criar uma configuração pela metade).
      if (cfg.data?.dados && typeof cfg.data.dados === "object") {
        const dados = { ...(cfg.data.dados as Obj) };
        const n = deConfig.filter((a) => a.config!(dados)).length;
        if (n) {
          const { error } = await db.from("config_app").upsert({ id: LINHA_CONFIG, dados, atualizado_em: new Date().toISOString() });
          gravou = !error;
          if (gravou) mudou += n;
        }
      }
      if (gravou) concluidos.push(...deConfig.map((a) => a.id));
    }
  }

  // --- catálogo ---
  for (const a of pendentes.filter((x) => x.catalogo)) {
    try {
      mudou += await a.catalogo!(db);
      concluidos.push(a.id);
    } catch {
      // falhou agora: fica pendente e tenta de novo na próxima visita
    }
  }

  if (concluidos.length) {
    const { error } = await db
      .from("config_app")
      .upsert({ id: LINHA_AJUSTES, dados: { feitos: [...feitos, ...concluidos] }, atualizado_em: new Date().toISOString() });
    if (!error && concluidos.length === pendentes.length) conferido = true;
  }
  if (mudou) console.info(`ajustes pedidos pelo dono: ${mudou} aplicado(s)`);
  return mudou;
}
