// Quem pode o quê no painel. Uma tabela só, usada pelo portão (proxy.ts), pelas
// rotas do servidor (guarda.ts) e pelo menu do painel — assim nada fica
// liberado por esquecimento em um dos três lugares.
//
// Administrador: tudo.
// Vendedor (funcionário da loja): operação do dia — PDV, receber pedidos,
// estoque e conferência. Não vê clientes, relatórios, faturamento, preços,
// equipe nem configurações.
//
// Qualquer perfil diferente de "Administrador" recebe só o acesso de Vendedor
// (o menor), inclusive perfis com nome desconhecido.

export type Perfil = "Administrador" | "Vendedor";
export const PERFIS: Perfil[] = ["Administrador", "Vendedor"];

export const COOKIE_PERFIL = "armazem_perfil"; // só para o menu; não dá acesso a nada

export const ehAdministrador = (perfil?: string | null) => perfil === "Administrador";

export const INICIO_VENDEDOR = "/admin/recebimento";

/** Telas que o Vendedor abre (o resto manda para o Recebimento). */
export const PAGINAS_VENDEDOR = [
  "/pdv",
  "/admin/recebimento",
  "/admin/pedidos",
  "/admin/estoque",
  "/admin/conferencia",
];

const dentro = (caminho: string, base: string) =>
  caminho === base || caminho.startsWith(base + "/");

export function paginaPermitida(perfil: string | undefined | null, caminho: string): boolean {
  if (ehAdministrador(perfil)) return true;
  return PAGINAS_VENDEDOR.some((p) => dentro(caminho, p));
}

/** Rotas da API que o Vendedor usa (além das públicas, que valem para todos). */
const API_VENDEDOR: { metodo: string[]; caminho: RegExp }[] = [
  { metodo: ["GET", "POST"], caminho: /^\/api\/pedidos$/ },
  { metodo: ["GET", "PATCH"], caminho: /^\/api\/pedidos\/[^/]+$/ },
  { metodo: ["GET", "PUT"], caminho: /^\/api\/estoque$/ },
  { metodo: ["GET"], caminho: /^\/api\/(config|lojas|catalogo|vitrine)$/ },
  { metodo: ["POST"], caminho: /^\/api\/(sair|cupom)$/ },
  // avisos de pedido no próprio celular (ligar, testar, desligar)
  { metodo: ["GET", "POST", "DELETE"], caminho: /^\/api\/avisos$/ },
  { metodo: ["POST"], caminho: /^\/api\/avisos\/teste$/ },
];

export function apiPermitida(
  perfil: string | undefined | null,
  metodo: string,
  caminho: string
): boolean {
  if (ehAdministrador(perfil)) return true;
  const m = metodo.toUpperCase() === "HEAD" ? "GET" : metodo.toUpperCase();
  return API_VENDEDOR.some((r) => r.metodo.includes(m) && r.caminho.test(caminho));
}
