// Guardas das rotas do servidor: quem é o painel, limite de tentativas e
// respostas padrão. Cada rota sensível confere a sessão ELA MESMA (além do
// portão em proxy.ts) — se o portão for alterado sem querer, a rota segue fechada.
// NUNCA importar em componente de cliente.

import { NextResponse } from "next/server";
import { sessaoAdmin, type Sessao } from "./sessao";
import { sessaoValeAinda } from "./equipe-servidor";
import { apiPermitida } from "./permissoes";

// Sessão válida E ainda aceita (pessoa ativa, senha não trocada depois dela).
async function sessaoAtiva(request: Request): Promise<Sessao | null> {
  const s = await sessaoAdmin(request);
  if (s && !(await sessaoValeAinda(s))) return null;
  return s;
}

export type Guarda =
  | { ok: true; sessao: Sessao }
  | { ok: false; resposta: NextResponse };

// Exige sessão válida do painel. Uso:
//   const g = await exigirAdmin(request); if (!g.ok) return g.resposta;
// O perfil precisa poder usar ESTA rota (tabela em permissoes.ts) — vendedor
// numa rota só do administrador recebe 403, mesmo que o portão falhe.
export async function exigirAdmin(request: Request): Promise<Guarda> {
  const sessao = await sessaoAtiva(request);
  if (!sessao)
    return {
      ok: false,
      resposta: NextResponse.json({ error: "não autorizado" }, { status: 401 }),
    };
  if (!apiPermitida(sessao.perfil, request.method, new URL(request.url).pathname))
    return {
      ok: false,
      resposta: NextResponse.json({ error: "Seu perfil não tem acesso a isso." }, { status: 403 }),
    };
  return { ok: true, sessao };
}

// Alguém da equipe, com acesso a esta rota? (para respostas que mostram mais
// detalhes a quem é do painel)
export async function ehAdmin(request: Request): Promise<boolean> {
  const sessao = await sessaoAtiva(request);
  return sessao !== null && apiPermitida(sessao.perfil, request.method, new URL(request.url).pathname);
}

// IP de quem chamou (a Vercel preenche x-forwarded-for; o primeiro é o cliente).
export function ipDe(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim().slice(0, 64) || "desconhecido";
  return request.headers.get("x-real-ip")?.slice(0, 64) || "desconhecido";
}

// --- Limite de tentativas (em memória, por instância do servidor) ---
// Freia força bruta e abuso. É um freio, não a única defesa: a defesa de
// verdade é a senha forte e a sessão assinada.
type Balde = { n: number; ate: number };
const baldes = new Map<string, Balde>();

function limpar(agora: number) {
  if (baldes.size < 5000) return;
  for (const [k, b] of baldes) if (b.ate <= agora) baldes.delete(k);
}

// Conta uma tentativa. `ok: false` quando passou do máximo na janela.
export function limitar(
  chave: string,
  max: number,
  janelaMs: number
): { ok: boolean; esperaSeg: number } {
  const agora = Date.now();
  limpar(agora);
  const b = baldes.get(chave);
  if (!b || b.ate <= agora) {
    baldes.set(chave, { n: 1, ate: agora + janelaMs });
    return { ok: true, esperaSeg: 0 };
  }
  b.n += 1;
  if (b.n > max) return { ok: false, esperaSeg: Math.ceil((b.ate - agora) / 1000) };
  return { ok: true, esperaSeg: 0 };
}

// Consulta sem contar (para decidir antes de fazer o trabalho caro).
export function estourou(chave: string, max: number): number {
  const b = baldes.get(chave);
  const agora = Date.now();
  if (!b || b.ate <= agora || b.n < max) return 0;
  return Math.ceil((b.ate - agora) / 1000);
}

export function zerarLimite(chave: string) {
  baldes.delete(chave);
}

export function muitasTentativas(esperaSeg: number) {
  return NextResponse.json(
    { error: "muitas tentativas", esperaSeg },
    { status: 429, headers: { "Retry-After": String(Math.max(1, esperaSeg)) } }
  );
}

// Respostas com dado pessoal nunca ficam em cache de navegador/CDN.
export const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

// Texto vindo de fora: garante string, corta no tamanho e remove controle.
export function texto(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
