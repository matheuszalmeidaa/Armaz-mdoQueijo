import { NextResponse } from "next/server";
import { COOKIE_ADMIN, COOKIE_USER } from "@/lib/sessao";

// Sair: apaga a sessão do painel e volta para a tela de login.
export async function POST(request: Request) {
  const res = NextResponse.redirect(new URL("/entrar", request.url), 303);
  res.cookies.delete(COOKIE_ADMIN);
  res.cookies.delete(COOKIE_USER);
  return res;
}
