"use client";

import { createContext, useContext } from "react";
import type { Produto, ProdutoCfg } from "@/lib/catalogo";

// O servidor já entrega o produto junto com a página (nome, preço, foto), para
// quem chega por um link — anúncio, bio do Instagram, WhatsApp — ver o produto
// na hora, sem esperar o catálogo inteiro carregar no aparelho.
export type ProdutoInicial = { produto: Produto; cfg?: ProdutoCfg } | null;

const Ctx = createContext<ProdutoInicial>(null);

export function ProdutoInicialProvider({
  valor,
  children,
}: {
  valor: ProdutoInicial;
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useProdutoInicial(): ProdutoInicial {
  return useContext(Ctx);
}
