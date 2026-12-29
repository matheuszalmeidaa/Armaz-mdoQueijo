// Avisos de pedido no celular da equipe (Web Push).
//
// Como funciona: cada aparelho da equipe que liga os avisos entrega ao servidor
// um "endereço de aviso" (do Google, da Apple, da Mozilla ou da Microsoft).
// Quando um cliente faz pedido, o servidor manda um aviso curto para cada
// endereço e o aparelho toca, mesmo com o painel fechado.
//
// O aviso NÃO leva dado do cliente (aparece na tela bloqueada): só o número do
// pedido, se é entrega ou retirada, a quantidade de itens e o total.
//
// Onde fica guardado: numa linha própria ("avisos") da tabela config_app, que
// só as rotas do servidor alcançam (a chave pública do site não lê essa
// tabela). Lá ficam o par de chaves que assina os avisos e a lista de aparelhos.
// A linha "principal" da mesma tabela (regras da loja) não é tocada.
//
// NUNCA importar em componente de cliente.

import { createHash } from "node:crypto";
import { after } from "next/server";
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "./supabase-admin";
import { sessaoValeAinda } from "./equipe-servidor";
import type { Sessao } from "./sessao";

const LINHA = "avisos";
const MAX_APARELHOS = 40;
const IDENTIFICACAO = "https://armazemdoqueijo.com"; // quem assina os avisos (exigido pelo padrão)
const TELA_DO_AVISO = "/admin/recebimento";

/** Só os serviços de aviso dos navegadores: o servidor nunca chama outro endereço. */
const SERVICOS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge e Samsung no Android; Chrome no computador
  /^[a-z0-9-]+\.push\.apple\.com$/, // iPhone, iPad e Safari
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^[a-z0-9-]+\.notify\.windows\.com$/, // Edge no Windows
];

export type Aparelho = {
  id: string; // resumo do endereço (o endereço em si nunca sai do servidor)
  endpoint: string;
  p256dh: string;
  auth: string;
  quem: string; // nome de quem ligou
  perfil: string;
  sub: string; // id de quem ligou (para parar de avisar se a pessoa for desativada)
  iat: number; // quando a sessão dela foi aberta
  plataforma: string;
  desde: string;
};

type Guardado = { vapid?: { publica: string; privada: string }; aparelhos?: Aparelho[] };

export type Aviso = { titulo: string; corpo: string; url?: string; tag?: string };


export const idDoEndereco = (endpoint: string) =>
  createHash("sha256").update(endpoint).digest("hex").slice(0, 16);

/** O endereço é de um serviço de aviso conhecido, em https? */
export function enderecoValido(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.username && !u.port && SERVICOS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

async function ler(db: SupabaseClient): Promise<Guardado | null> {
  const { data, error } = await db.from("config_app").select("dados").eq("id", LINHA).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.dados ?? null) as Guardado | null;
}

