// Tipos e helpers do catálogo. Os produtos reais vêm do Supabase (catalogo-store)
// e o lojista cadastra em Produtos → Novo produto. Produtos por PESO têm
// preco_por_kg + faixas de desconto; por UNIDADE têm preco fixo.

export type Faixa = { min: number; kg: number };

type Base = {
  id: string;
  nome: string;
  produtor?: string;
  categoria: string;
  // Outras categorias em que o produto também aparece (ex.: um creme de brie
  // que é "Trufados e patês" e também "Zero lactose"). É UM produto só — nada
  // de cadastro repetido por categoria.
  categoriasExtras?: string[];
  // Endereço do produto no ola.click (quando difere do id): a conferência do
  // painel usa para reconhecer o mesmo produto depois de uma troca de nome.
  ola?: string;
  // Posição do produto dentro de cada categoria em que aparece (0 = primeiro),
  // copiada do cardápio do ola.click pela conferência. Um produto que está em
  // "Tábua de frios" e em "Novidades" tem uma posição em cada uma.
  ordemCat?: Record<string, number>;
  icone: string; // fallback quando a imagem falha
  img: string;
  descricao?: string;
  nota?: string; // aviso "Atenção..."
  origem?: string;
  intensidade?: string;
  novidade?: boolean; // tag manual "Novidade"
  esgotado?: boolean; // tag manual "Esgotado" (sem precisar de controle de estoque)
  // Tag manual "Esgotando": o lojista avisa que está acabando. Com estoque
  // lançado no painel a loja já mostra "Últimas N un" sozinha.
  esgotando?: boolean;
  // Etiquetas do produto no card da loja (ex.: "Zero açúcar", "Zero lactose").
  // As das categorias "Zero ..." entram sozinhas (ver etiquetasDe).
  etiquetas?: string[];
  // Catálogo de Natal: o produto entra na seleção de Natal da loja (card com
  // enfeites) e pode levar um selo próprio, ex.: "A Rainha do Natal".
  natal?: boolean;
  seloNatal?: string;
  // Código de barras da embalagem (EAN/UPC ou etiqueta própria): o PDV lança a
  // venda lendo o código com a câmera do celular ou com um leitor.
  codigoBarras?: string;
  // "Combina com": até 5 produtos, em ordem (ex.: provolone → geleia de
  // pimenta, mel, salame). Aparecem os 3 primeiros que estiverem à venda — na
  // página do produto, no carrinho e na oferta ao adicionar; os outros entram
  // quando algum esgota. Lista vazia = o lojista não quer sugestão neste produto.
  acompanhamentos?: string[];
  vinculadoId?: string; // formato antigo (1 só sugestão); lido como acompanhamento
  // Por que combinam (frase curta da curadoria, mostrada junto das sugestões).
  combinaMotivo?: string;
  // Prêmio ou medalha citados na descrição (ex.: "Medalha de ouro no Prêmio do Fromage").
  premio?: string;
};

// --- Etiquetas do produto (aparecem no card e na página do produto) ---
export const MAX_ETIQUETAS = 4; // quantas o lojista cadastra por produto
export const MAX_LETRAS_ETIQUETA = 24;
export const limparEtiqueta = (t: string) =>
  String(t ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_LETRAS_ETIQUETA);
const chaveEtiqueta = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Etiquetas que vêm das categorias do produto: "Zero açúcar e zero lactose" → as duas. */
export function etiquetasDaCategoria(p: { categoria: string; categoriasExtras?: string[] }): string[] {
  const saida: string[] = [];
  for (const c of [p.categoria, ...(p.categoriasExtras ?? [])]) {
    if (!/^zero\s/i.test(c ?? "")) continue;
    for (const parte of c.split(/\s+e\s+/i)) {
      const t = limparEtiqueta(parte);
      if (t) saida.push(t.charAt(0).toUpperCase() + t.slice(1));
    }
  }
  return saida;
}

/** Todas as etiquetas do produto, sem repetir: as do cadastro e as da categoria. */
export function etiquetasDe(p: {
  categoria: string;
  categoriasExtras?: string[];
  etiquetas?: string[];
}): string[] {
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const bruta of [...(p.etiquetas ?? []), ...etiquetasDaCategoria(p)]) {
    const t = limparEtiqueta(bruta);
    const k = chaveEtiqueta(t);
    if (!t || vistas.has(k)) continue;
    vistas.add(k);
    saida.push(t);
  }
  return saida;
}

export const MAX_ACOMPANHAMENTOS = 5; // quantos o produto guarda
export const ACOMPANHAMENTOS_VISIVEIS = 3; // quantos aparecem de cada vez

