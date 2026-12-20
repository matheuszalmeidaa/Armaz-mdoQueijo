import { createHmac } from "node:crypto";
import { after } from "next/server";

// Aviso "na hora" pelo Realtime do Supabase (broadcast). Vai SÓ o sinal de que
// algo mudou: nenhum dado do pedido sai por aqui. Quem recebe busca o andamento
// pelas rotas de sempre, que continuam decidindo o que cada um pode ver.
//  - pedido:<id>   → a página de acompanhamento daquele pedido (o id é o mesmo
//                    do link que o cliente já tem).
//  - painel-<hash> → as telas do painel. O nome vem de um segredo do servidor
//                    e só é entregue a quem entrou no painel.

const baseUrl = () => (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const chaveServico = () => (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

/** Nome do canal do painel (null sem banco configurado). */
export function canalPainel(): string | null {
  const base = (process.env.SESSAO_SEGREDO ?? "").trim() || chaveServico();
  if (!base) return null;
  return "painel-" + createHmac("sha256", base).update("armazem-painel-ao-vivo").digest("hex").slice(0, 32);
}

async function enviar(topicos: string[]) {
  const url = baseUrl();
  const chave = chaveServico();
  if (!url || !chave || !topicos.length) return;
  const headers: Record<string, string> = { apikey: chave, "Content-Type": "application/json" };
  // Chave antiga (JWT) também vai no Authorization; as novas (sb_secret_) só no apikey.
  if (chave.startsWith("eyJ")) headers.Authorization = `Bearer ${chave}`;
  try {
    const r = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
      body: JSON.stringify({
        messages: topicos.map((topic) => ({ topic, event: "mudou", payload: {}, private: false })),
      }),
    });
    await r.body?.cancel();
  } catch {
    // Sem aviso na hora: as telas também conferem sozinhas a cada poucos segundos.
  }
}

/** Depois de responder, avisa as telas abertas que este pedido mudou. */
export function avisarMudanca(pedidoId?: string | null) {
  const topicos = [canalPainel(), pedidoId ? `pedido:${pedidoId}` : null].filter(
    (t): t is string => Boolean(t)
  );
  after(() => enviar(topicos));
}

// Canal do estoque: só o sinal "mudou" (sem saldo nenhum). As telas do painel e
// do PDV escutam e buscam o estoque de novo pelas rotas de sempre.
export const CANAL_ESTOQUE = "estoque-mudou";

/** Depois de responder, avisa as telas abertas que o estoque mudou. */
export function avisarEstoque() {
  after(() => enviar([CANAL_ESTOQUE]));
}
