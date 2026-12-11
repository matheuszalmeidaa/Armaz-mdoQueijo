"use client";

// Conferência de cupom pelo cliente. A lista de cupons fica só no servidor: a
// loja pergunta "este código vale?" e recebe apenas o cupom digitado certo.

import { buscarCupom, type CupomAplicavel } from "./regras";

export async function conferirCupom(
  codigo: string,
  locais: CupomAplicavel[] = []
): Promise<CupomAplicavel | null> {
  const alvo = codigo.trim().toUpperCase();
  if (!alvo) return null;
  try {
    const res = await fetch("/api/cupom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codigo: alvo }),
    });
    const j = await res.json().catch(() => null);
    if (j?.cupom) return j.cupom as CupomAplicavel;
    // Sem banco (modo local/demonstração): usa a lista deste aparelho.
    if (j?.semBanco) return buscarCupom(alvo, locais);
    return null;
  } catch {
    return null;
  }
}