async function gravar(db: SupabaseClient, dados: Guardado) {
  const { error } = await db
    .from("config_app")
    .upsert({ id: LINHA, dados, atualizado_em: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/**
 * Chaves que assinam os avisos. Criadas sozinhas no primeiro uso e guardadas no
 * banco — não há nada para configurar na hospedagem.
 */
async function chaves(db: SupabaseClient): Promise<{ dados: Guardado; publica: string; privada: string }> {
  let dados = await ler(db);
  if (!dados?.vapid?.publica || !dados.vapid.privada) {
    const par = webpush.generateVAPIDKeys();
    const novo: Guardado = { ...(dados ?? {}), vapid: { publica: par.publicKey, privada: par.privateKey } };
    if (dados) await gravar(db, novo);
    else {
      // Primeira vez: "insert" (e não "upsert") para dois acessos simultâneos não
      // criarem duas chaves diferentes. Quem perder a corrida usa a que ficou.
      await db.from("config_app").insert({ id: LINHA, dados: novo, atualizado_em: new Date().toISOString() });
    }
    dados = await ler(db);
    if (!dados?.vapid?.publica || !dados.vapid.privada) throw new Error("não foi possível guardar as chaves dos avisos");
  }
  return { dados, publica: dados.vapid.publica, privada: dados.vapid.privada };
}

/** Chave pública (a que o aparelho usa para se inscrever). null sem banco. */
export async function chavePublicaDosAvisos(): Promise<string | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;
  return (await chaves(db)).publica;
}

export type AparelhoVisivel = Pick<Aparelho, "id" | "quem" | "perfil" | "plataforma" | "desde">;

const visivel = (a: Aparelho): AparelhoVisivel => ({
  id: a.id,
  quem: a.quem,
  perfil: a.perfil,
  plataforma: a.plataforma,
  desde: a.desde,
});

export async function listarAparelhos(): Promise<AparelhoVisivel[]> {
  const db = getSupabaseAdmin();
  if (!db) return [];
  return ((await ler(db))?.aparelhos ?? []).map(visivel);
}

/** Liga (ou renova) os avisos de um aparelho. Devolve o id dele e a chave em uso. */
export async function guardarAparelho(
  sessao: Sessao,
  assinatura: { endpoint: string; p256dh: string; auth: string },
  plataforma: string
): Promise<{ id: string; chave: string }> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("sem banco");
  const { dados, publica } = await chaves(db);
  const id = idDoEndereco(assinatura.endpoint);
  const anteriores = dados.aparelhos ?? [];
  const antigo = anteriores.find((a) => a.id === id);
  const novo: Aparelho = {
    id,
    endpoint: assinatura.endpoint,
    p256dh: assinatura.p256dh,
    auth: assinatura.auth,
    quem: sessao.nome,
    perfil: sessao.perfil ?? "",
    sub: sessao.sub,
    iat: sessao.iat ?? 0,
    plataforma,
    desde: antigo?.desde ?? new Date().toISOString(),
  };
  // Os mais novos ficam; passando do limite, saem os mais antigos.
  const aparelhos = [...anteriores.filter((a) => a.id !== id), novo].slice(-MAX_APARELHOS);
  await gravar(db, { ...dados, aparelhos });
  return { id, chave: publica };
}

/** Desliga os avisos de aparelhos (por id). Devolve quantos saíram. */
export async function tirarAparelhos(ids: string[]): Promise<number> {
  const db = getSupabaseAdmin();
  if (!db || !ids.length) return 0;
  const dados = await ler(db);
  const antes = dados?.aparelhos ?? [];
  const depois = antes.filter((a) => !ids.includes(a.id));
  if (dados && depois.length !== antes.length) await gravar(db, { ...dados, aparelhos: depois });
  return antes.length - depois.length;
}

export type ResultadoEnvio = { aparelhos: number; enviados: number; falhas: number; removidos: number };

/**
 * Manda o aviso. `so`: só para este aparelho (teste). Aparelho que o serviço diz
 * não existir mais (app desinstalado, permissão retirada) sai da lista; o de
 * pessoa desativada na Equipe também.
 */
export async function enviarAviso(aviso: Aviso, so?: string): Promise<ResultadoEnvio> {
  const r: ResultadoEnvio = { aparelhos: 0, enviados: 0, falhas: 0, removidos: 0 };
  const db = getSupabaseAdmin();
  if (!db) return r;
  const dados = await ler(db);
  const todos = dados?.aparelhos ?? [];
  const alvos = so ? todos.filter((a) => a.id === so) : todos;
  if (!alvos.length || !dados?.vapid) return r;
  r.aparelhos = alvos.length;

  const corpo = JSON.stringify({
    titulo: aviso.titulo.slice(0, 80),
    corpo: aviso.corpo.slice(0, 200),
    url: aviso.url ?? TELA_DO_AVISO,
    tag: aviso.tag ?? "armazem-aviso",
  });
  const sair: string[] = [];
  await Promise.all(
    alvos.map(async (a) => {
      try {
        if (!(await sessaoValeAinda({ sub: a.sub, iat: a.iat }))) {
          sair.push(a.id); // pessoa desativada ou com a senha trocada: para de avisar
          return;
        }
        await webpush.sendNotification(
          { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          corpo,
          {
            vapidDetails: { subject: IDENTIFICACAO, publicKey: dados.vapid!.publica, privateKey: dados.vapid!.privada },
            TTL: 60 * 60, // se o aparelho estiver sem internet, o aviso espera até 1 hora
            urgency: "high",
            timeout: 6000,
          }
        );
        r.enviados += 1;
      } catch (e) {
        const status = (e as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) sair.push(a.id);
        else r.falhas += 1;
      }
    })
  );
  if (sair.length) r.removidos = await tirarAparelhos(sair).catch(() => 0);
  return r;
}

const reais = (v: unknown) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Texto do aviso de um pedido novo — sem nome, telefone ou endereço do cliente. */
export function avisoDoPedido(p: Record<string, unknown>): Aviso {
  const numero = typeof p.numero === "string" && p.numero ? p.numero.replace(/^#/, "") : "";
  const itens = Array.isArray(p.itens) ? p.itens.length : 0;
  const partes = [
    p.modo === "retirada" ? "Retirada na loja" : "Entrega",
    itens ? `${itens} ${itens === 1 ? "item" : "itens"}` : "",
    reais(p.total),
    p.agendado ? "agendado" : "",
  ].filter(Boolean);
  return {
    titulo: numero ? `Pedido novo #${numero}` : "Pedido novo",
    corpo: partes.join(" · "),
    url: TELA_DO_AVISO,
    tag: typeof p.id === "string" ? `pedido-${p.id}` : undefined,
  };
}

/** Depois de responder ao cliente, avisa os aparelhos da equipe do pedido novo. */
export function avisarEquipeDoPedido(pedido: Record<string, unknown> | null | undefined) {
  if (!pedido) return;
  after(async () => {
    try {
      await enviarAviso(avisoDoPedido(pedido));
    } catch {
      // Aviso é um extra: o pedido já está salvo e aparece no painel.
    }
  });
}
