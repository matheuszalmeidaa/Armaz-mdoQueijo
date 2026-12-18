"use client";

// "Leve também" que pensa: olha o que está no carrinho, escolhe o que combina e
// aprende, cliente a cliente (neste aparelho), que tipo de sugestão ele aceita.
//
// Quatro jeitos de sugerir (estratégias):
//   combina  — o que vai bem com o que está no carrinho: acompanhamentos que o
//              lojista escolheu, pares que saem juntos nos pedidos de verdade
//              (/api/combinados) e regras de harmonização (queijo → geleia, mel,
//              doce, salame, torrada...).
//   secao    — outro produto da mesma seção ("pra completar a tábua").
//   habitual — o que o cliente já comprou e ainda não pôs no carrinho.
//   novidade — o que ele nunca levou (novidades e complementos novos).
//
// Como num jogo, cada estratégia tem um placar por cliente: quantas vezes foi
// mostrada e quantas vezes ele adicionou. A cada visita sorteamos o peso de cada
// estratégia a partir desse placar (amostragem de Thompson): a que mais converte
// com ESSE cliente ganha mais espaço, e as outras ainda aparecem de vez em quando
// para o placar seguir aprendendo. Quem leva sugestão vê mais itens; quem nunca
// leva vê só 3. Cada item a mais no carrinho abre mais uma sugestão.

import { useEffect, useMemo, useState } from "react";
import { useCart } from "./cart";
import {
  getProduto,
  idsAcompanhamentos,
  naCategoria,
  precoBase,
  type Produto,
} from "./catalogo";
import { useCatalogo, useCfgMapa } from "./catalogo-store";
import { useEstoque } from "./estoque-store";
import { estaEsgotado } from "./badges";
import { historicoDoAparelho } from "./pedidos-store";
import {
  estiloDeCompra,
  ESTRATEGIAS_SUGESTAO,
  type Estilo,
  type EstrategiaSugestao,
} from "./perfil-compra";

export type Estrategia = EstrategiaSugestao;
export type Sugestao = { produto: Produto; estrategia: Estrategia; motivo: string };
type Combinados = Record<string, [string, number][]>;

// ---------------------------------------------------------------------------
// Grupos de produto e harmonização
// ---------------------------------------------------------------------------

type Grupo =
  | "queijo"
  | "charcutaria"
  | "geleia"
  | "doce"
  | "mel"
  | "torrada"
  | "pate"
  | "antepasto"
  | "pimenta"
  | "cafe"
  | "paoqueijo"
  | "congelado"
  | "risoto"
  | "outro";

const sem = (s?: string) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// A ordem importa: a primeira regra que bate no NOME decide ("geleia de pimenta"
// é geleia; "doce de leite de búfala" é doce; "pão de queijo" não é queijo).
const REGRAS: [Grupo, RegExp][] = [
  ["geleia", /geleia/],
  ["paoqueijo", /pao\s*(de\s*)?queijo|chipa/],
  ["queijo", /requeij|burrata/],
  ["congelado", /lasanha|pizza|escondidinho|quibe|congelad|catado/],
  ["pate", /\bpate\b|creme de |manteiga|trufad/],
  ["doce", /doce|goiabada|bananada|figo|marrom|cocada|melado|compota/],
  ["mel", /\bmel\b|favo/],
  ["cafe", /^cafe|cafe gourmet|cafe torrado|\bcafes\b/],
  ["charcutaria", /salame|\bcopa\b|lombo|bacon|panceta|guanciale|linguica|presunto|pastrami|charcutaria/],
  ["risoto", /risoto/],
  ["torrada", /torrada|grissini|tostata|canudinho|biscoito|crocante|cracker|desidratad|palito/],
  ["antepasto", /antepasto|tomate seco|pesto|sardella|azeitona|alcaparra|molho/],
  ["pimenta", /pimenta/],
  [
    "queijo",
    /queijo|parmes|provolone|gouda|minas|canastra|brie|camembert|gorgonzola|coalho|ricota|mucarela|mussarela|emmental|grana|cremosinho|boursin|feta|tetra|esmeralda|\bgoa\b|reino|cabra|ovelha|meia cura|tabua|lactose|bufala/,
  ],
];

