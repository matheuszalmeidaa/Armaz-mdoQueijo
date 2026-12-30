// Conferência do nosso catálogo com o cardápio de HOJE do ola.click.
//
// Enquanto o catálogo novo não é lançado, quem vende é o ola.click: é lá que a
// loja marca o que esgotou, tira o que acabou e põe o que chegou. Esta
// conferência lê o cardápio público de lá (uma página só) e diz o que mudou em
// relação ao nosso catálogo. Nada é gravado aqui sem o dono marcar e confirmar.
//
// O que cada grupo faz no nosso catálogo:
//   esgotaram   → marca "esgotado"
//   voltaram    → tira o "esgotado"
//                 (os dois só quando o estado MUDOU lá desde a última
//                 conferência: o que o dono marca à mão no painel fica como ele
//                 deixou — ver "divergem")
//   saíram      → oculta na loja (o produto continua no painel)
//   reaparecem  → volta a mostrar o que esta conferência tinha ocultado
//   pesos       → mesmo produto com outro peso no nome: atualiza nome e preço
//   preços      → usa o preço (e as variações) de lá
//   novos       → cadastra o produto
//   ordem       → categorias e produtos na mesma ordem do cardápio de lá (e cada
//                 produto nas mesmas categorias)
//
// NUNCA importar em componente de cliente.

import indice from "./ola-indice.json";
import { espelhar, lerLinhas, linhaDe, type Db, type LinhaCatalogo, type ProdutoBanco } from "./catalogo-servidor";

export const LOJA_OLA = "https://armazem-do-queijo.ola.click";

// ---------------------------------------------------------------------------
// 1) Ler o cardápio
// ---------------------------------------------------------------------------

type VarianteOla = { nome: string; preco: number; precoDe: number; disponivel: boolean; posicao: number };
export type BrutoOla = {
  slug: string;
  nome: string;
  descricao: string;
  posicao: number;
  catSlug: string;
  catNome: string;
  catPos: number;
  fotos: string[];
  variantes: VarianteOla[];
};

type Obj = Record<string, unknown>;
const ehObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const txt = (v: unknown) => (typeof v === "string" ? v : "");

/** Desfaz o formato compacto em que a página do ola.click embute os dados (Nuxt 3). */
export function resolverNuxt(d: unknown[]): unknown {
  const cache = new Map<number, unknown>();
  const MARCAS = new Set(["Reactive", "ShallowReactive", "Ref", "ShallowRef", "skipHydrate"]);
  const OUTRAS = new Set(["EmptyRef", "EmptyShallowRef", "NuxtError", "Set", "Map", "Date", "null", "Island", "payload-urls", "BigInt", "RegExp", "Object", "Error"]);
  const r = (i: unknown, prof: number): unknown => {
    if (typeof i !== "number" || !Number.isInteger(i)) return i;
    if (i < 0 || i >= d.length) return null;
    if (cache.has(i)) return cache.get(i);
    if (prof > 60) return null;
    const v = d[i];
    if (ehObj(v)) {
      const out: Obj = {};
      cache.set(i, out);
      for (const [k, x] of Object.entries(v)) out[k] = r(x, prof + 1);
      return out;
    }
    if (Array.isArray(v)) {
      const marca = typeof v[0] === "string" ? v[0] : "";
      if (MARCAS.has(marca) && v.length > 1) {
        const out = r(v[1], prof + 1);
        cache.set(i, out);
        return out;
      }
      if (marca === "Set") {
        const out = v.slice(1).map((x) => r(x, prof + 1));
        cache.set(i, out);
        return out;
      }
      if (marca === "Date") return v.length > 1 ? v[1] : null;
      if (OUTRAS.has(marca)) return null;
      const out: unknown[] = [];
      cache.set(i, out);
      for (const x of v) out.push(r(x, prof + 1));
      return out;
    }
    cache.set(i, v);
    return v;
  };
  return r(0, 0);
}

