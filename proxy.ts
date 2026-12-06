import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Portão de acesso:
// - /admin e /pdv exigem sessão (cookie httpOnly setado por /api/entrar).
// - API: leituras (GET) seguem abertas (a loja/cliente precisam delas) e o
//   checkout pode criar pedido (POST /api/pedidos); login/logout livres.
//   Qualquer outra escrita (config, catálogo, estoque, lojas, upload, status
//   do pedido) exige sessão — evita alteração anônima dos dados da loja.
// Quando entrar o Supabase Auth, troca-se por verificação real (dono × operador).
const COOKIE = "armazem_sessao";

function apiLivreSemLogin(request: NextRequest): boolean {
  const p = request.nextUrl.pathname;
  if (p === "/api/entrar" || p === "/api/sair") return true;
  if (request.method === "GET") {
    // A lista COMPLETA de pedidos é só do painel (contém telefone/endereço de
    // todos). O cliente vê os seus por telefone (?telefone=) ou por id
    // (/api/pedidos/<id>); as demais leituras (loja, config) seguem abertas.
    if (p === "/api/pedidos" && !request.nextUrl.searchParams.has("telefone"))
      return false;
    return true;
  }
  if (request.method === "POST" && p === "/api/pedidos") return true; // checkout
  return false;
}

export function proxy(request: NextRequest) {
  const logado = request.cookies.has(COOKIE);
  const { pathname, search } = request.nextUrl;

  // Rotas de API
  if (pathname.startsWith("/api/")) {
    if (apiLivreSemLogin(request) || logado) return NextResponse.next();
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }

  // Páginas protegidas (painel e PDV)
  if (logado) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/entrar";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/pdv", "/pdv/:path*", "/api/:path*"],
};
