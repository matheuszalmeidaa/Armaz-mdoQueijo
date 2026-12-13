// Equipe do painel, no servidor: quem ainda pode entrar.
// NUNCA importar em componente de cliente.
//
// A sessão do painel é um cookie assinado que vale até 12 h (ou 30 dias com
// "manter conectado"). Para que desativar uma pessoa ou trocar a senha dela em
// Admin → Equipe tire o acesso de verdade, o portão (proxy.ts) e as rotas
// conferem aqui se a sessão ainda vale. A resposta do banco fica guardada por
// 30 s para não consultar a cada clique.

import { bancoForaDoAr, getSupabaseAdmin } from "./supabase-admin";
import type { Sessao } from "./sessao";

const VALIDADE_MS = 30_000;
const FOLGA_RELOGIO_MS = 2_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Situacao = { ativo: boolean; desde: number | null };
const guardado = new Map<string, Situacao & { ate: number }>();

async function lerSituacao(id: string): Promise<Situacao | null> {
  const db = getSupabaseAdmin();
  if (!db || bancoForaDoAr()) return null;
  try {
    let r = await db.from("usuarios").select("ativo, sessoes_desde").eq("id", id).maybeSingle();
    // Etapa 8 ainda não rodou: a coluna não existe, confere só "ativo".
    if (r.error?.code === "42703")
      r = await db.from("usuarios").select("ativo").eq("id", id).maybeSingle();
    if (r.error) return null;
    const linha = r.data as { ativo?: boolean; sessoes_desde?: string | null } | null;
    const desde = linha?.sessoes_desde ? Date.parse(linha.sessoes_desde) : NaN;
    return { ativo: Boolean(linha?.ativo), desde: Number.isFinite(desde) ? desde : null };
  } catch {
    return null;
  }
}

/**
 * A sessão ainda vale?
 * - Quem entrou com a senha mestra (ADMIN_SENHA) não é da tabela: sempre sim.
 * - Pessoa desativada ou apagada: não.
 * - Sessão aberta antes da última troca de senha ou desativação: não.
 * - Banco fora do ar: mantém a última resposta (ou sim) — o painel não fica
 *   trancado por uma falha de rede.
 */
export async function sessaoValeAinda(sessao: Pick<Sessao, "sub" | "iat">): Promise<boolean> {
  const id = sessao.sub;
  if (!UUID.test(id)) return true;
  const agora = Date.now();
  let s: Situacao | undefined;
  const ultimo = guardado.get(id);
  if (ultimo && ultimo.ate > agora) s = ultimo;
  else {
    const lida = await lerSituacao(id);
    // Só guarda "ativa": quem foi reativado entra na hora, sem esperar o cache.
    if (lida?.ativo) guardado.set(id, { ...lida, ate: agora + VALIDADE_MS });
    else if (lida) guardado.delete(id);
    s = lida ?? ultimo;
  }
  if (!s) return true;
  if (!s.ativo) return false;
  if (s.desde !== null && (sessao.iat ?? 0) * 1000 + FOLGA_RELOGIO_MS < s.desde) return false;
  return true;
}

/** Esquece a resposta guardada (depois de desativar, reativar ou trocar a senha). */
export function esquecerUsuario(id: string) {
  guardado.delete(id);
}
