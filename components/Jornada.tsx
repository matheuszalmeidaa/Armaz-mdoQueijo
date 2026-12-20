"use client";

// Liga a medição anônima da loja às páginas: abre a visita, anota a etapa do
// pedido em que o cliente está e o produto que ele abriu. Não mostra nada.

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  definirMedicao,
  EVENTO_PREFERENCIA_MEDICAO,
  marcarPresenca,
  medicaoLigada,
  registrar,
} from "@/lib/jornada";

const ETAPAS: Record<string, string> = {
  "/carrinho": "carrinho",
  "/checkout/identificacao": "identificacao",
  "/checkout/endereco": "endereco",
  "/checkout/revisao": "revisao",
};

export function Jornada() {
  const caminho = usePathname();

  useEffect(() => {
    if (!caminho) return;
    marcarPresenca();
    const etapa = ETAPAS[caminho];
    if (etapa) registrar({ tipo: "etapa", etapa });
    const produto = caminho.match(/^\/produto\/([^/]+)$/)?.[1];
    if (produto) registrar({ tipo: "ver_produto", produto: decodeURIComponent(produto) });
  }, [caminho]);

  return null;
}

// Rodapé da loja: o cliente vê que a loja mede o uso de forma anônima e pode
// desligar neste aparelho.
export function PreferenciaMedicao() {
  const [ligada, setLigada] = useState<boolean | null>(null);
  useEffect(() => {
    const ler = () => setLigada(medicaoLigada());
    ler();
    window.addEventListener(EVENTO_PREFERENCIA_MEDICAO, ler);
    return () => window.removeEventListener(EVENTO_PREFERENCIA_MEDICAO, ler);
  }, []);
  if (ligada === null) return null;
  return (
    <button
      onClick={() => definirMedicao(!ligada)}
      title="A loja mede, sem identificar você, o que é visto e posto no carrinho, para melhorar o catálogo. Não guarda nome, telefone nem endereço, e nada vai para terceiros."
      className="underline underline-offset-2 hover:opacity-80"
    >
      Medição anônima da loja: {ligada ? "ligada (desligar)" : "desligada (ligar)"}
    </button>
  );
}