/** Tira os produtos visíveis do HTML da página /products do ola.click. */
export function lerCardapio(html: string): BrutoOla[] {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("A página do ola.click veio sem os dados do cardápio.");
  let raiz: unknown;
  try {
    raiz = resolverNuxt(JSON.parse(m[1]) as unknown[]);
  } catch {
    throw new Error("Não foi possível ler os dados do cardápio do ola.click.");
  }
  const lojaCats = ehObj(raiz) && ehObj(raiz.pinia) && ehObj(raiz.pinia.productsCategories) ? raiz.pinia.productsCategories : null;
  const cats = lojaCats
    ? Array.isArray(lojaCats.originalProductsCategories) && lojaCats.originalProductsCategories.length
      ? lojaCats.originalProductsCategories
      : lojaCats.productsCategories
    : null;
  if (!Array.isArray(cats)) throw new Error("O ola.click mudou o formato do cardápio.");

  const brutos: BrutoOla[] = [];
  cats.forEach((c, i) => {
    if (!ehObj(c) || c.visible === false || !Array.isArray(c.products)) return;
    for (const p of c.products) {
      if (!ehObj(p) || p.visible === false) continue;
      const nome = txt(p.name).trim();
      const slug = txt(p.slug).trim();
      if (!nome || !slug) continue;
      const variantes = (Array.isArray(p.product_variants) ? p.product_variants : [])
        .filter(ehObj)
        .map((v, j) => ({
          nome: txt(v.name),
          preco: num(v.price),
          precoDe: num(v.original_price),
          // No ola.click, variação esgotada vem com estoque 0 (conferido com as fichas completas).
          disponivel: num(v.stock) > 0,
          posicao: v.position == null ? j : num(v.position),
        }));
      if (!variantes.length) continue;
      const fotos = (Array.isArray(p.images) ? p.images : [])
        .filter(ehObj)
        .sort((a, b) => num(a.position) - num(b.position))
        .map((im) => txt(im.image_url))
        .filter((u) => /^https:\/\/[a-z0-9.-]+\.olaclick\.app\//.test(u))
        .slice(0, 4);
      brutos.push({
        slug,
        nome,
        descricao: txt(p.description),
        posicao: num(p.position),
        catSlug: txt(c.slug),
        catNome: txt(c.name),
        catPos: c.position == null ? i : num(c.position),
        fotos,
        variantes,
      });
    }
  });
  return brutos;
}

export async function baixarCardapio(): Promise<BrutoOla[]> {
  let r: Response;
  try {
    r = await fetch(`${LOJA_OLA}/products`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Accept-Language": "pt-BR,pt;q=0.9",
        Accept: "text/html",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new Error("O ola.click não respondeu. Tente de novo em instantes.");
  }
  if (!r.ok) throw new Error(`O ola.click respondeu com erro (${r.status}).`);
  return lerCardapio(await r.text());
}

// ---------------------------------------------------------------------------
// 2) Montar no formato do nosso catálogo (mesmas regras da importação de 12/12)
// ---------------------------------------------------------------------------

const NOME_CAT: Record<string, string> = {
  "cafe-gourmet": "Café gourmet", novidades: "Novidades", promocao: "Promoção", coalho: "Coalho",
  "tabua-de-frios": "Tábua de frios", congelados: "Congelados", "queijo-casca-florida": "Queijo casca florida",
  "desidratadogrissini-risoto": "Desidratados, grissini e risoto", trufadopatesmanteiga: "Trufados, patês e manteigas",
  "charcutaria-defumado": "Charcutaria e defumados", geleias: "Geleias", "queijos-para-o-dia-a-dia": "Queijos para o dia a dia",
  "queijo-canastra": "Queijo Canastra", "queijo-cabra": "Queijo de cabra", "queijo-meia-cura": "Queijo meia cura",
  "queijo-bufala": "Queijo de búfala", parmesao: "Parmesão", "zero-lactose": "Zero lactose",
  "zero-acucar-e-zero-lactose": "Zero açúcar e zero lactose", "zero-acucar": "Zero açúcar", "pao-de-queijo": "Pão de queijo",
  "molhos-antepastos": "Molhos e antepastos", doces: "Doces", mel: "Mel", "queijo-ovelha": "Queijo de ovelha", pimentas: "Pimentas",
};
const ICONE_CAT: Record<string, string> = {
  "cafe-gourmet": "coffee", novidades: "new_releases", promocao: "sell", coalho: "nutrition",
  "tabua-de-frios": "tapas", congelados: "ac_unit", "desidratadogrissini-risoto": "grain",
  trufadopatesmanteiga: "breakfast_dining", "charcutaria-defumado": "kebab_dining", geleias: "kitchen",
  "zero-lactose": "eco", "zero-acucar-e-zero-lactose": "eco", "zero-acucar": "eco", "pao-de-queijo": "bakery_dining",
  "molhos-antepastos": "soup_kitchen", doces: "cake", mel: "water_drop", pimentas: "local_fire_department",
};
// Categorias "de vitrine/filtro": se o produto também está numa categoria de
// verdade, essa é a principal e estas entram como extras.
const SECUNDARIAS = new Set(["promocao", "novidades", "zero-lactose", "zero-acucar", "zero-acucar-e-zero-lactose"]);

/** Categoria que ainda não conhecemos: usa o nome de lá, sem ficar TODO EM MAIÚSCULAS. */
function nomeDaCategoria(slug: string, nome: string) {
  if (NOME_CAT[slug]) return NOME_CAT[slug];
  const limpo = nome.replace(/\s+/g, " ").trim().toLowerCase();
  return limpo ? limpo.charAt(0).toUpperCase() + limpo.slice(1) : "Outros";
}

export const chaveNome = (n: string) =>
  n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\(\s*copy\s*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Nome sem o peso/medida: "Gouda Vila Caipira aprox 370g" e "... aprox 360g" dão a mesma chave. */
export const chaveSemPeso = (n: string) =>
  chaveNome(
    n
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\d+(?:[.,]\d+)?\s*(?:kg|kilos?|quilos?|gramas?|grs?|g|ml|l|un|und|unid)\b\.?/g, " ")
      .replace(/\b\d+(?:[.,]\d+)?\b/g, " ")
  );

/** Peso escrito no nome, em gramas ("aprox 370g" → 370, "1,2 kg" → 1200). 0 se não houver. */
export function pesoNoNome(n: string): number {
  const t = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const kg = t.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|quilos?)\b/);
  if (kg) return Math.round(Number(kg[1].replace(",", ".")) * 1000);
  const g = t.match(/(\d+(?:[.,]\d+)?)\s*(?:gramas?|grs?|g)\b/);
  if (!g) return 0;
  const v = Number(g[1].replace(",", "."));
  return v < 10 ? Math.round(v * 1000) : Math.round(v); // "0,300g" é quilo escrito como grama
}

function limparNome(n: string) {
  let s = n.replace(/\(\s*copy\s*\)/gi, "").replace(/\s+/g, " ").trim();
  if (/^[a-zà-ú]{2,}(\s|$)/.test(s)) s = s.charAt(0).toUpperCase() + s.slice(1);
  return s;
}

/** "0,250g" / "200 gramas" / "1 Kilo" → rótulo de peso padrão. */
function limparVariacao(n: string) {
  const bruto = n.replace(/\s+/g, " ").trim();
  let m = bruto.match(/^0[.,](\d{2,3})\s*(g|kg|k)?$/i);
  if (m) return `${Number(m[1].padEnd(3, "0"))} g`;
  if ((m = bruto.match(/^(\d+)\s*(g|gr|grs|gramas|grama)$/i))) return `${Number(m[1])} g`;
  if ((m = bruto.match(/^(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilos|quilo|quilos)$/i))) return `${m[1].replace(".", ",")} kg`;
  return bruto.charAt(0).toUpperCase() + bruto.slice(1);
}

function limparDescricao(d: string) {
  const s = d.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  return s || undefined;
}

