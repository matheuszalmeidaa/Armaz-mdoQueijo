// Tradução dos erros do banco para mensagens da tela Equipe.
// Só usado pelas rotas /api/equipe (servidor).

type ErroBanco = { code?: string; message?: string } | null | undefined;

export function respostaDoErro(error: ErroBanco): { status: number; error: string; motivo?: string } {
  const code = error?.code ?? "";
  const msg = (error?.message ?? "").toLowerCase();
  // Função da etapa 8 ainda não existe no banco
  if (code === "PGRST202" || code === "42883")
    return { status: 503, motivo: "sem_etapa_8", error: "Falta rodar a etapa 8 (equipe) no Supabase." };
  // Tabela da etapa 3 ainda não existe
  if (code === "PGRST205" || code === "42P01" || code === "42703")
    return { status: 503, motivo: "sem_etapa_3", error: "Falta rodar a etapa 3 (login) no Supabase." };
  if (code === "23505") return { status: 409, error: "Já existe uma pessoa com esse email." };
  if (msg.includes("senha curta")) return { status: 400, error: "A senha precisa ter pelo menos 10 caracteres." };
  if (msg.includes("email invalido")) return { status: 400, error: "Email inválido." };
  if (msg.includes("nome vazio")) return { status: 400, error: "Informe o nome." };
  if (msg.includes("usuario nao encontrado")) return { status: 404, error: "Pessoa não encontrada." };
  if (msg.includes("perfil invalido")) return { status: 400, error: "Perfil inválido." };
  return { status: 500, error: "Não deu para salvar agora. Tente de novo em instantes." };
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