const cacheGrupo = new Map<string, Grupo>();
export function grupoDe(p: Produto): Grupo {
  const chave = `${p.id}|${p.nome}|${p.categoria}`;
  const salvo = cacheGrupo.get(chave);
  if (salvo) return salvo;
  const nome = sem(p.nome);
  const cat = sem(p.categoria);
  const g =
    REGRAS.find(([, re]) => re.test(nome))?.[0] ??
    REGRAS.find(([, re]) => re.test(cat))?.[0] ??
    "outro";
  cacheGrupo.set(chave, g);
  return g;
}

// O que combina com cada grupo (peso 0..1). Queijo com goiabada é Romeu e
// Julieta; tábua pede geleia, mel, salame e torrada; café pede pão de queijo.
const COMPLEMENTOS: Record<Grupo, Partial<Record<Grupo, number>>> = {
  queijo: { geleia: 1, doce: 0.9, mel: 0.9, charcutaria: 0.85, torrada: 0.8, antepasto: 0.5, pimenta: 0.4, cafe: 0.3 },
  charcutaria: { queijo: 1, torrada: 0.8, antepasto: 0.7, pimenta: 0.6, geleia: 0.5 },
  geleia: { queijo: 1, torrada: 0.8, charcutaria: 0.5 },
  doce: { queijo: 1, cafe: 0.6, doce: 0.3 },
  mel: { queijo: 1, torrada: 0.6, cafe: 0.4 },
  torrada: { pate: 0.9, antepasto: 0.9, queijo: 0.8, geleia: 0.6 },
  pate: { torrada: 1, queijo: 0.5 },
  antepasto: { torrada: 1, queijo: 0.7, charcutaria: 0.6 },
  pimenta: { charcutaria: 0.8, queijo: 0.7, paoqueijo: 0.4 },
  cafe: { paoqueijo: 1, doce: 0.8, queijo: 0.6 },
  paoqueijo: { cafe: 1, pate: 0.5, doce: 0.4 },
  congelado: { paoqueijo: 0.6, queijo: 0.5, congelado: 0.4 },
  risoto: { queijo: 0.9, charcutaria: 0.4 },
  outro: { queijo: 0.5 },
};

// Vai numa tábua de frios? Queijo e embutido curado (salame, copa, lombo...);
// linguiça e bacon são de cozinhar, não de tábua.
const CURADO = /salame|\bcopa\b|lombo|presunto|pastrami/;
function vaiNaTabua(p: Produto): boolean {
  const g = grupoDe(p);
  return g === "queijo" || (g === "charcutaria" && CURADO.test(sem(p.nome)));
}

// Quanto o produto B tem a ver com A — usado no "Veja também em vídeo": mesmo
// tipo e mesma seção primeiro ("Tetra e afins"), depois o que combina com A.
export function notaDeRelacao(a: Produto, b: Produto): number {
  const ga = grupoDe(a);
  const gb = grupoDe(b);
  const cats = [a.categoria, ...(a.categoriasExtras ?? [])].filter(Boolean);
  const mesmaSecao = cats.some((c) => naCategoria(b, c));
  if (ga === gb) return mesmaSecao ? 2 : 1.4;
  const w = COMPLEMENTOS[ga][gb] ?? 0;
  if (w > 0) return 0.5 + w;
  return mesmaSecao ? 0.6 : 0.2;
}

