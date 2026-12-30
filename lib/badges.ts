// Estado do produto na loja (Esgotado, Últimas N un, Promoção...): o carimbo
// sobre a foto. "Esgotado" e "Últimas unidades" saem do ESTOQUE real;
// "Novidade" e "Promoção" vêm do cadastro. As etiquetas do que o produto é
// (Zero açúcar, Zero lactose...) NÃO entram aqui: ficam junto do nome
// (etiquetasDe, em catalogo.ts), para não cobrir a foto.

import { getProduto, type Produto } from "./catalogo";
import { saldoDe, minimoDe, temControle, unidadeDe, estoqueLive } from "./estoque";

export type Badge = {
  label: string;
  tipo: "esgotado" | "poucos" | "novidade" | "promo" | "alta";
};

// No card cabe UM carimbo sobre a foto (o mais importante, na ordem em que
// badgesDe devolve); a página do produto mostra até dois. As etiquetas do
// produto (selos) têm limite próprio.
export const MAX_ESTADOS_CARD = 1;
export const MAX_ESTADOS_PAGINA = 2;
export const MAX_SELOS_CARD = 3;

// O que vai sobre a foto: "Esgotado" aparece sozinho (carimbo grande, no
// meio); senão, os `max` estados mais importantes, no canto.
export function estadosNaFoto(badges: Badge[], max: number): Badge[] {
  const esgotado = badges.find((b) => b.tipo === "esgotado");
  return esgotado ? [esgotado] : badges.slice(0, max);
}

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
          : { label: "Esgotando", tipo: "poucos" }
      );
    } else if (min === 0 && un === "un" && total <= 3) {
      badges.push({ label: `Últimas ${total} un`, tipo: "poucos" });
    } else if (min === 0 && un === "kg" && total <= 1.5) {
      badges.push({ label: "Esgotando", tipo: "poucos" });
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
  return badges;
}
