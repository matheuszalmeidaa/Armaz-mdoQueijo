// Badges do produto na loja — geram urgência/destaque.
// "Esgotado" e "Últimas unidades" saem do ESTOQUE real (por isso são de verdade
// quando o Supabase ligar); "Novidade" e "Promoção" são tags do produto.

import { etiquetasDe, getProduto, type Produto } from "./catalogo";
import { saldoDe, minimoDe, temControle, unidadeDe, estoqueLive } from "./estoque";

export type Badge = {
  label: string;
  tipo: "esgotado" | "poucos" | "novidade" | "promo" | "alta" | "etiqueta";
};

export const BADGE_CLS: Record<Badge["tipo"], string> = {
  esgotado: "bg-error-container text-on-error-container",
  poucos: "bg-warning-amber text-on-secondary-fixed",
  novidade: "bg-tertiary text-on-tertiary",
  promo: "bg-primary-container text-on-primary",
  alta: "bg-secondary-container text-on-secondary-container",
  // Etiqueta do produto (Zero açúcar, Zero lactose...): clara, para não se
  // confundir com os avisos de estoque.
  etiqueta: "bg-surface-container-lowest text-on-surface ring-1 ring-outline-variant/70",
};

function saldoTotal(produtoId: string): number | null {
  // Sem controle de estoque (nenhum lote/mínimo) → não trata como esgotado.
  return temControle(produtoId) ? saldoDe(produtoId) : null;
}

// `produto` é opcional: a página do produto passa o que já tem em mãos (ela
// pode estar mostrando o produto antes de o catálogo inteiro carregar).
export function estaEsgotado(produtoId: string, produto?: Produto): boolean {
  // Esgotado manual (marcado no cadastro) OU sem saldo no estoque controlado.
  if ((produto ?? getProduto(produtoId))?.esgotado) return true;
  const t = saldoTotal(produtoId);
  return t !== null && t <= 0;
}

export function badgesDe(produtoId: string, produto?: Produto): Badge[] {
  const p = produto ?? getProduto(produtoId);
  const total = saldoTotal(produtoId);
  const un = unidadeDe(produtoId);
  const badges: Badge[] = [];

  // Esgotado manual vence qualquer outra badge de estoque.
  if (p?.esgotado) {
    badges.push({ label: "Esgotado", tipo: "esgotado" });
  } else if (total !== null) {
    const min = minimoDe(produtoId);
    if (total <= 0) {
      badges.push({ label: "Esgotado", tipo: "esgotado" });
    } else if (min > 0 && total <= min) {
      // No mínimo configurado ou abaixo → últimas unidades (número real).
      badges.push(
        un === "un"
          ? { label: `Últimas ${Math.floor(total)} un`, tipo: "poucos" }
          : { label: "Quase esgotando", tipo: "poucos" }
      );
    } else if (min === 0 && un === "un" && total <= 3) {
      badges.push({ label: `Últimas ${total} un`, tipo: "poucos" });
    } else if (min === 0 && un === "kg" && total <= 1.5) {
      badges.push({ label: "Acabando", tipo: "poucos" });
    }
  }

  // "Esgotando" marcado no cadastro: vale quando o estoque lançado não disse
  // nada mais preciso (esgotado ou "Últimas N un").
  if (p?.esgotando && badges.length === 0) {
    badges.push({ label: "Esgotando", tipo: "poucos" });
  }

  // Mais pedido: entre os mais presentes em pedidos reais dos últimos 30 dias.
  const esgotou = badges.some((b) => b.tipo === "esgotado");
  if (!esgotou && (estoqueLive().maisPedidos ?? []).includes(produtoId)) {
    badges.push({ label: "Mais pedido", tipo: "alta" });
  }

  if (p?.tipo === "unidade" && p.precoAntigo) {
    badges.push({ label: "Promoção", tipo: "promo" });
  }
  if (p?.novidade) {
    badges.push({ label: "Novidade", tipo: "novidade" });
  }
  // Etiquetas do produto (cadastro e categorias "Zero ..."), até 3 no card.
  if (p) {
    for (const t of etiquetasDe(p).slice(0, 3)) badges.push({ label: t, tipo: "etiqueta" });
  }
  return badges;
}
