import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Cliente SERVIDOR com a service_role — ignora RLS. NUNCA importar em componente
// de cliente; só em Route Handlers (app/api/**). A chave fica em
// SUPABASE_SERVICE_ROLE_KEY (sem NEXT_PUBLIC → não vai para o navegador).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabaseAdminConfigurado = Boolean(url && service);

// --- Disjuntor do banco ---
// Sem isto, com o banco fora do ar cada visitante esperava a rede desistir
// (medido em produção: 7 a 9 segundos por chamada; um pedido enviado a um banco
// que não responde ficava 5 minutos pendurado) antes de a loja cair no plano B.
// Agora:
// - toda chamada tem prazo: leitura LEITURA_MAX_MS, gravação ESCRITA_MAX_MS
//   (envio de foto não tem prazo — pode ser grande);
// - depois de uma falha de rede, as próximas LEITURAS pulam o banco na hora,
//   por um tempo que cresce enquanto ele continuar fora (10 s, 20 s, 40 s… até
//   5 min). Ao fim desse tempo, uma leitura testa de novo;
// - GRAVAÇÕES (pedido, login, cadastro) nunca são puladas: sempre tentam de
//   verdade — e qualquer resposta do banco fecha o disjuntor na hora.
const LEITURA_MAX_MS = 3000;
const ESCRITA_MAX_MS = 12_000;
const PAUSA_MIN_MS = 10_000;
const PAUSA_MAX_MS = 5 * 60_000;

let foraAte = 0;
let pausaAtual = PAUSA_MIN_MS;

/** O banco falhou há pouco? (as leituras estão pulando direto para o plano B) */
export function bancoForaDoAr(): boolean {
  return Date.now() < foraAte;
}

function marcarFora() {
  // Várias chamadas costumam falhar juntas (uma página dispara 3 ou 4): só a
  // primeira abre o disjuntor; as outras não esticam o prazo.
  if (bancoForaDoAr()) return;
  foraAte = Date.now() + pausaAtual;
  pausaAtual = Math.min(pausaAtual * 2, PAUSA_MAX_MS);
}

function marcarOk() {
  foraAte = 0;
  pausaAtual = PAUSA_MIN_MS;
}

/**
 * Uma leitura passou do prazo de quem chamou (ex.: a página do produto espera
 * pouco): as próximas não esperam de novo. Se o banco só estava lento, a
 * própria resposta dele, quando chegar, fecha o disjuntor.
 */
export function avisarBancoLento() {
  marcarFora();
}

const buscarComDisjuntor: typeof fetch = async (input, init) => {
  const metodo = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  const leitura = metodo === "GET" || metodo === "HEAD";

  if (leitura && bancoForaDoAr()) {
    throw new TypeError("fetch failed (banco fora do ar)");
  }

  const endereco =
    typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const arquivo = endereco.includes("/storage/v1/");
  const prazoMs = leitura ? LEITURA_MAX_MS : arquivo ? 0 : ESCRITA_MAX_MS;

  const doChamador = init?.signal ?? undefined;
  const limite = prazoMs ? AbortSignal.timeout(prazoMs) : undefined;
  const signal =
    doChamador && limite ? AbortSignal.any([doChamador, limite]) : (limite ?? doChamador);

  try {
    const res = await fetch(input, { ...init, signal });
    // Respondeu (mesmo com erro HTTP): o banco está alcançável.
    marcarOk();
    return res;
  } catch (e) {
    // Quem cancelou foi o próprio chamador (prazo dele, mais curto): não diz
    // nada sobre o banco. Falha de rede ou o nosso prazo: banco fora.
    const canceladoPeloChamador = Boolean(doChamador?.aborted) && !limite?.aborted;
    if (!canceladoPeloChamador) marcarFora();
    throw e;
  }
};

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!url || !service) return null;
  return createClient(url, service, {
    auth: { persistSession: false },
    // A biblioteca, por padrão, repete sozinha cada leitura que falha (3 vezes,
    // esperando 1 + 2 + 4 segundos): era isso que segurava o visitante por 7
    // segundos com o banco fora. Aqui quem cuida de falha é o disjuntor acima;
    // as telas já tentam de novo sozinhas a cada poucos segundos.
    db: { retry: false },
    global: { fetch: buscarComDisjuntor },
  });
}
