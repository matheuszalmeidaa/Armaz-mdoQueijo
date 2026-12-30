// ============================================================
// REGRAS DO ESTABELECIMENTO
// Hoje ficam aqui (valores padrão). No futuro virão do Supabase e serão
// EDITÁVEIS pelo lojista no Painel do Lojista — cada loja define as suas.
// Centralizado para nunca espalhar número mágico pelo app.
// ============================================================

import type { DadosCheckout } from "./cart";

// Só valem enquanto o lojista não salva as dele em Configurações. Nada de
// benefício "de fábrica": sem desconto no Pix e sem cashback até ele ligar.
export const REGRAS = {
  frete: 7.0, // taxa de entrega em Itabuna (a mesma do cardápio do ola.click)
  descontoPix: 0, // sem desconto no Pix por padrão
  tempoEntregaMin: 45, // minutos
  tempoEntregaMax: 60,
  cashback: { ativo: false, percent: 0 }, // desligado por padrão
};

// Regiões de entrega — as mesmas áreas e taxas do cardápio do ola.click:
// Itabuna (R$ 7) e Ilhéus/Salobrinho/Banco da Vitória (R$ 10).
//  - taxa null  = usa a "taxa de entrega" que o lojista define em Configurações.
//  - prazo ""   = usa o tempo de entrega que o lojista define em Configurações.
export type Zona = {
  id: string;
  nome: string;
  descricao?: string;
  taxa: number | null;
  prazo: string;
  aviso?: string; // recado da entrega nessa região (checkout, mensagem, acompanhamento)
};
export const ZONAS: Zona[] = [
  { id: "itabuna", nome: "Itabuna", taxa: null, prazo: "" },
  {
    id: "ilheus",
    nome: "Ilhéus e região",
    descricao: "Ilhéus, Salobrinho e Banco da Vitória",
    taxa: 10.0,
    prazo: "sábado pela manhã",
    aviso: "Os pedidos da semana para Ilhéus e região são entregues no sábado pela manhã.",
  },
];
export const getZona = (id?: string) => ZONAS.find((z) => z.id === id);

/** O endereço do pedido é de Ilhéus e região? (o texto leva o nome da região) */
export function entregaEmIlheus(entrega?: string, modo?: string): boolean {
  const nome = getZona("ilheus")?.nome;
  return modo !== "retirada" && !!nome && !!entrega && entrega.includes(nome);
}

// Lojas para retirada no balcão
export type LojaRetirada = {
  id: string;
  nome: string;
  endereco: string;
  maps?: string; // link "Como chegar" (Google Maps)
};
// Endereços reais das duas unidades em Itabuna-BA (os ids não mudam para não
// quebrar pedidos/checkout já salvos).
export const LOJAS_RETIRADA: LojaRetirada[] = [
  {
    id: "centro",
    nome: "Loja Centro",
    endereco: "Rua Almirante Barroso, 179 — Centro",
    maps: "https://www.google.com/maps/search/?api=1&query=Armaz%C3%A9m%20do%20Queijo%20Centro%20Itabuna&query_place_id=ChIJd_ntdQCrOQcRf5aI-vsYi2c",
  },
  {
    id: "bairro",
    nome: "Loja São Caetano",
    endereco: "Rua Floresta, 16 — São Caetano",
    maps: "https://www.google.com/maps/search/?api=1&query=Armaz%C3%A9m%20do%20Queijo%20S%C3%A3o%20Caetano%20Itabuna&query_place_id=ChIJvVj9AB-rOQcRbgbTklxt8fg",
  },
];

// Cupons de desconto
export type Cupom = {
  codigo: string;
  tipo: "percent" | "reais";
  valor: number;
  descricao: string;
};
// Não existem cupons "de fábrica": só vale cupom criado pelo lojista em
// Configurações. (Antes havia dois cupons de exemplo que valiam por padrão.)
export const CUPONS: Cupom[] = [];

// Cupom já com regra de mínimo e estado (o config-store passa uma lista destes).
export type CupomAplicavel = {
  codigo: string;
  tipo: "percent" | "reais";
  valor: number;
  minimo: number; // 0 = sem mínimo
  descricao: string;
  ativo: boolean;
};

// Procura um cupom ATIVO pelo código na lista fornecida. A validade por VALOR
// MÍNIMO é checada no cálculo (calcularResumo).
export function buscarCupom(
  codigo?: string,
  cupons?: CupomAplicavel[]
): CupomAplicavel | null {
  if (!codigo) return null;
  const alvo = codigo.trim().toUpperCase();
  return (cupons ?? []).find((c) => c.ativo && c.codigo.toUpperCase() === alvo) ?? null;
}