export type Produto = Base &
  (
    | { tipo: "peso"; pesos: number[]; faixas: Faixa[] }
    | { tipo: "unidade"; preco: number; precoAntigo?: number }
  );

export const CATEGORIAS = ["Queijos", "Doces", "Mel", "Charcutaria"] as const;

// Config extra por produto (vídeo/variantes), guardada junto do catálogo.
export type Variante = {
  id: string;
  nome: string;
  preco?: number; // só se aplica a produto por UNIDADE
  codigoBarras?: string; // código de barras próprio desta variação (opcional)
  descricao?: string;
  fotoUrl?: string;
};
// Preço de atacado (fluxo à parte em /pedidos-atacado). Por quilo ou por peça,
// com faixas de volume ("a partir de N → R$ X" o kg/peça).
export type FaixaAtacado = { min: number; preco: number };
export type Atacado = {
  ativo: boolean;
  unidade: "kg" | "peca";
  minimo?: number; // quantidade mínima do pedido de atacado (kg/peças)
  precoFixo?: number; // preço fixo por kg/peça (vale para qualquer quantidade)
  faixas: FaixaAtacado[]; // desconto por volume (opcional; sobrepõe o fixo)
};
// Forma de venda de um canal: por peça, por quilo, ou ambas.
export type FormaVenda = { peca: boolean; kg: boolean };

export type Foto = { url: string; path?: string };
export type Adicional = {
  id: string;
  nome: string;
  preco: number;
  produtoId?: string; // quando vem de um produto do catálogo (some se esgotar)
};
export type ProdutoCfg = {
  videoUrl?: string;
  variantes?: Variante[];
  atacado?: Atacado;
  fotos?: Foto[]; // galeria (a 1ª é a principal, usada nos cards)
  oculto?: boolean; // ocultar do catálogo do cliente (loja/atacado)
  adicionais?: Adicional[]; // complementos opcionais (ex.: geleia +R$8)
  harmonizacao?: string; // "vai bem com..." mostrado na página do produto
  ficha?: {
    fabricacao?: string; // modo de fabricação / cura
    ingredientes?: string; // ingredientes / validade / conservação
  };
  // NOVO — regras por canal (todas opcionais; ausência = comportamento atual):
  pesoMedioG?: number; // peso médio por peça (g); referência p/ estoque peça↔kg
  vendaPdv?: FormaVenda; // como vende no PDV
  vendaDelivery?: FormaVenda; // como vende no Delivery
};

// Catálogo começa VAZIO — o lojista cadastra os produtos reais em
// Produtos → Novo produto (salvos no Supabase via catalogo-store). A lista viva
// (setLive) é preenchida pelo banco; sem banco/produtos, a loja fica vazia.
export const CATALOGO: Produto[] = [];

// Lista "viva": começa com o catálogo semente e é substituída pelo que vem do
// Supabase (via catalogo-store). Assim getProduto/precoBase seguem funcionando
// em qualquer tela sem virar hook — e caem na semente se o banco falhar.
let LIVE: Produto[] = CATALOGO;
export function listaLive(): Produto[] {
  return LIVE;
}
export function setLive(l: Produto[]) {
  LIVE = l.length ? l : CATALOGO;
}

export const getProduto = (id: string) => LIVE.find((p) => p.id === id);

// Busca por nome: sem depender de acento, maiúscula ou pontuação, e palavra por
// palavra ("reino cuia" acha "Queijo Reino (Cuia)"; "parmesao" acha "Parmesão").
const paraBusca = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function bateNome(nome: string, termo: string): boolean {
  const alvo = paraBusca(nome);
  return paraBusca(termo)
    .split(" ")
    .filter(Boolean)
    .every((palavra) => alvo.includes(palavra));
}

// O produto aparece nesta categoria? (principal ou extra)
export const naCategoria = (p: Produto, categoria: string) =>
  p.categoria === categoria || (p.categoriasExtras?.includes(categoria) ?? false);

/**
 * Os produtos de UMA categoria na ordem do cardápio. Quem não tem posição
 * nessa categoria (produto criado no painel, por exemplo) fica no fim, na
 * ordem em que já estava.
 */
type ComPosicao = { ordemCat?: Record<string, number> };
export function ordenarNaCategoria<T>(
  itens: T[],
  categoria: string,
  // Quando a lista não é de produtos (ex.: produto + preço de atacado).
  produtoDe: (item: T) => ComPosicao = (item) => item as ComPosicao
): T[] {
  const pos = (item: T) => {
    const v = produtoDe(item).ordemCat?.[categoria];
    return typeof v === "number" && Number.isFinite(v) ? v : Number.MAX_SAFE_INTEGER;
  };
  return itens
    .map((p, i) => ({ p, i }))
    .sort((x, y) => pos(x.p) - pos(y.p) || x.i - y.i)
    .map((x) => x.p);
}