// "Queijo Reino (Cuia)" → "Queijo Reino"; "Goiabada Zélia Cremosa 400g" → "Goiabada Zélia Cremosa".
function curto(nome: string): string {
  const s = nome
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(peso|aprox\.?|fracionad[oa]|frac)\b.*$/i, " ")
    .replace(/\s+\d.*$/, " ")
    .replace(/\s+/g, " ")
    .trim();
  const tres = s.split(" ").slice(0, 3).join(" ") || nome;
  return tres.length > 24 ? `${tres.slice(0, 22).trim()}…` : tres;
}

// ---------------------------------------------------------------------------
// Placar do cliente (fica neste aparelho; nada vai para o servidor)
// ---------------------------------------------------------------------------

type Placar = Record<Estrategia, number>;
export type PerfilSugestoes = {
  v: 1;
  vistos: Placar;
  adds: Placar;
  cliques: Placar;
  verMais: number;
};

const PERFIL_KEY = "armazem-perfil-sugestoes";
const VISTOS_SESSAO = "armazem-sugestoes-vistas";
const SEMENTE_SESSAO = "armazem-sugestoes-semente";

const zero = (): Placar => ({ combina: 0, secao: 0, habitual: 0, novidade: 0 });
const perfilVazio = (): PerfilSugestoes => ({
  v: 1,
  vistos: zero(),
  adds: zero(),
  cliques: zero(),
  verMais: 0,
});
const soma = (p: Placar) => ESTRATEGIAS_SUGESTAO.reduce((s, e) => s + (p[e] || 0), 0);

export function lerPerfil(): PerfilSugestoes {
  if (typeof window === "undefined") return perfilVazio();
  try {
    const p = JSON.parse(localStorage.getItem(PERFIL_KEY) || "null");
    if (p && p.v === 1)
      return {
        v: 1,
        vistos: { ...zero(), ...p.vistos },
        adds: { ...zero(), ...p.adds },
        cliques: { ...zero(), ...p.cliques },
        verMais: Number(p.verMais) || 0,
      };
  } catch {}
  return perfilVazio();
}

function salvarPerfil(p: PerfilSugestoes) {
  // Memória curta: passou de 300 vistas, o placar inteiro cai pela metade. O
  // gosto de hoje pesa mais que o de meses atrás.
  if (soma(p.vistos) > 300) {
    for (const e of ESTRATEGIAS_SUGESTAO) {
      p.vistos[e] /= 2;
      p.adds[e] /= 2;
      p.cliques[e] /= 2;
    }
    p.verMais /= 2;
  }
  try {
    localStorage.setItem(PERFIL_KEY, JSON.stringify(p));
  } catch {}
}

function mexer(fn: (p: PerfilSugestoes) => void) {
  if (typeof window === "undefined") return;
  const p = lerPerfil();
  fn(p);
  salvarPerfil(p);
}

// Conta cada sugestão uma vez por visita (recarregar a página não infla o placar).
export function registrarVistas(lista: Sugestao[]) {
  if (typeof window === "undefined" || lista.length === 0) return;
  let ja: string[] = [];
  try {
    ja = JSON.parse(sessionStorage.getItem(VISTOS_SESSAO) || "[]");
  } catch {}
  const vistos = new Set(ja);
  const novas = lista.filter((s) => !vistos.has(`${s.estrategia}:${s.produto.id}`));
  if (novas.length === 0) return;
  mexer((p) => {
    for (const s of novas) p.vistos[s.estrategia] += 1;
  });
  for (const s of novas) vistos.add(`${s.estrategia}:${s.produto.id}`);
  try {
    sessionStorage.setItem(VISTOS_SESSAO, JSON.stringify([...vistos].slice(-300)));
  } catch {}
}
export const registrarAdicao = (e: Estrategia) => mexer((p) => void (p.adds[e] += 1));
export const registrarClique = (e: Estrategia) => mexer((p) => void (p.cliques[e] += 1));
export const registrarVerMais = () => mexer((p) => void (p.verMais += 1));