type VarianteNossa = { id: string; nome: string; preco?: number; codigoBarras?: string; descricao?: string; fotoUrl?: string };
export type ItemOla = {
  id: string; // o endereço do produto no ola.click
  nome: string;
  categoria: string;
  esgotado: boolean;
  preco: number;
  precoAntigo?: number;
  variantes: { nome: string; preco: number }[]; // só quando há mais de uma
  produto: Obj; // pronto para virar um produto novo no nosso catálogo
  cfg: Obj;
  ordem: number; // posição no cardápio inteiro (0 = o primeiro produto da primeira categoria)
  link: string; // a página pública do produto lá
  extras: string[]; // as outras categorias em que aparece lá
  ordemCat: Record<string, number>; // posição dentro de cada categoria
};

const FOTOS_LOCAIS = (indice as { fotos: Record<string, string[]> }).fotos;
const IDS_CONHECIDOS = new Set((indice as { ids: string[] }).ids);

export function montar(brutos: BrutoOla[]): ItemOla[] {
  // Junta os repetidos (mesmo nome em categorias diferentes): é UM produto.
  const grupos = new Map<string, BrutoOla[]>();
  for (const b of brutos) {
    const k = chaveNome(b.nome);
    if (!k) continue;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k)!.push(b);
  }
  // Posição de cada produto dentro de cada categoria, como aparece na tela de
  // lá (a lista de cada categoria já vem nessa ordem; a "position" confirma).
  const daCategoria = new Map<string, BrutoOla[]>();
  for (const b of brutos) daCategoria.set(b.catSlug, [...(daCategoria.get(b.catSlug) ?? []), b]);
  const lugar = new Map<BrutoOla, number>();
  for (const lista of daCategoria.values())
    lista
      .map((b, i) => ({ b, i }))
      .sort((x, y) => x.b.posicao - y.b.posicao || x.i - y.i)
      .forEach((x, i) => lugar.set(x.b, i));

  const itens: (Omit<ItemOla, "ordem"> & { _cat: number; _pos: number })[] = [];
  const idsUsados = new Set<string>();
  for (const grupo of grupos.values()) {
    grupo.sort((a, b) => Number(SECUNDARIAS.has(a.catSlug)) - Number(SECUNDARIAS.has(b.catSlug)) || a.catPos - b.catPos);
    const p = grupo[0];
    const nome = limparNome(p.nome);
    const slugsCats = [...new Set(grupo.map((g) => g.catSlug))];
    const extras = slugsCats.filter((s) => s !== p.catSlug).map((s) => nomeDaCategoria(s, grupo.find((g) => g.catSlug === s)!.catNome));

    let id = p.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").replace(/-copy$/, "") || "produto";
    for (let n = 2, base = id; idsUsados.has(id); n++) id = `${base}-${n}`;
    idsUsados.add(id);

    const variantes = p.variantes.slice().sort((a, b) => a.posicao - b.posicao);
    const disponiveis = variantes.filter((v) => v.disponivel);
    const esgotado = disponiveis.length === 0;
    const base = disponiveis.length ? disponiveis : variantes;

    const categoria = nomeDaCategoria(p.catSlug, p.catNome);
    const produto: Obj = {
      id,
      nome,
      categoria,
      icone: ICONE_CAT[p.catSlug] || "nutrition",
      img: "",
      tipo: "unidade",
      preco: Math.min(...base.map((v) => v.preco)),
      ola: id,
    };
    if (extras.length) produto.categoriasExtras = extras;
    const ordemCat: Record<string, number> = {};
    for (const g of grupo) {
      const cat = nomeDaCategoria(g.catSlug, g.catNome);
      const pos = lugar.get(g) ?? 0;
      if (!(cat in ordemCat) || pos < ordemCat[cat]) ordemCat[cat] = pos;
    }
    produto.ordemCat = ordemCat;
    const descricao = limparDescricao(p.descricao);
    if (descricao) produto.descricao = descricao;
    if (slugsCats.includes("novidades")) produto.novidade = true;
    if (esgotado) produto.esgotado = true;

    const cfg: Obj = {};
    let lista: { nome: string; preco: number }[] = [];
    if (variantes.length > 1) {
      // Preço muito fora das outras variações do mesmo produto = provável erro
      // de digitação lá: essa variação fica de fora.
      const ps = variantes.map((v) => v.preco).sort((a, b) => a - b);
      const mediana = ps[Math.floor(ps.length / 2)];
      const fora = (v: VarianteOla) => mediana > 0 && (v.preco > mediana * 4 || v.preco < mediana / 4);
      const validas = base.filter((v) => !fora(v));
      lista = validas.map((v) => ({ nome: limparVariacao(v.nome), preco: v.preco }));
      cfg.variantes = lista.map((v, i) => ({ id: `${id}-v${i + 1}`, nome: v.nome, preco: v.preco }));
      if (validas.length) produto.preco = Math.min(...validas.map((v) => v.preco));
    } else {
      const de = Math.max(...grupo.map((g) => g.variantes[0]?.precoDe ?? 0));
      if (de > (produto.preco as number)) produto.precoAntigo = de;
    }

    // Fotos: as que já estão no nosso site; produto que nunca vimos usa a foto de lá.
    const fotos = (FOTOS_LOCAIS[id] ?? p.fotos).map((url) => ({ url }));
    if (fotos.length) {
      produto.img = fotos[0].url;
      if (fotos.length > 1) cfg.fotos = fotos;
    }

    itens.push({
      id,
      nome,
      categoria,
      esgotado,
      preco: produto.preco as number,
      precoAntigo: produto.precoAntigo as number | undefined,
      variantes: lista,
      produto,
      cfg,
      link: `${LOJA_OLA}/${p.catSlug}/${p.slug}`,
      extras,
      ordemCat,
      _cat: p.catPos,
      _pos: p.posicao,
    });
  }
  itens.sort((a, b) => a._cat - b._cat || a._pos - b._pos || a.nome.localeCompare(b.nome, "pt-BR"));
  return itens.map(({ _cat, _pos, ...resto }, i) => (void _cat, void _pos, { ...resto, ordem: i }));
}

