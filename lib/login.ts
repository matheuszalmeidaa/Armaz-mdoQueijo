// Login da equipe = nome e sobrenome. Guardado sem acento, em minúsculas e com
// um espaço entre as palavras ("Maria  Silva" e "maria silva" são o mesmo).
// Quem foi cadastrado antes, com email, continua entrando pelo email.
// Pode ser importado no servidor e na tela.

export function normalizarLogin(valor: string): string {
  const t = (valor ?? "").trim();
  if (t.includes("@")) return t.toLowerCase().slice(0, 200);
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // tira acentos
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[^a-z0-9' -]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** Tem nome e sobrenome? (duas palavras ou mais) */
export const loginValido = (login: string) => /^[a-z0-9'-]+( [a-z0-9'-]+)+$/.test(login);