// Resolve o cupom do pedido: usa o cupom já CONFERIDO guardado no checkout
// (automático, ou manual confirmado pelo servidor) quando o código bate; senão
// procura na lista fornecida (modo local).
export function resolverCupom(
  dados: DadosCheckout,
  cupons?: CupomAplicavel[]
): CupomAplicavel | null {
  const codigo = dados.cupom?.trim().toUpperCase();
  if (
    dados.cupomAuto &&
    codigo &&
    dados.cupomAuto.codigo.toUpperCase() === codigo
  ) {
    return dados.cupomAuto;
  }
  return buscarCupom(dados.cupom, cupons);
}

// Config aplicada nos cálculos. Os padrões vêm de REGRAS; o lojista pode
// sobrescrever via config-store (que passa um ConfigLoja compatível aqui).
export type RegrasCalculo = {
  frete: number;
  descontoPix: number;
  tempoEntregaMin: number;
  tempoEntregaMax: number;
  cupons?: CupomAplicavel[];
  bairros?: BairroEntrega[];
};

// --- Entrega por bairro ---
// Cada bairro da tabela tem a sua taxa (Configurações → Taxa por bairro). O
// bairro que o cliente informa no endereço — pelo CEP — decide a taxa. Bairro
// fora da tabela paga a taxa da região (Itabuna / Ilhéus e região) e o pedido
// sai marcado para a loja conferir.
export type BairroEntrega = {
  nome: string;
  taxa: number;
  zonaId?: string; // região a que o bairro pertence (ausente = qualquer uma)
};

// Compara nomes de bairro sem depender de acento, maiúscula ou "Bairro ...".
// "Fátima" e "N. S. de Fátima" valem o mesmo que "Nossa Senhora de Fátima"
// (o nome dos Correios), que é como o povo fala e escreve.
export const normalizarBairro = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^(bairro|b\.)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(nossa senhora|n sra|n s|ns)\s+(d[aeo]s?\s+)?(?=\S)/, "");

export function acharBairro(
  nome: string | undefined,
  bairros: BairroEntrega[] | undefined,
  zonaId?: string
): BairroEntrega | null {
  const alvo = normalizarBairro(nome ?? "");
  if (!alvo || !bairros?.length) return null;
  return (
    bairros.find(
      (b) =>
        normalizarBairro(b.nome) === alvo &&
        (!b.zonaId || !zonaId || b.zonaId === zonaId)
    ) ?? null
  );
}

// Bairros cadastrados de uma região (para sugerir ao cliente).
export function bairrosDaZona(
  bairros: BairroEntrega[] | undefined,
  zonaId?: string
): BairroEntrega[] {
  return (bairros ?? []).filter((b) => !b.zonaId || !zonaId || b.zonaId === zonaId);
}

// Taxa da entrega e de onde ela veio.
export function entregaDe(
  dados: DadosCheckout,
  cfg: RegrasCalculo = REGRAS
): { taxa: number; bairro: BairroEntrega | null; cadastrado: boolean } {
  if (dados.modo === "retirada") return { taxa: 0, bairro: null, cadastrado: true };
  const bairro = acharBairro(dados.bairro, cfg.bairros, dados.zonaId);
  if (bairro) return { taxa: bairro.taxa, bairro, cadastrado: true };
  const z = getZona(dados.zonaId);
  // Sem tabela de bairros, vale só a região — não há o que "conferir".
  const temTabela = bairrosDaZona(cfg.bairros, dados.zonaId).length > 0;
  return { taxa: z?.taxa ?? cfg.frete, bairro: null, cadastrado: !temTabela };
}

export function freteDe(dados: DadosCheckout, cfg: RegrasCalculo = REGRAS): number {
  return entregaDe(dados, cfg).taxa;
}

export function prazoDe(dados: DadosCheckout, cfg: RegrasCalculo = REGRAS): string {
  if (dados.modo === "retirada") return "pronto para retirada";
  const z = getZona(dados.zonaId);
  return z?.prazo || `${cfg.tempoEntregaMin}–${cfg.tempoEntregaMax} min`;
}

// Cálculo único do resumo — usado no carrinho E na revisão (sempre iguais)
export function calcularResumo(
  subtotal: number,
  dados: DadosCheckout,
  cfg: RegrasCalculo = REGRAS
) {
  const frete = freteDe(dados, cfg);
  // Só quando o cliente escolheu Pix (sem escolha ainda, não há desconto).
  const descontoPix = dados.pagamento === "pix" ? subtotal * cfg.descontoPix : 0;
  const cupom = resolverCupom(dados, cfg.cupons);
  const atingiuMinimo = !!cupom && subtotal >= cupom.minimo;
  const descontoCupom =
    !cupom || !atingiuMinimo
      ? 0
      : cupom.tipo === "percent"
        ? (subtotal * cupom.valor) / 100
        : cupom.valor;
  const total = Math.max(0, subtotal + frete - descontoPix - descontoCupom);
  return { subtotal, frete, descontoPix, descontoCupom, cupom, atingiuMinimo, total };
}