// Ids dos acompanhamentos escolhidos pelo lojista para o produto (até 3).
// Aceita o formato antigo, que guardava uma única sugestão.
export function idsAcompanhamentos(p?: Produto): string[] {
  if (!p) return [];
  const ids = Array.isArray(p.acompanhamentos)
    ? p.acompanhamentos
    : p.vinculadoId
      ? [p.vinculadoId]
      : [];
  return [...new Set(ids)].filter((id) => id && id !== p.id).slice(0, MAX_ACOMPANHAMENTOS);
}

// --- Helpers de preço ---
export function precoPorKg(p: Extract<Produto, { tipo: "peso" }>, pesoG: number) {
  return p.faixas
    .filter((f) => pesoG >= f.min)
    .reduce((maior, f) => (f.min > maior.min ? f : maior), p.faixas[0]).kg;
}

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const gramas = (g: number) => (g >= 1000 ? `${g / 1000}kg` : `${g}g`);

// Preço "a partir de" para o card da grade (menor preset)
export function precoBase(p: Produto) {
  if (p.tipo === "unidade") return p.preco;
  const menor = Math.min(...p.pesos);
  return (precoPorKg(p, menor) * menor) / 1000;
}

// --- Atacado ---
// Preço por kg/peça para uma quantidade: usa a maior faixa cujo mínimo cabe na
// quantidade (abaixo da menor faixa, usa o preço de entrada).
export function precoAtacado(a: Atacado, qtd: number): number {
  const ordenadas = [...a.faixas].sort((x, y) => x.min - y.min);
  // Base = preço fixo (se houver), senão a menor faixa. As faixas de volume
  // sobrepõem o fixo quando a quantidade as alcança (desconto por volume).
  let preco = a.precoFixo ?? ordenadas[0]?.preco ?? 0;
  for (const f of ordenadas) if (qtd >= f.min) preco = f.preco;
  return preco;
}

// Menor preço do produto no atacado (para exibir "a partir de" no card).
export function precoAtacadoBase(a: Atacado): number {
  const precos = a.faixas.map((f) => f.preco);
  if (a.precoFixo) precos.push(a.precoFixo);
  return precos.length ? Math.min(...precos) : 0;
}

// O produto tem preço de atacado configurado? (fixo ou faixas)
export function temPrecoAtacado(a: Atacado): boolean {
  return Boolean(a.precoFixo || a.faixas.length);
}

// Quantidade mínima do pedido de atacado: o que o lojista definiu, ou 1 (o
// cliente pode levar 1 kg/peça se não houver mínimo definido).
export function minimoAtacado(a: Atacado): number {
  return a.minimo && a.minimo > 0 ? a.minimo : 1;
}

// --- Nome para mostrar ---
// Alguns nomes vieram do ola.click em CAIXA ALTA ("CAFÉ GOURMET TORRADO E
// MOÍDO 250g"). Na tela eles viram "Café Gourmet Torrado e Moído 250g":
// palavras com maiúscula inicial, artigos e preposições em minúscula e
// unidades como "500g" em minúscula. Nomes normais não mudam.
const MINUSCULAS = new Set(["a", "o", "as", "os", "e", "de", "da", "do", "das", "dos", "com", "sem", "em", "na", "no", "nas", "nos", "ao", "aos", "para", "por", "c/", "s/"]);
const ACENTOS: Record<string, string> = { linguica: "linguiça", acucar: "açúcar", pao: "pão", limao: "limão", mamao: "mamão", feijao: "feijão", requeijao: "requeijão" };

export function nomeExibicao(nome: string): string {
  const letras = nome.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const maiusculas = letras.replace(/[^A-ZÀ-Þ]/g, "").length;
  if (letras.length < 4 || maiusculas / letras.length < 0.7) return nome;
  return nome
    .toLowerCase()
    .split(/(\s+)/)
    .map((p, i) => {
      if (/^\s+$/.test(p)) return p;
      if (/^\d+([.,]\d+)?(g|kg|ml|l|un)$/i.test(p)) return p.toLowerCase(); // 500g, 1kg
      const corrigida = ACENTOS[p] ?? p;
      if (i > 0 && MINUSCULAS.has(corrigida)) return corrigida;
      return corrigida.charAt(0).toUpperCase() + corrigida.slice(1);
    })
    .join("");
}

/** O mesmo produto, com o nome pronto para mostrar. */
export function comNomeExibicao<T extends { nome: string }>(p: T): T {
  const n = nomeExibicao(p.nome);
  return n === p.nome ? p : { ...p, nome: n };
}