/** As categorias do cardápio de lá, com os nossos nomes, na ordem em que aparecem. */
export function categoriasDoCardapio(brutos: BrutoOla[]): string[] {
  const pos = new Map<string, number>();
  for (const b of brutos) {
    const nome = nomeDaCategoria(b.catSlug, b.catNome);
    if (!pos.has(nome) || b.catPos < pos.get(nome)!) pos.set(nome, b.catPos);
  }
  return [...pos.entries()].sort((a, b) => a[1] - b[1]).map(([nome]) => nome);
}

/** A ordem das nossas categorias: as de lá na ordem de lá; as que só existem aqui, depois. */
export function ordemDasCategorias(ola: string[], nossas: string[]): string[] {
  return [...new Set([...ola, ...nossas.filter((c) => !ola.includes(c))])].filter(Boolean);
}

// ---------------------------------------------------------------------------
// 3) Comparar com o nosso catálogo
// ---------------------------------------------------------------------------

export type Linha = { id: string; nome: string; categoria: string; detalhe?: string; marcar: boolean; link?: string };
export const GRUPOS = ["esgotaram", "voltaram", "sairam", "reaparecem", "pesos", "precos", "novos"] as const;
export type Grupo = (typeof GRUPOS)[number];
/** Ordem do cardápio: quantos produtos estão fora do lugar e se a ordem das categorias difere. */
export type OrdemDif = { produtos: number; categorias: boolean };
export type Diferencas = {
  conferidoEm: string;
  noOla: number;
  noNosso: number;
  criadosNoPainel: number; // produtos que não vieram do ola.click: ficam fora da conferência
  alerta?: string;
  ordem: OrdemDif;
  divergem: Divergem;
} & Record<Grupo, Linha[]>;
/**
 * Onde o "esgotado" daqui e o de lá não batem e a conferência NÃO mexe: lá nada
 * mudou desde a última vez, então a diferença foi feita no painel e vale.
 *   soAqui → esgotado aqui, à venda no ola.click (falta marcar lá)
 *   soLa   → esgotado no ola.click, à venda aqui
 */
export type Divergem = { soAqui: Linha[]; soLa: Linha[] };
/** O estado de cada produto no ola.click na última conferência aplicada (app_id → esgotado). */
export type Vistos = Record<string, boolean>;

type Mudanca = { appId: string; novo?: boolean; aplicar: (dados: Obj, cfg: Obj) => void };
/** Onde um produto fica no cardápio de lá. */
type Alvo = { ordem: number; categoria: string; extras: string[]; ordemCat: Record<string, number>; icone: string };
type PlanoOrdem = {
  alvos: Map<string, Alvo>; // app_id → lugar no cardápio
  noOla: number; // quem não está lá vem depois desta posição
  catsOla: string[]; // categorias de lá, na ordem (vazio = ordem das categorias não conferida)
};
export type Plano = { dif: Diferencas; mudancas: Map<string, Mudanca>; ordem: PlanoOrdem; vistos: Vistos };
/** As categorias de lá (na ordem) e as nossas de hoje, para comparar a ordem delas. */
export type Categorias = { ola: string[]; nossas: string[] };

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
const d = (l: LinhaCatalogo) => l.dados as unknown as Obj;
const c = (l: LinhaCatalogo) => (l.cfg ?? {}) as Obj;

/** Veio do ola.click? (produto criado à mão no painel não entra na conferência) */
function veioDoOla(l: LinhaCatalogo) {
  const img = txt(d(l).img);
  return typeof d(l).ola === "string" || IDS_CONHECIDOS.has(l.app_id) || img.startsWith("/produtos/ola/") || img.includes("olaclick.app/");
}

/** Variações novas com os ids (e códigos de barras) das antigas de mesmo nome. */
function variantesPreservando(antigas: VarianteNossa[], novas: { nome: string; preco: number }[], appId: string): VarianteNossa[] {
  const porNome = new Map(antigas.map((v) => [chaveNome(v.nome), v]));
  const emUso = new Set(antigas.map((v) => v.id));
  const usados = new Set<string>();
  return novas.map((n) => {
    const velha = porNome.get(chaveNome(n.nome));
    let id = velha && !usados.has(velha.id) ? velha.id : "";
    for (let i = 1; !id; i++) {
      const tentativa = `${appId}-v${i}`;
      if (!usados.has(tentativa) && !emUso.has(tentativa)) id = tentativa;
    }
    usados.add(id);
    return { ...(velha ?? {}), id, nome: n.nome, preco: n.preco };
  });
}

/** As variações do nosso produto vieram da importação (e não criadas à mão no painel)? */
const variantesImportadas = (vs: VarianteNossa[], appId: string) => vs.every((v) => v.id.startsWith(`${appId}-v`) && /^\d+$/.test(v.id.slice(appId.length + 2)));

const listaVar = (vs: { nome: string; preco?: number }[]) => vs.map((v) => `${v.nome} ${reais(Number(v.preco) || 0)}`).join(", ");

function aplicarPreco(item: ItemOla, appId: string) {
  return (dados: Obj, cfg: Obj) => {
    dados.preco = item.preco;
    if (item.precoAntigo) dados.precoAntigo = item.precoAntigo;
    else delete dados.precoAntigo;
    const nossas = (cfg.variantes as VarianteNossa[]) ?? [];
    if (item.variantes.length) cfg.variantes = variantesPreservando(nossas, item.variantes, appId);
    // Lá ficou com preço único: só tira as variações que vieram da importação
    // (as que o dono criou no painel ficam).
    else if (nossas.length && variantesImportadas(nossas, appId)) delete cfg.variantes;
  };
}

