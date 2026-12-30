import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_ADMIN, COOKIE_USER, verificarSessao } from "./lib/sessao";
import { sessaoValeAinda } from "./lib/equipe-servidor";
import { apiPermitida, COOKIE_PERFIL, INICIO_VENDEDOR, paginaPermitida } from "./lib/permissoes";

// Portão de acesso do sistema.
//
// - /admin e /pdv: só com sessão ASSINADA pelo servidor (cookie httpOnly criado
//   em /api/entrar). Cookie escrito à mão, vencido ou adulterado não passa.
// - /api: tudo é FECHADO por padrão. Só passa sem login o que está na lista
//   abaixo (o que a loja do cliente precisa). Rota nova nasce fechada.
// - Escritas vindas de outro site são recusadas (proteção contra CSRF).
//
// Cada rota sensível confere a sessão de novo por conta própria (lib/guarda).

const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const PEDIDO_POR_ID = new RegExp(`^/api/pedidos/${UUID}$`);

const LEITURAS_PUBLICAS = new Set([
  "/api/catalogo", // vitrine
  "/api/config", // regras da loja (a rota devolve só a parte pública)
  "/api/lojas", // nomes das lojas
  "/api/estoque", // disponibilidade (a rota devolve só o saldo)
  "/api/vitrine", // página de campanha
  "/api/cep", // busca de CEP do checkout (não devolve nada do cliente)
]);

function apiPublica(metodo: string, caminho: string): boolean {
  // Conta do cliente: cada rota confere a sessão do próprio cliente.
  if (caminho.startsWith("/api/conta/")) return true;

  if (metodo === "GET" || metodo === "HEAD") {
    if (LEITURAS_PUBLICAS.has(caminho)) return true;
    // Acompanhamento do pedido pelo link (id impossível de adivinhar); a rota
    // devolve só o que não identifica o cliente.
    if (PEDIDO_POR_ID.test(caminho)) return true;
    return false;
  }
  if (metodo === "OPTIONS") return caminho === "/api/vitrine";
  if (metodo === "POST") {
    return (
      caminho === "/api/entrar" ||
      caminho === "/api/sair" ||
      caminho === "/api/pedidos" || // checkout cria o pedido
      caminho === "/api/pedidos/conferir" || // estoque na hora do "Fazer pedido" (só ids e quantidades)
      caminho === "/api/cupom" || // conferir um cupom digitado
      caminho === "/api/eventos" // jornada anônima da loja (a rota confere tudo)
    );
  }
  return false;
}

// Escrita (POST/PUT/PATCH/DELETE) só é aceita vinda do próprio site.
function mesmaOrigem(request: NextRequest): boolean {
  const m = request.method;
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return true;
  const origem = request.headers.get("origin");
  if (!origem) return true; // chamada sem navegador (não é CSRF)
  try {
    const host = new URL(origem).host;
    return (
      host === request.headers.get("host") ||
      host === request.headers.get("x-forwarded-host") ||
      host === request.nextUrl.host
    );
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(COOKIE_ADMIN)?.value;
  let sessao = await verificarSessao("admin", token);
  // Pessoa desativada (ou com a senha trocada) em Admin → Equipe perde o acesso (em até 30 s).
  if (sessao && !(await sessaoValeAinda(sessao))) sessao = null;

  // Rotas de API
  if (pathname.startsWith("/api/")) {
    if (!mesmaOrigem(request))
      return NextResponse.json({ error: "origem não permitida" }, { status: 403 });
    if (apiPublica(request.method, pathname)) return NextResponse.next();
    if (!sessao) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
    if (!apiPermitida(sessao.perfil, request.method, pathname))
      return NextResponse.json({ error: "Seu perfil não tem acesso a isso." }, { status: 403 });
    return NextResponse.next();
  }

  // Páginas protegidas (painel e PDV)
  if (sessao) {
    if (paginaPermitida(sessao.perfil, pathname)) {
      const res = NextResponse.next();
      // O menu lê o perfil de um cookie visível. Quem entrou antes de existirem
      // perfis não tem esse cookie: o portão grava a partir da sessão verificada.
      const perfil = sessao.perfil ?? "";
      const atual = request.cookies.get(COOKIE_PERFIL)?.value;
      if (atual !== perfil) {
        res.cookies.set(COOKIE_PERFIL, perfil, {
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: Math.max(60, sessao.exp - Math.floor(Date.now() / 1000)),
        });
      }
      return res;
    }
    // Vendedor numa tela só do administrador: vai para o Recebimento.
    const inicio = request.nextUrl.clone();
    inicio.pathname = INICIO_VENDEDOR;
    inicio.search = "";
    return NextResponse.redirect(inicio);
  }
  const url = request.nextUrl.clone();
  url.pathname = "/entrar";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  const resposta = NextResponse.redirect(url);
  // Cookie inválido/vencido: limpa para não ficar reenviando.
  if (token) {
    resposta.cookies.delete(COOKIE_ADMIN);
    resposta.cookies.delete(COOKIE_USER);
    resposta.cookies.delete(COOKIE_PERFIL);
  }
  return resposta;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/pdv", "/pdv/:path*", "/api/:path*"],
};
