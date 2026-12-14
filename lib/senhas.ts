// Regras de senha do painel (login e equipe). Pode ser importado no servidor e
// na tela — não tem nada secreto.

export const MIN_SENHA_EQUIPE = 10;
export const MIN_SENHA_MESTRA = 12;

// Senhas que já foram públicas (inclusive a antiga senha padrão do projeto) ou
// óbvias demais: recusadas sempre, mesmo que estejam cadastradas em algum lugar.
export const SENHAS_BLOQUEADAS = new Set([
  "armazem",
  "armazém",
  "armazemdoqueijo",
  "admin",
  "administrador",
  "queijo",
  "senha",
  "password",
  "123456",
  "12345678",
  "123456789",
  "1234567890",
  "senha12345",
  "armazem123",
  "armazem2026",
  "queijo12345",
]);

export const senhaBloqueada = (senha: string) => SENHAS_BLOQUEADAS.has(senha.trim().toLowerCase());

import { normalizarLogin } from "./login";

/** O que há de errado com uma senha nova da equipe (ou null se estiver boa). */
export function problemaDaSenha(senha: string, nomeOuEmail?: string): string | null {
  if (senha.length < MIN_SENHA_EQUIPE)
    return `A senha precisa ter pelo menos ${MIN_SENHA_EQUIPE} caracteres.`;
  if (senha.length > 200) return "A senha é longa demais.";
  if (senhaBloqueada(senha)) return "Essa senha é conhecida demais. Escolha outra.";
  if (/^(.)\1+$/.test(senha)) return "Essa senha é fraca demais (um caractere repetido).";
  const quem = nomeOuEmail ?? "";
  const senhaSemAcento = normalizarLogin(senha.replace(/@/g, " "));
  const partes = quem.includes("@")
    ? [quem.split("@")[0].toLowerCase()]
    : normalizarLogin(quem).split(" ");
  if (partes.some((p) => p.length >= 4 && senhaSemAcento.replace(/ /g, "").includes(p)))
    return quem.includes("@")
      ? "A senha não pode conter o email da pessoa."
      : "A senha não pode conter o nome da pessoa.";
  return null;
}
