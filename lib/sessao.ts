// Sessões assinadas (HMAC-SHA256) — usadas pelo portão (proxy.ts) e pelas rotas.
//
// O cookie carrega os dados da sessão + uma assinatura feita com um segredo que
// só o servidor conhece. Sem o segredo ninguém consegue criar nem alterar uma
// sessão: escrever o cookie à mão no navegador não dá acesso a nada.
//
// Só Web Crypto (crypto.subtle), para rodar igual no proxy e nas rotas.
// NUNCA importar em componente de cliente.

export const COOKIE_ADMIN = "armazem_sessao";
// Nome de quem entrou, legível pela tela (não é segredo e não dá acesso).
export const COOKIE_USER = "armazem_user";
export const COOKIE_CLIENTE = "armazem_cliente";

export type TipoSessao = "admin" | "cliente";

export type Sessao = {
  tipo: TipoSessao;
  sub: string; // id de quem entrou
  nome: string;
  perfil?: string; // só admin: "Administrador", "Vendedor"...
  exp: number; // vencimento (segundos desde 1970)
  iat?: number; // quando foi aberta (segundos desde 1970)
};

const ROTULO: Record<TipoSessao, string> = {
  admin: "armazem/sessao/v1/admin",
  cliente: "armazem/sessao/v1/cliente",
};

const enc = new TextEncoder();
const dec = new TextDecoder();

// Segredo do servidor. Preferência: SESSAO_SEGREDO; senão deriva da chave de
// serviço do banco (que já é secreta e só existe no servidor). Em produção, sem
// nenhum dos dois, NÃO há sessão possível (porta fechada, nunca aberta).
function segredoBruto(): string | null {
  const proprio = process.env.SESSAO_SEGREDO?.trim();
  if (proprio && proprio.length >= 32) return proprio;
  const servico = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (servico && servico.length >= 32) return `srk:${servico}`;
  if (process.env.NODE_ENV !== "production")
    return "somente-desenvolvimento-local-nao-vale-em-producao";
  return null;
}

export function sessaoDisponivel(): boolean {
  return segredoBruto() !== null;
}

const chaves = new Map<string, Promise<CryptoKey>>();

async function importar(bytes: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    bytes as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

// Uma chave por tipo de sessão (admin × cliente): um cookie de cliente nunca
// vale como cookie do painel, mesmo que alguém troque o nome do cookie.
function chaveDe(tipo: TipoSessao): Promise<CryptoKey> | null {
  const bruto = segredoBruto();
  if (!bruto) return null;
  const id = `${tipo}:${bruto}`;
  let k = chaves.get(id);
  if (!k) {
    k = (async () => {
      const mestre = await importar(enc.encode(bruto));
      const derivada = await crypto.subtle.sign(
        "HMAC",
        mestre,
        enc.encode(ROTULO[tipo])
      );
      return importar(new Uint8Array(derivada));
    })();
    chaves.set(id, k);
  }
  return k;
}

function paraB64url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function deB64url(texto: string): Uint8Array | null {
  try {
    const b64 = texto.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

// Cria o valor do cookie. Retorna null quando o servidor não tem segredo.
export async function assinarSessao(
  dados: Omit<Sessao, "exp" | "iat">,
  duracaoSeg: number
): Promise<string | null> {
  const chave = chaveDe(dados.tipo);
  if (!chave) return null;
  const agora = Math.floor(Date.now() / 1000);
  const sessao: Sessao = {
    ...dados,
    iat: agora,
    exp: agora + Math.floor(duracaoSeg),
  };
  const corpo = paraB64url(enc.encode(JSON.stringify(sessao)));
  const assinatura = await crypto.subtle.sign(
    "HMAC",
    await chave,
    enc.encode(corpo)
  );
  return `${corpo}.${paraB64url(new Uint8Array(assinatura))}`;
}

// Confere assinatura, tipo e vencimento. Qualquer coisa fora do esperado = null.
export async function verificarSessao(
  tipo: TipoSessao,
  token: string | undefined | null
): Promise<Sessao | null> {
  if (!token || token.length > 2048) return null;
  const ponto = token.indexOf(".");
  if (ponto <= 0 || ponto !== token.lastIndexOf(".")) return null;
  const corpo = token.slice(0, ponto);
  const assinatura = deB64url(token.slice(ponto + 1));
  const chave = chaveDe(tipo);
  if (!assinatura || !chave) return null;

  let ok = false;
  try {
    ok = await crypto.subtle.verify(
      "HMAC",
      await chave,
      assinatura as BufferSource,
      enc.encode(corpo)
    );
  } catch {
    return null;
  }
  if (!ok) return null;

  const bytes = deB64url(corpo);
  if (!bytes) return null;
  try {
    const s = JSON.parse(dec.decode(bytes)) as Sessao;
    if (s?.tipo !== tipo || typeof s.sub !== "string" || !s.sub) return null;
    if (typeof s.exp !== "number" || s.exp * 1000 <= Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

// Lê um cookie do cabeçalho (funciona com Request e NextRequest).
export function lerCookie(request: Request, nome: string): string | undefined {
  const cabecalho = request.headers.get("cookie");
  if (!cabecalho) return undefined;
  for (const parte of cabecalho.split(";")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    if (parte.slice(0, i).trim() === nome) {
      const v = parte.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return undefined;
}

export function sessaoAdmin(request: Request): Promise<Sessao | null> {
  return verificarSessao("admin", lerCookie(request, COOKIE_ADMIN));
}

export function sessaoCliente(request: Request): Promise<Sessao | null> {
  return verificarSessao("cliente", lerCookie(request, COOKIE_CLIENTE));
}

// Opções padrão dos cookies de sessão (httpOnly: o JavaScript da página não lê).
export function opcoesCookie(maxAgeSeg: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeg,
  };
}