const mesmaLista = (a: string[], b: string[]) => {
  if (a.length !== b.length) return false;
  const x = [...a].sort(), y = [...b].sort();
  return x.every((v, i) => v === y[i]);
};
const mesmasPosicoes = (a: unknown, b: Record<string, number>) => {
  if (!ehObj(a)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && kb.every((k) => a[k] === b[k]);
};

/**
 * O que falta para o produto ficar nas categorias e nas posições de lá.
 * Categoria que só existe aqui (criada no painel) é respeitada: se é a
 * principal do produto, continua sendo; se é uma extra, continua na lista.
 * Devolve null quando já está tudo igual.
 */
function ajusteDeLugar(dados: Obj, alvo: Alvo, deLa: Set<string>): ((x: Obj) => void) | null {
  const atual = txt(dados.categoria);
  const principal = atual && !deLa.has(atual) ? atual : alvo.categoria;
  const extrasAtuais = Array.isArray(dados.categoriasExtras) ? dados.categoriasExtras.filter((c): c is string => typeof c === "string") : [];
  const extras = [...new Set([alvo.categoria, ...alvo.extras, ...extrasAtuais.filter((c) => !deLa.has(c))])].filter((c) => c && c !== principal);
  const mudaPrincipal = principal !== atual;
  const mudaExtras = !mesmaLista(extras, extrasAtuais);
  const mudaPosicoes = !mesmasPosicoes(dados.ordemCat, alvo.ordemCat);
  if (!mudaPrincipal && !mudaExtras && !mudaPosicoes) return null;
  return (x) => {
    if (mudaPrincipal) {
      x.categoria = principal;
      x.icone = alvo.icone;
    }
    if (mudaExtras) {
      if (extras.length) x.categoriasExtras = extras;
      else delete x.categoriasExtras;
    }
    if (mudaPosicoes) x.ordemCat = { ...alvo.ordemCat };
  };
}

export function planejar(linhas: LinhaCatalogo[], itens: ItemOla[], categorias?: Categorias, vistos?: Vistos): Plano {
  const dif: Diferencas = {
    conferidoEm: new Date().toISOString(),
    noOla: itens.length,
    noNosso: linhas.length,
    criadosNoPainel: 0,
    ordem: { produtos: 0, categorias: false },
    divergem: { soAqui: [], soLa: [] },
    esgotaram: [], voltaram: [], sairam: [], reaparecem: [], pesos: [], precos: [], novos: [],
  };
  const mudancas = new Map<string, Mudanca>();
  const por = (grupo: Grupo, linha: Linha, m: Mudanca) => {
    dif[grupo].push(linha);
    mudancas.set(`${grupo}:${linha.id}`, m);
  };

  // --- casar: pela marca do ola, pelo id, pelo nome (nessa ordem) ---
  const par = new Map<string, ItemOla>(); // app_id → item
  const usados = new Set<string>(); // ids do ola já casados
  const casar = (l: LinhaCatalogo, it: ItemOla | undefined) => {
    if (!it || usados.has(it.id) || par.has(l.app_id)) return;
    par.set(l.app_id, it);
    usados.add(it.id);
  };
  const porId = new Map(itens.map((i) => [i.id, i]));
  for (const l of linhas) if (typeof d(l).ola === "string") casar(l, porId.get(d(l).ola as string));
  for (const l of linhas) casar(l, porId.get(l.app_id));
  const porNome = new Map<string, ItemOla[]>();
  for (const i of itens) if (!usados.has(i.id)) porNome.set(chaveNome(i.nome), [...(porNome.get(chaveNome(i.nome)) ?? []), i]);
  for (const l of linhas) {
    const cands = porNome.get(chaveNome(txt(d(l).nome))) ?? [];
    if (cands.length === 1) casar(l, cands[0]);
  }

  // --- os que saíram e os novos; entre eles, o mesmo produto com outro peso ---
  const soltos = linhas.filter((l) => !par.has(l.app_id));
  const sairam = soltos.filter(veioDoOla);
  dif.criadosNoPainel = soltos.length - sairam.length;
  const novos = itens.filter((i) => !usados.has(i.id));
  const chSaiu = new Map<string, LinhaCatalogo[]>();
  for (const l of sairam) chSaiu.set(chaveSemPeso(txt(d(l).nome)), [...(chSaiu.get(chaveSemPeso(txt(d(l).nome))) ?? []), l]);
  const chNovo = new Map<string, ItemOla[]>();
  for (const i of novos) chNovo.set(chaveSemPeso(i.nome), [...(chNovo.get(chaveSemPeso(i.nome)) ?? []), i]);
  const trocas = new Map<string, ItemOla>(); // app_id → item (mesmo produto, peso novo)
  for (const [k, ls] of chSaiu) {
    const is = chNovo.get(k) ?? [];
    if (!k || ls.length !== 1 || is.length !== 1 || d(ls[0]).tipo === "peso") continue;
    // Só é "o mesmo produto" quando o peso mudou pouco (a peça de 370 g que agora
    // é de 360 g). De 270 g para 500 g é outra embalagem: um sai e o outro entra.
    const antes = pesoNoNome(txt(d(ls[0]).nome)), agora = pesoNoNome(is[0].nome);
    if (antes > 0 && agora > 0 && agora >= antes * 0.75 && agora <= antes * 1.34) trocas.set(ls[0].app_id, is[0]);
  }
  const trocados = new Set([...trocas.values()].map((i) => i.id));

  for (const l of linhas) {
    const dados = d(l), cfg = c(l);
    const nome = txt(dados.nome) || l.app_id;
    const base = { id: l.app_id, nome, categoria: txt(dados.categoria) };
    const it = par.get(l.app_id);
    const ocultoPorNos = cfg.oculto === true && cfg.foraDoOla === true;

    if (it) {
      // O "esgotado" de lá só entra aqui quando MUDOU lá desde a última
      // conferência (ou quando o produto volta ao cardápio de lá). Se lá nada
      // mudou e aqui está diferente, foi o dono que marcou no painel: fica como
      // ele deixou. Sem anotação anterior, só entra o "esgotado" (na dúvida, não
      // se vende o que pode ter acabado).
      const visto = vistos?.[l.app_id];
      const mudouLa = ocultoPorNos || (visto !== undefined && visto !== it.esgotado);
      const lado = { ...base, detalhe: reais(it.preco), link: it.link, marcar: false };
      if (it.esgotado && !dados.esgotado) {
        if (mudouLa || visto === undefined)
          por("esgotaram", { ...base, marcar: true }, { appId: l.app_id, aplicar: (x) => { x.esgotado = true; delete x.esgotando; } });
        else dif.divergem.soLa.push(lado);
      }
      if (!it.esgotado && dados.esgotado) {
        if (mudouLa) por("voltaram", { ...base, marcar: true }, { appId: l.app_id, aplicar: (x) => void delete x.esgotado });
        else dif.divergem.soAqui.push(lado);
      }
      if (ocultoPorNos)
        por("reaparecem", { ...base, marcar: true }, {
          appId: l.app_id,
          aplicar: (_x, y) => { delete y.oculto; delete y.foraDoOla; },
        });
      if (dados.tipo === "unidade") {
        const cruas = (cfg.variantes as VarianteNossa[]) ?? [];
        const nossas = cruas.map((v) => ({ nome: v.nome, preco: Number(v.preco) || 0 }));
        // Variações criadas à mão no painel não são comparadas com um produto de preço único de lá.
        const comparaVar = it.variantes.length > 0 || variantesImportadas(cruas, l.app_id);
        const mudouVar = comparaVar && (nossas.length !== it.variantes.length || nossas.some((v, i) => chaveNome(v.nome) !== chaveNome(it.variantes[i].nome) || Math.abs(v.preco - it.variantes[i].preco) > 0.004));
        const mudouPreco = Math.abs(num(dados.preco) - it.preco) > 0.004 || num(dados.precoAntigo) !== num(it.precoAntigo);
        if (mudouPreco || mudouVar) {
          const partes: string[] = [];
          if (mudouPreco) partes.push(`${reais(num(dados.preco))} → ${reais(it.preco)}${it.precoAntigo ? ` (de ${reais(it.precoAntigo)})` : num(dados.precoAntigo) ? " (sem o preço “de”)" : ""}`);
          if (mudouVar) partes.push(`variações: ${nossas.length ? listaVar(nossas) : "nenhuma"} → ${it.variantes.length ? listaVar(it.variantes) : "nenhuma"}`);
          por("precos", { ...base, detalhe: partes.join(" · "), marcar: true }, { appId: l.app_id, aplicar: aplicarPreco(it, l.app_id) });
        }
      }
      continue;
    }

    const troca = trocas.get(l.app_id);
    if (troca) {
      por("pesos", { ...base, detalhe: `agora é “${troca.nome}” · ${reais(num(dados.preco))} → ${reais(troca.preco)}${troca.esgotado ? " · esgotado" : ""}`, marcar: true }, {
        appId: l.app_id,
        aplicar: (x, y) => {
          x.nome = troca.nome;
          x.ola = troca.id;
          if (troca.produto.descricao) x.descricao = troca.produto.descricao;
          if (troca.esgotado) {
            x.esgotado = true;
            delete x.esgotando;
          } else delete x.esgotado;
          if (y.foraDoOla) { delete y.oculto; delete y.foraDoOla; }
          aplicarPreco(troca, l.app_id)(x, y);
        },
      });
      continue;
    }
    // Saiu do cardápio de lá: oculta na loja (se ainda não estiver oculto).
    if (veioDoOla(l) && cfg.oculto !== true)
      por("sairam", { ...base, detalhe: dados.esgotado ? "já estava como esgotado" : undefined, marcar: true }, {
        appId: l.app_id,
        aplicar: (_x, y) => { y.oculto = true; y.foraDoOla = true; },
      });
  }

  for (const it of novos) {
    if (trocados.has(it.id)) continue;
    const semPreco = !(it.preco > 0);
    por("novos", {
      id: it.id,
      nome: it.nome,
      categoria: it.categoria,
      detalhe: semPreco ? "sem preço no ola.click: confira antes de cadastrar" : `${reais(it.preco)}${it.esgotado ? " · esgotado" : ""}`,
      marcar: !semPreco,
    }, {
      appId: it.id,
      novo: true,
      aplicar: (x, y) => { Object.assign(x, it.produto); Object.assign(y, it.cfg); },
    });
  }

  for (const g of GRUPOS) dif[g].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  // --- ordem: o lugar de cada produto no cardápio de lá ---
  const alvoDe = (it: ItemOla): Alvo => ({
    ordem: it.ordem,
    categoria: it.categoria,
    extras: it.extras,
    ordemCat: it.ordemCat,
    icone: txt(it.produto.icone) || "nutrition",
  });
  const alvos = new Map<string, Alvo>();
  for (const [appId, it] of par) alvos.set(appId, alvoDe(it));
  for (const [appId, it] of trocas) alvos.set(appId, alvoDe(it));
  for (const it of novos) if (!trocados.has(it.id) && !alvos.has(it.id)) alvos.set(it.id, alvoDe(it));
  const catsOla = categorias?.ola ?? [];
  const ordem: PlanoOrdem = { alvos, noOla: itens.length, catsOla };
  const deLa = categoriasDeLa(ordem, itens);
  let depois = 0;
  for (const l of linhas) {
    const alvo = alvos.get(l.app_id);
    const lugar = alvo ? alvo.ordem : itens.length + depois++;
    if (lugar !== (Number(l.ordem) || 0) || (alvo && ajusteDeLugar(d(l), alvo, deLa))) dif.ordem.produtos += 1;
  }
  if (categorias && catsOla.length)
    dif.ordem.categorias = ordemDasCategorias(catsOla, categorias.nossas).join("\n") !== categorias.nossas.join("\n");

  // Trava de segurança: cardápio muito menor que o nosso costuma ser página lida pela metade.
  const base = linhas.filter(veioDoOla).length;
  if (itens.length < 20 || (base >= 40 && dif.sairam.length > base * 0.5))
    dif.alerta = `O ola.click devolveu só ${itens.length} produtos, bem menos que os ${base} do nosso catálogo. Pode ser uma falha na leitura: confira de novo antes de aplicar.`;
  // O que lá está esgotado agora, para a próxima conferência saber o que mudou.
  const agora: Vistos = {};
  for (const [appId, it] of par) agora[appId] = it.esgotado;
  for (const it of novos) if (!trocados.has(it.id) && !(it.id in agora)) agora[it.id] = it.esgotado;
  return { dif, mudancas, ordem, vistos: agora };
}

/**
 * Os nomes das categorias que são de lá (para saber quais só existem aqui).
 * Entram também as que conhecemos de lá e hoje estão vazias (ex.: "Promoção"
 * depois que a promoção acabou): o produto sai dela aqui também.
 */
function categoriasDeLa(ordem: PlanoOrdem, itens?: ItemOla[]): Set<string> {
  const s = new Set([...Object.values(NOME_CAT), ...ordem.catsOla]);
  for (const a of itens ?? ordem.alvos.values()) {
    s.add(a.categoria);
    for (const c of a.extras) s.add(c);
  }
  return s;
}

// ---------------------------------------------------------------------------
// 4) Aplicar
// ---------------------------------------------------------------------------

/** O que aplicar: os produtos marcados em cada grupo e, à parte, a ordem do cardápio. */
export type Selecao = Partial<Record<Grupo, string[]>> & { ordem?: boolean };
type Feitos = Record<Grupo, number>;
/** produtos = linhas gravadas; reposicionados = quantas delas mudaram de lugar; categorias = a ordem das categorias mudou. */
type Gravado = { feitos: Feitos; produtos: number; reposicionados: number; categorias: boolean };

const CONFIG_LOJA = "principal"; // a linha da configuração da loja em config_app

/** A ordem das categorias que a loja usa hoje (configuração da loja). */
async function lerCategorias(db: Db): Promise<string[]> {
  const { data, error } = await db.from("config_app").select("dados").eq("id", CONFIG_LOJA).maybeSingle();
  if (error) throw new Error(error.message);
  const cats = ((data?.dados ?? {}) as Obj).categorias;
  return Array.isArray(cats) ? cats.filter((c): c is string => typeof c === "string" && c.length > 0) : [];
}

/**
 * Põe as categorias da loja na ordem de lá. Lê a configuração na hora e troca
 * só a lista de categorias: o resto (horários, taxas, cupons…) fica como está.
 */
async function gravarCategorias(db: Db, ola: string[]): Promise<boolean> {
  if (!ola.length) return false;
  const { data, error } = await db.from("config_app").select("dados").eq("id", CONFIG_LOJA).maybeSingle();
  if (error) throw new Error(error.message);
  const dados = ((data?.dados ?? {}) as Obj) || {};
  const nossas = Array.isArray(dados.categorias) ? dados.categorias.filter((c): c is string => typeof c === "string" && c.length > 0) : [];
  const nova = ordemDasCategorias(ola, nossas);
  if (nova.join("\n") === nossas.join("\n")) return false;
  const { error: e2 } = await db.from("config_app").upsert({ id: CONFIG_LOJA, dados: { ...dados, categorias: nova }, atualizado_em: new Date().toISOString() });
  if (e2) throw new Error(e2.message);
  return true;
}

/** Lê o cardápio de lá, o nosso catálogo e as nossas categorias, e compara. */
async function lerEComparar(db: Db): Promise<{ linhas: LinhaCatalogo[]; plano: Plano }> {
  const [brutos, linhas, nossas, estado] = await Promise.all([baixarCardapio(), lerLinhas(db), lerCategorias(db), lerEstadoOla(db)]);
  return { linhas, plano: planejar(linhas, montar(brutos), { ola: categoriasDoCardapio(brutos), nossas }, estado.vistos) };
}

export async function conferirComOla(db: Db): Promise<Plano> {
  return (await lerEComparar(db)).plano;
}

/** Grava o que está na seleção E ainda consta no plano (calculado agora). */
async function gravarPlano(db: Db, linhas: LinhaCatalogo[], plano: Plano, selecao: Selecao): Promise<Gravado> {
  const feitos = Object.fromEntries(GRUPOS.map((g) => [g, 0])) as Feitos;
  const porApp = new Map(linhas.map((l) => [l.app_id, l]));
  let maior = linhas.reduce((m, l) => Math.max(m, Number(l.ordem) || 0), -1);
  const editados = new Map<string, { dados: Obj; cfg: Obj; ordem: number }>();
  for (const g of GRUPOS) {
    for (const id of new Set(selecao[g] ?? [])) {
      const m = plano.mudancas.get(`${g}:${id}`);
      if (!m) continue; // já não vale mais
      let e = editados.get(m.appId);
      if (!e) {
        const atual = porApp.get(m.appId);
        if (m.novo ? atual : !atual) continue;
        e = atual
          ? { dados: structuredClone(atual.dados) as unknown as Obj, cfg: structuredClone(atual.cfg ?? {}) as Obj, ordem: Number(atual.ordem) || 0 }
          : { dados: {}, cfg: {}, ordem: ++maior };
        editados.set(m.appId, e);
      }
      m.aplicar(e.dados, e.cfg);
      feitos[g] += 1;
    }
  }

  // Ordem do cardápio: cada produto no lugar (e nas categorias) em que está lá;
  // quem não está lá vem depois, na ordem em que já estava.
  let reposicionados = 0;
  let categorias = false;
  if (selecao.ordem) {
    const { alvos, noOla } = plano.ordem;
    const deLa = categoriasDeLa(plano.ordem);
    let depois = 0;
    for (const l of linhas) {
      const alvo = alvos.get(l.app_id);
      const ja = editados.get(l.app_id);
      const lugar = alvo ? alvo.ordem : noOla + depois++;
      const ajuste = alvo ? ajusteDeLugar(ja ? ja.dados : d(l), alvo, deLa) : null;
      if (!ajuste && lugar === (Number(l.ordem) || 0)) continue;
      const e = ja ?? { dados: structuredClone(l.dados) as unknown as Obj, cfg: structuredClone(l.cfg ?? {}) as Obj, ordem: Number(l.ordem) || 0 };
      ajuste?.(e.dados);
      e.ordem = lugar;
      editados.set(l.app_id, e);
      reposicionados += 1;
    }
    // Os cadastrados agora já nascem no lugar certo.
    for (const [appId, e] of editados) {
      const alvo = porApp.has(appId) ? undefined : alvos.get(appId);
      if (alvo) e.ordem = alvo.ordem;
    }
  }

  const gravar = [...editados.values()].map((e) => ({ ...linhaDe(e.dados as unknown as ProdutoBanco, e.ordem), cfg: e.cfg }));
  for (let i = 0; i < gravar.length; i += 200) {
    const { error } = await db.from("produtos").upsert(gravar.slice(i, i + 200), { onConflict: "app_id" });
    if (error) throw new Error(error.message);
  }
  if (selecao.ordem) categorias = await gravarCategorias(db, plano.ordem.catsOla);
  if (gravar.length) await espelhar(db);
  return { feitos, produtos: gravar.length, reposicionados, categorias };
}

/**
 * O que o dono marcou na tela. Lê tudo de novo (cardápio e banco) e grava só o
 * que foi marcado E continua valendo: uma tela aberta há horas não consegue
 * aplicar uma diferença velha.
 */
export async function aplicarConferencia(db: Db, selecao: Selecao): Promise<Gravado & { alerta?: string }> {
  const { linhas, plano } = await lerEComparar(db);
  if (plano.dif.alerta)
    return { feitos: Object.fromEntries(GRUPOS.map((g) => [g, 0])) as Feitos, produtos: 0, reposicionados: 0, categorias: false, alerta: plano.dif.alerta };
  const r = await gravarPlano(db, linhas, plano, selecao);
  // O que o dono viu e decidiu (aplicar ou deixar) passa a ser o ponto de partida.
  await gravarEstadoOla(db, { ...(await lerEstadoOla(db)), vistos: plano.vistos });
  return r;
}

// ---------------------------------------------------------------------------
// 5) Atualização automática
// ---------------------------------------------------------------------------
// Com ela ligada (o padrão enquanto o ola.click é quem vende), o catálogo daqui
// acompanha o de lá sozinho: de tempos em tempos o servidor confere e aplica
// tudo o que a tela traria marcado. Produto sem preço e cardápio lido pela
// metade nunca são aplicados. O estado fica numa linha própria ("ola") de
// config_app, que só o servidor alcança.

const LINHA_OLA = "ola";
const INTERVALO_MS = 30 * 60 * 1000;
const OLHAR_A_CADA_MS = 5 * 60 * 1000; // por instância do servidor: não consulta o banco a cada visita

export type EstadoOla = {
  auto?: boolean; // ausente = ligada
  ultima?: string; // quando a conferência automática rodou pela última vez
  resultado?: { quando: string; produtos: number; feitos: Feitos; reposicionados?: number; categorias?: boolean };
  erro?: string;
  vistos?: Vistos; // o "esgotado" de cada produto no ola.click na última conferência aplicada
};

export async function lerEstadoOla(db: Db): Promise<EstadoOla> {
  const { data, error } = await db.from("config_app").select("dados").eq("id", LINHA_OLA).maybeSingle();
  if (error) throw new Error(error.message);
  return ((data?.dados ?? {}) as EstadoOla) || {};
}

async function gravarEstadoOla(db: Db, estado: EstadoOla) {
  const { error } = await db.from("config_app").upsert({ id: LINHA_OLA, dados: estado, atualizado_em: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function definirAutoOla(db: Db, ligada: boolean): Promise<EstadoOla> {
  const estado = { ...(await lerEstadoOla(db)), auto: ligada };
  await gravarEstadoOla(db, estado);
  return estado;
}

/** Confere e aplica agora tudo o que viria marcado. Registra o resultado. */
export async function atualizarAgora(db: Db): Promise<EstadoOla> {
  const estado = await lerEstadoOla(db);
  const quando = new Date().toISOString();
  await gravarEstadoOla(db, { ...estado, ultima: quando }); // reserva a vez (outra instância não repete)
  let novo: EstadoOla;
  try {
    const { linhas, plano } = await lerEComparar(db);
    if (plano.dif.alerta) novo = { ...estado, ultima: quando, erro: plano.dif.alerta };
    else {
      const selecao: Selecao = Object.fromEntries(GRUPOS.map((g) => [g, plano.dif[g].filter((l) => l.marcar).map((l) => l.id)]));
      selecao.ordem = true; // a ordem do cardápio acompanha sempre
      const r = await gravarPlano(db, linhas, plano, selecao);
      // Só troca o "último resultado" quando algo mudou: assim a tela mostra a última mudança de verdade.
      novo = { auto: estado.auto, ultima: quando, resultado: r.produtos || r.categorias ? { quando, ...r } : estado.resultado, vistos: plano.vistos };
    }
  } catch (e) {
    novo = { ...estado, ultima: quando, erro: e instanceof Error ? e.message : "falha na conferência automática" };
  }
  await gravarEstadoOla(db, novo);
  return novo;
}

let proximaOlhada = 0;

/**
 * Chamado depois de responder a quem pediu o catálogo. Se a atualização
 * automática está ligada e a última foi há mais de meia hora, roda outra.
 */
export async function manterEmDia(db: Db): Promise<void> {
  const agora = Date.now();
  if (agora < proximaOlhada) return;
  proximaOlhada = agora + OLHAR_A_CADA_MS;
  const estado = await lerEstadoOla(db);
  if (estado.auto === false) return;
  if (estado.ultima && agora - Date.parse(estado.ultima) < INTERVALO_MS) return;
  const r = await atualizarAgora(db);
  if (r.erro) console.warn(`ola.click: conferência automática não aplicada (${r.erro})`);
  else if (r.resultado && r.resultado.quando === r.ultima) console.info(`ola.click: conferência automática atualizou ${r.resultado.produtos} produtos`);
}