// De cada 100 sugestões mostradas, quantas o cliente aceita (clique vale 0,3).
export function propensao(p: PerfilSugestoes): { taxa: number; vistos: number } {
  const vistos = soma(p.vistos);
  const sucesso = soma(p.adds) + 0.3 * soma(p.cliques);
  return { taxa: (sucesso + 1) / (vistos + 5), vistos };
}

// ---------------------------------------------------------------------------
// Sorteio (Thompson): Beta por estratégia, com semente fixa na visita para a
// lista não ficar trocando de lugar enquanto o cliente olha.
// ---------------------------------------------------------------------------

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(r: () => number) {
  const u = Math.max(r(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}
function gama(k: number, r: () => number): number {
  if (k < 1) return gama(k + 1, r) * Math.pow(Math.max(r(), 1e-12), 1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normal(r);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
function beta(a: number, b: number, r: () => number) {
  const x = gama(a, r);
  const y = gama(b, r);
  return x / (x + y);
}

function sementeDaVisita(): number {
  if (typeof window === "undefined") return 1;
  try {
    const s = Number(sessionStorage.getItem(SEMENTE_SESSAO));
    if (s) return s;
    const nova = 1 + Math.floor(Math.random() * 2_000_000_000);
    sessionStorage.setItem(SEMENTE_SESSAO, String(nova));
    return nova;
  } catch {
    return 1 + Math.floor(Math.random() * 2_000_000_000);
  }
}

// Ponto de partida de cada estratégia (antes de o cliente ter placar), conforme
// o estilo dele: o fiel começa vendo mais "o de sempre"; o explorador, mais
// novidade. É como um placar inicial de ~30 jogadas: firme o bastante para o
// começo não ser aleatório, leve o bastante para o cliente virar o jogo rápido.
const PRIORI: Record<Estilo, Record<Estrategia, [number, number]>> = {
  novo: { combina: [9, 21], secao: [5, 20], habitual: [1, 19], novidade: [3, 27] },
  misto: { combina: [9, 21], secao: [5, 20], habitual: [6, 18], novidade: [5, 25] },
  fiel: { combina: [9, 21], secao: [4, 24], habitual: [12, 12], novidade: [2, 28] },
  explorador: { combina: [9, 21], secao: [7, 18], habitual: [2, 28], novidade: [10, 20] },
};

export function pesosDoCliente(
  perfil: PerfilSugestoes,
  estilo: Estilo,
  semente: number
): Record<Estrategia, number> {
  const r = mulberry32(semente);
  const pesos = zero();
  for (const e of ESTRATEGIAS_SUGESTAO) {
    const [a, b] = PRIORI[estilo][e];
    const sucesso = perfil.adds[e] + 0.3 * perfil.cliques[e];
    pesos[e] = beta(a + sucesso, b + Math.max(0, perfil.vistos[e] - sucesso), r);
  }
  return pesos;
}

// 3 sugestões para 1 item no carrinho, +1 a cada item diferente a mais; quem
// costuma levar sugestão ganha mais uma; quem nunca leva fica em 3.
export function quantasSugestoes(itensDistintos: number, perfil: PerfilSugestoes, extra = 0): number {
  let n = 3 + Math.max(0, itensDistintos - 1);
  const { taxa, vistos } = propensao(perfil);
  if (vistos >= 6 && taxa >= 0.2) n += 1;
  if (perfil.verMais > 0) n += 1;
  if (vistos >= 15 && taxa < 0.04) n = 3;
  return Math.min(8, n) + Math.max(0, extra);
}

// ---------------------------------------------------------------------------
// Montagem da lista
// ---------------------------------------------------------------------------

type Entrada = {
  carrinho: { produtoId: string; precoLinha: number }[];
  catalogo: Produto[];
  disponivel: (p: Produto) => boolean;
  precisaEscolher: (p: Produto) => boolean;
  pares: Combinados;
  maisPedidos: string[];
  historico: string[][]; // cestas do aparelho, da mais antiga para a mais nova
  pesos: Record<Estrategia, number>;
  quantas: number;
};

type Candidato = { p: Produto; nota: number; motivo: string };

function intercalarPorGrupo(fila: Candidato[]): Candidato[] {
  const porGrupo = new Map<Grupo, Candidato[]>();
  for (const c of fila) {
    const g = grupoDe(c.p);
    const lista = porGrupo.get(g);
    if (lista) lista.push(c);
    else porGrupo.set(g, [c]);
  }
  const filas = [...porGrupo.values()]; // na ordem do melhor de cada tipo
  const saida: Candidato[] = [];
  for (let i = 0; saida.length < fila.length; i++)
    for (const f of filas) if (f[i]) saida.push(f[i]);
  return saida;
}

export function montarSugestoes(e: Entrada): { lista: Sugestao[]; temMais: boolean } {
  const noCarrinho = new Set(e.carrinho.map((i) => i.produtoId));
  const total = e.carrinho.reduce((s, i) => s + (i.precoLinha || 0), 0);
  const popular = new Set(e.maisPedidos);

  // Itens do carrinho, o mais recente primeiro (é o que o cliente acabou de escolher).
  const vistosNoCarrinho = new Set<string>();
  const doCarrinho: Produto[] = [];
  for (const i of [...e.carrinho].reverse()) {
    if (vistosNoCarrinho.has(i.produtoId)) continue;
    vistosNoCarrinho.add(i.produtoId);
    const p = getProduto(i.produtoId);
    if (p) doCarrinho.push(p);
  }
  if (doCarrinho.length === 0) return { lista: [], temMais: false };

  const vezesComprou = new Map<string, number>();
  const ultimaVez = new Map<string, number>();
  e.historico.forEach((cesta, idx) => {
    for (const id of cesta) {
      vezesComprou.set(id, (vezesComprou.get(id) ?? 0) + 1);
      ultimaVez.set(id, idx);
    }
  });

  // Ajuste fino da nota: complemento mais barato que o carrinho sai mais fácil;
  // o que dá pra adicionar com um toque também; e os mais pedidos da casa.
  const ajuste = (p: Produto) => {
    let f = 1;
    const v = precoBase(p);
    if (total > 0) f *= v <= total * 0.5 ? 1 : v <= total ? 0.85 : 0.6;
    if (e.precisaEscolher(p)) f *= 0.8;
    if (popular.has(p.id)) f *= 1.15;
    return f;
  };

  const listas: Record<Estrategia, Map<string, Candidato>> = {
    combina: new Map(),
    secao: new Map(),
    habitual: new Map(),
    novidade: new Map(),
  };
  const por = (s: Estrategia, p: Produto | undefined, nota: number, motivo: string) => {
    if (!p || noCarrinho.has(p.id) || !e.disponivel(p)) return;
    const n = nota * ajuste(p);
    const atual = listas[s].get(p.id);
    if (!atual || n > atual.nota) listas[s].set(p.id, { p, nota: n, motivo });
  };

  // combina
  doCarrinho.forEach((a, ordem) => {
    const peso = 1 - Math.min(ordem, 4) * 0.08;
    const nome = curto(a.nome);
    idsAcompanhamentos(a).forEach((id, i) =>
      por("combina", getProduto(id), (3 - i * 0.1) * peso, `Combina com ${nome}`)
    );
    for (const [id, nota] of e.pares[a.id] ?? [])
      por("combina", getProduto(id), (1.5 + nota) * peso, `Sai muito junto com ${nome}`);
    const comp = COMPLEMENTOS[grupoDe(a)];
    for (const p of e.catalogo) {
      const w = comp[grupoDe(p)];
      if (w) por("combina", p, w * peso, `Combina com ${nome}`);
    }
  });

  // secao — "pra completar a tábua": quem leva um queijo (ou um salame) para a
  // tábua leva outro da mesma seção. Dois doces ou duas goiabadas, não.
  doCarrinho.forEach((a, ordem) => {
    if (!vaiNaTabua(a)) return;
    const peso = 1 - Math.min(ordem, 4) * 0.08;
    const cats = [a.categoria, ...(a.categoriasExtras ?? [])].filter(Boolean);
    const pa = precoBase(a);
    for (const p of e.catalogo) {
      if (!vaiNaTabua(p)) continue;
      const mesmaSecao = cats.some((c) => naCategoria(p, c));
      const mesmoTipo = grupoDe(p) === grupoDe(a);
      if (!mesmaSecao && !mesmoTipo) continue;
      const pb = precoBase(p);
      const perto = pa > 0 && pb > 0 ? 1 - Math.abs(pb - pa) / Math.max(pa, pb) : 0.5;
      // mesma seção vale mais; queijo de outra seção ainda entra, com nota menor
      por("secao", p, (mesmaSecao ? 1 : 0.6) * (1 + perto * 0.5) * peso, "Pra completar a tábua");
    }
  });

  // habitual — o de sempre
  const ultimaCesta = Math.max(1, e.historico.length - 1);
  for (const [id, vezes] of vezesComprou) {
    const recente = (ultimaVez.get(id) ?? 0) / ultimaCesta;
    por("habitual", getProduto(id), vezes + recente, vezes >= 2 ? "Você sempre leva" : "Você já levou");
  }

  // novidade — o que ele nunca levou
  const gruposCarrinho = doCarrinho.map(grupoDe);
  for (const p of e.catalogo) {
    if (vezesComprou.has(p.id)) continue;
    const w = Math.max(0, ...gruposCarrinho.map((g) => COMPLEMENTOS[g][grupoDe(p)] ?? 0));
    if (p.novidade || sem(p.categoria) === "novidades") por("novidade", p, 2 + w, "Novidade pra provar");
    else if (e.historico.length > 0 && w > 0) por("novidade", p, w * 0.8, "Você ainda não provou");
  }

  // Divide as vagas entre as estratégias pelo peso sorteado (método D'Hondt):
  // a melhor fica com a 1ª vaga e com mais vagas, sem tomar todas.
  const ordenadas = Object.fromEntries(
    ESTRATEGIAS_SUGESTAO.map((s) => {
      const fila = [...listas[s].values()].sort((a, b) => b.nota - a.nota);
      // "Combina" e "novidade" alternam os tipos (geleia, doce, mel, salame...):
      // o melhor de cada tipo primeiro, depois o 2º de cada, e assim por diante.
      return [s, s === "combina" || s === "novidade" ? intercalarPorGrupo(fila) : fila];
    })
  ) as Record<Estrategia, Candidato[]>;
  const usados = new Set<string>();
  const gruposUsados = new Map<Grupo, number>();
  const pegas = zero();
  const lista: Sugestao[] = [];
  const restantes = (s: Estrategia) => ordenadas[s].filter((c) => !usados.has(c.p.id));
  while (lista.length < e.quantas) {
    let melhor: Estrategia | null = null;
    let credito = -1;
    for (const s of ESTRATEGIAS_SUGESTAO) {
      if (restantes(s).length === 0) continue;
      const c = e.pesos[s] / (pegas[s] + 1);
      if (c > credito) {
        credito = c;
        melhor = s;
      }
    }
    if (!melhor) break;
    // Variedade: entre os 8 melhores desta estratégia, o primeiro de um tipo
    // que ainda não apareceu (geleia, doce, mel...); senão, o melhor mesmo.
    const fila = restantes(melhor);
    const cand =
      fila.slice(0, 8).find((c) => !gruposUsados.has(grupoDe(c.p))) ?? fila[0];
    usados.add(cand.p.id);
    gruposUsados.set(grupoDe(cand.p), (gruposUsados.get(grupoDe(cand.p)) ?? 0) + 1);
    pegas[melhor] += 1;
    lista.push({ produto: cand.p, estrategia: melhor, motivo: cand.motivo });
  }

  // Sobrou vaga (catálogo pequeno, nada combina): mais pedidos da casa.
  if (lista.length < e.quantas) {
    const extras = [
      ...e.maisPedidos.map((id) => getProduto(id)),
      ...e.catalogo.filter((p) => p.tipo === "unidade"),
    ];
    for (const p of extras) {
      if (lista.length >= e.quantas) break;
      if (!p || usados.has(p.id) || noCarrinho.has(p.id) || !e.disponivel(p)) continue;
      usados.add(p.id);
      lista.push({
        produto: p,
        estrategia: "combina",
        motivo: popular.has(p.id) ? "Mais pedido da casa" : "Leve também",
      });
    }
  }

  const candidatos = new Set<string>();
  for (const s of ESTRATEGIAS_SUGESTAO) for (const id of listas[s].keys()) candidatos.add(id);
  return { lista, temMais: candidatos.size > lista.length };
}

// ---------------------------------------------------------------------------
// Hook do carrinho
// ---------------------------------------------------------------------------

let paresGuardados: Combinados | null = null;
let paresBaixando: Promise<Combinados> | null = null;
function baixarPares(): Promise<Combinados> {
  if (paresGuardados) return Promise.resolve(paresGuardados);
  if (!paresBaixando)
    paresBaixando = fetch("/api/combinados")
      .then((r) => (r.ok ? r.json() : { pares: {} }))
      .then((j: { pares?: Combinados }) => {
        paresGuardados = j?.pares ?? {};
        return paresGuardados;
      })
      .catch(() => {
        paresBaixando = null; // falha de rede: tenta de novo na próxima vez
        return {};
      });
  return paresBaixando;
}

type Contexto = { historico: string[][]; perfil: PerfilSugestoes; semente: number };

export function useSugestoesCarrinho(extra = 0): { lista: Sugestao[]; temMais: boolean } {
  const { itens } = useCart();
  const catalogo = useCatalogo();
  const cfgMapa = useCfgMapa();
  const estoque = useEstoque(); // re-renderiza quando o estoque muda (esgotado some)
  const [pares, setPares] = useState<Combinados>(paresGuardados ?? {});
  // Lido uma vez ao abrir o carrinho: o placar novo vale para a próxima visita,
  // para a lista não pular enquanto o cliente olha. (No servidor não há
  // carrinho — os itens vêm do aparelho —, então nada é mostrado antes disso.)
  const [ctx] = useState<Contexto | null>(() =>
    typeof window === "undefined"
      ? null
      : { historico: historicoDoAparelho(), perfil: lerPerfil(), semente: sementeDaVisita() }
  );

  useEffect(() => {
    let vivo = true;
    baixarPares().then((p) => {
      if (vivo) setPares(p);
    });
    return () => {
      vivo = false;
    };
  }, []);


  return useMemo(() => {
    if (!ctx || catalogo.length === 0 || itens.length === 0) return { lista: [], temMais: false };
    const { estilo } = estiloDeCompra(ctx.historico);
    const distintos = new Set(itens.map((i) => i.produtoId)).size;
    return montarSugestoes({
      carrinho: itens,
      catalogo,
      disponivel: (p) => !cfgMapa[p.id]?.oculto && !estaEsgotado(p.id, p),
      precisaEscolher: (p) => p.tipo === "peso" || (cfgMapa[p.id]?.variantes?.length ?? 0) > 0,
      pares,
      maisPedidos: estoque.maisPedidos ?? [],
      historico: ctx.historico,
      pesos: pesosDoCliente(ctx.perfil, estilo, ctx.semente),
      quantas: quantasSugestoes(distintos, ctx.perfil, extra),
    });
  }, [ctx, catalogo, cfgMapa, estoque, itens, pares, extra]);
}
