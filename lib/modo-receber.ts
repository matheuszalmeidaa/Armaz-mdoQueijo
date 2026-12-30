"use client";

// Como o cliente recebe o pedido: entrega ou retirada na loja. A escolha fica
// guardada no aparelho, e a loja pode desligar uma das duas a qualquer hora
// (Configurações). Quem tinha "retirada" guardada de um pedido antigo passa
// para "entrega" assim que a configuração chega — em qualquer tela do
// checkout, não só no carrinho.

import { useEffect } from "react";
import { useCart } from "./cart";
import { useConfig } from "./config-store";

export type ModoReceber = "entrega" | "retirada";

export function useModoReceber(): ModoReceber {
  const { dados, setDados } = useCart();
  const cfg = useConfig();
  const guardado: ModoReceber = dados.modo === "retirada" ? "retirada" : "entrega";
  const certo: ModoReceber =
    guardado === "retirada" && !cfg.retiradaAtiva && cfg.entregaAtiva
      ? "entrega"
      : guardado === "entrega" && !cfg.entregaAtiva && cfg.retiradaAtiva
        ? "retirada"
        : guardado;
  useEffect(() => {
    if (certo !== dados.modo) setDados({ modo: certo });
  }, [certo, dados.modo, setDados]);
  return certo;
}
