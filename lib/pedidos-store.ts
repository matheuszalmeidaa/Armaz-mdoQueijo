"use client";

// Fonte única de pedidos ao vivo, ligada ao Supabase pelas rotas de servidor
// (/api/pedidos) — é o que faz o pedido do celular do cliente cair na loja em
// OUTRO aparelho. A lista completa só existe no painel/PDV (com login); o
// aparelho do cliente guarda apenas os pedidos que ele mesmo fez.
//
// As telas NÃO mudam: continuam usando usePedidosLive / useUltimoPedido /
// useClientes / adicionarPedido / registrarVendaPDV / avancarStatus.

import { escutar } from "./ao-vivo";
import { idsJornada } from "./jornada";
import { useEffect, useState } from "react";

// "Cancelado" é um status de verdade: fora do fluxo, fora das somas de venda.
// (Antes, cancelar marcava o pedido como "Entregue".)
export type StatusLive = "Novo" | "Preparando" | "Em rota" | "Entregue" | "Cancelado";
export const FLUXO: StatusLive[] = ["Novo", "Preparando", "Em rota", "Entregue"];

export type ItemLive = {
  nome: string;
  qtd: string; // rótulo p/ exibição/comanda (ex.: "30 kg", "2 un")
  preco: number; // subtotal da linha
  // Campos ricos (opcionais; ausência = item antigo simples):
  adicionais?: { nome: string; preco: number }[]; // complementos escolhidos
  produtoId?: string;
  qtdNum?: number; // quantidade numérica
  unidade?: "kg" | "un";
  precoUnit?: number; // preço por kg/un
  desconto?: number; // desconto em R$ na linha
  pesoRealG?: number; // peso realmente separado (atacado)
  baixaQtd?: number; // quantidade p/ baixa de estoque (kg p/ peso, un p/ unidade)
  origem?: string; // de onde entrou no carrinho (ex.: "combina-oferta")
  combinaDe?: string; // produto que puxou a sugestão do "Combina com"
};
export type PagoStatus = "pendente" | "pago" | "parcial";
export type EventoHistorico = { em: number; texto: string };
export type PedidoLive = {
  id: string;
  numero: string;
  criadoEm: number;
  cliente: string;
  telefone?: string;
  canal: "Delivery" | "PDV" | "Atacado";
  modo: "entrega" | "retirada";
  entrega: string;
  pagamento: string;
  itens: ItemLive[];
  total: number;
  status: StatusLive;
  agendado?: boolean; // pedido feito com a loja fechada (combinar horário)
  pago?: boolean; // compat: marcado como pago
  pagoStatus?: PagoStatus;
  valorPago?: number;
  observacao?: string;
  historico?: EventoHistorico[];
};

const KEY = "armazem-pedidos-live";
const KEY_ULTIMO = "armazem-ultimo-pedido";
const KEY_MEUS = "armazem-meus-pedidos";
const EVT = "pedidos-live-change";

// Histórico leve dos pedidos DESTE aparelho (para o cliente ver "Meus pedidos").
export type MeuPedido = {
  id: string;
  numero: string;
  criadoEm: number;
  total: number;
  modo: "entrega" | "retirada";
};
export function registrarMeuPedido(p: PedidoLive) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(KEY_MEUS);
    const lista: MeuPedido[] = raw ? JSON.parse(raw) : [];
    const nova = [
      {
        id: p.id,
        numero: p.numero,
        criadoEm: p.criadoEm,
        total: p.total,
        modo: p.modo,
      },
      ...lista.filter((x) => x.id !== p.id),
    ].slice(0, 20);
    localStorage.setItem(KEY_MEUS, JSON.stringify(nova));
  } catch {}
}
export function useMeusPedidos(): MeuPedido[] {
  const [lista, setLista] = useState<MeuPedido[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY_MEUS);
      if (raw) setLista(JSON.parse(raw));
    } catch {}
  }, []);
  return lista;
}

// Produtos que este aparelho já comprou (mais recentes primeiro) — alimenta o
// "Comprados anteriormente" da loja. Vem só dos pedidos guardados no aparelho.
export function useCompradosAntes(max = 10): string[] {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const meus = new Set(
        (JSON.parse(localStorage.getItem(KEY_MEUS) || "[]") as MeuPedido[]).map((p) => p.id)
      );
      const vistos = new Set<string>();
      const lista: string[] = [];
      for (const p of ler().sort((a, b) => b.criadoEm - a.criadoEm)) {
        if (!meus.has(p.id)) continue; // só pedidos feitos pelo cliente neste aparelho
        for (const it of p.itens) {
          if (it.produtoId && !vistos.has(it.produtoId)) {
            vistos.add(it.produtoId);
            lista.push(it.produtoId);
          }
        }
      }
      setIds(lista.slice(0, max));
    } catch {}
  }, [max]);
  return ids;
}

// --- localStorage (cache / reserva sem banco) ---
function ler(): PedidoLive[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(KEY);
  if (raw === null) return [];
  try {
    return JSON.parse(raw) as PedidoLive[];
  } catch {
    return [];
  }
}

function salvarLocal(lista: PedidoLive[]) {
  localStorage.setItem(KEY, JSON.stringify(lista));
}

// --- Ponte com o servidor (Supabase via /api/pedidos) ---
type Row = {
  id: string;
  numero: string;
  cliente: string;
  telefone: string | null;
  canal: "Delivery" | "PDV" | "Atacado";
  modo: "entrega" | "retirada";
  entrega: string | null;
  pagamento: string | null;
  itens: ItemLive[] | null;
  total: number | string;
  status: StatusLive;
  agendado: boolean | null;
  pago?: boolean | null;
  pago_status?: PagoStatus | null;
  valor_pago?: number | string | null;
  observacao?: string | null;
  historico?: EventoHistorico[] | null;
  criado_em: string;
};

function rowParaLive(r: Row): PedidoLive {
  return {
    id: r.id,
    numero: r.numero,
    criadoEm: new Date(r.criado_em).getTime(),
    cliente: r.cliente,
    telefone: r.telefone ?? undefined,
    canal: r.canal,
    modo: r.modo,
    entrega: r.entrega ?? "",
    pagamento: r.pagamento ?? "",
    itens: Array.isArray(r.itens) ? r.itens : [],
    total: Number(r.total) || 0,
    status: r.status,
    agendado: Boolean(r.agendado),
    pago: Boolean(r.pago),
    pagoStatus: (r.pago_status as PagoStatus) ?? (r.pago ? "pago" : "pendente"),
    valorPago: Number(r.valor_pago) || 0,
    observacao: r.observacao ?? undefined,
    historico: Array.isArray(r.historico) ? r.historico : [],
  };
}

// Telas internas (painel e PDV, com login) enxergam a lista de pedidos da loja.
// Na loja do cliente não existe lista: cada aparelho conhece só os pedidos que
// ele mesmo fez, e acompanha cada um pelo link do pedido.
function telaInterna(): boolean {
  if (typeof window === "undefined") return false;
  return /^\/(admin|pdv)(\/|$)/.test(window.location.pathname);
}

// Retorna a lista do servidor, ou null quando não há banco (modo local).
// Resposta do servidor: a lista, "sem banco" (site sem banco configurado:
// modo local de demonstração) ou "fora" (banco configurado mas sem responder).
type Busca = { lista: PedidoLive[]; aoVivo?: string } | { semBanco: true } | { fora: true };
async function buscarServidor(): Promise<Busca> {
  if (!telaInterna()) return { semBanco: true };
  try {
    const res = await fetch("/api/pedidos", { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (j.semBanco) return { semBanco: true };
    if (!res.ok || j.error) return { fora: true };
    return {
      lista: (j.pedidos ?? []).map(rowParaLive),
      aoVivo: typeof j.aoVivo === "string" ? j.aoVivo : undefined,
    };
  } catch {
    return { fora: true };
  }
}

// Envia o pedido ao servidor. Se a rede oscilar, tenta de novo (o id do pedido
// é o mesmo, então repetir nunca duplica: o servidor responde "já registrado").
const ESPERAS_REENVIO = [0, 2000, 6000, 15000];

const PRAZO_ENVIO_MS = 15_000;

async function enviarServidor(
  p: PedidoLive,
  jornada: { visitante: string; sessao: string } | null = null
): Promise<boolean> {
  let confirmado = false;
  const corpo = JSON.stringify({
    ...(jornada ?? {}),
    id: p.id,
    numero: p.numero,
    cliente: p.cliente,
    telefone: p.telefone ?? null,
    canal: p.canal,
    modo: p.modo,
    entrega: p.entrega,
    pagamento: p.pagamento,
    itens: p.itens,
    total: p.total,
    status: p.status,
    agendado: p.agendado ?? false,
    pago: p.pago ?? false,
    pago_status: p.pagoStatus ?? "pendente",
    valor_pago: p.valorPago ?? 0,
    observacao: p.observacao ?? null,
    historico: p.historico ?? [],
  });
  for (const espera of ESPERAS_REENVIO) {
    if (espera) await new Promise((r) => setTimeout(r, espera));
    // Cada tentativa tem prazo: um servidor que não responde não pode deixar o
    // envio pendurado (reenviar é seguro — pedido repetido volta como "já
    // registrado").
    const corte = new AbortController();
    const relogio = setTimeout(() => corte.abort(), PRAZO_ENVIO_MS);
    try {
      const res = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: corpo,
        // conclui mesmo se a página mudar (ex.: abre o WhatsApp); o navegador só
        // aceita isso para envios pequenos
        keepalive: corpo.length < 50_000,
        signal: corte.signal,
      });
      // 409 = já registrado (reenvio). 4xx = recusado: repetir não adianta.
      if (res.ok || res.status === 409) {
        confirmado = true;
        break;
      }
      if (res.status >= 400 && res.status < 500 && res.status !== 429) break;
    } catch {
      // sem rede ou sem resposta no prazo: tenta de novo
    } finally {
      clearTimeout(relogio);
    }
  }
  refetch();
  return confirmado;
}

// O servidor confirmou que gravou o pedido? (a tela usa quando não há
// WhatsApp para levar o pedido — aí a gravação é a única via.)
const confirmacoes = new Map<string, Promise<boolean>>();
export function confirmacaoDoPedido(id: string): Promise<boolean> {
  return confirmacoes.get(id) ?? Promise.resolve(false);
}

// Remove do aparelho um pedido que não chegou à loja por via nenhuma.
export function descartarPedidoLocal(id: string) {
  if (typeof window === "undefined") return;
  try {
    salvarLocal(ler().filter((p) => p.id !== id));
    cacheLista = cacheLista.filter((p) => p.id !== id);
    const meus = JSON.parse(localStorage.getItem(KEY_MEUS) || "[]") as MeuPedido[];
    localStorage.setItem(KEY_MEUS, JSON.stringify(meus.filter((p) => p.id !== id)));
    if (localStorage.getItem(KEY_ULTIMO) === id) localStorage.removeItem(KEY_ULTIMO);
    localStorage.removeItem(chaveZap(id));
    localStorage.removeItem(`armazem-zap-enviado-${id}`);
  } catch {}
  notificar();
}

// Link do WhatsApp com o pedido, guardado no aparelho de quem pediu: se a
// conversa não abrir (navegador bloqueou) ou a mensagem não for enviada, o
// cliente manda de novo pela tela de acompanhamento.
const chaveZap = (id: string) => `armazem-zap-${id}`;
export function guardarLinkWhatsApp(id: string, link: string) {
  try {
    localStorage.setItem(chaveZap(id), link);
  } catch {}
}
export function lerLinkWhatsApp(id: string): string | null {
  try {
    return localStorage.getItem(chaveZap(id));
  } catch {
    return null;
  }
}

// Pedido recém-feito: a tela de acompanhamento abre o WhatsApp sozinha, depois
// de uma contagem, UMA vez — só na aba em que o pedido acabou de ser feito
// (quem abre o link do pedido depois não é levado para o WhatsApp).
const K_ZAP_AUTO = "armazem-zap-auto";
const chaveZapEnviado = (id: string) => `armazem-zap-enviado-${id}`;
export function marcarEnvioWhatsApp(id: string) {
  try {
    sessionStorage.setItem(K_ZAP_AUTO, id);
  } catch {}
}
export function envioWhatsAppPendente(id: string): boolean {
  try {
    return sessionStorage.getItem(K_ZAP_AUTO) === id;
  } catch {
    return false;
  }
}
/** A conversa foi aberta (pela contagem ou pelo toque): não abre sozinha de novo. */
export function registrarEnvioWhatsApp(id: string) {
  try {
    sessionStorage.removeItem(K_ZAP_AUTO);
    localStorage.setItem(chaveZapEnviado(id), "1");
  } catch {}
}
export function cancelarEnvioWhatsApp() {
  try {
    sessionStorage.removeItem(K_ZAP_AUTO);
  } catch {}
}
export function whatsAppJaAberto(id: string): boolean {
  try {
    return localStorage.getItem(chaveZapEnviado(id)) === "1";
  } catch {
    return false;
  }
}

// --- Estado compartilhado + polling (quase tempo real) ---
// modoServidor: null = ainda não sabemos; true = banco ligado; false = só local.
let modoServidor: boolean | null = null;
let cacheLista: PedidoLive[] = [];
let pollTimer: ReturnType<typeof setInterval> | null = null;
let assinantes = 0;
// Canal do Realtime do painel: pedido novo ou mudado chega na hora (o sinal só
// diz "mudou"; a lista vem de /api/pedidos, com login). A busca a cada 5 s fica
// de reserva.
let canalAoVivo: string | null = null;
let pararAoVivo: (() => void) | null = null;
function ouvirPainel(topico?: string) {
  if (!topico || topico === canalAoVivo || !pollTimer) return;
  pararAoVivo?.();
  canalAoVivo = topico;
  pararAoVivo = escutar(topico, () => {
    refetch();
  });
}
// Conexão do painel com o banco: "ok", "fora" (não responde) ou null (ainda não sabemos).
let conexao: "ok" | "fora" | null = null;

function notificar() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT));
}

async function refetch() {
  const r = await buscarServidor();
  if ("lista" in r) {
    modoServidor = true;
    conexao = "ok";
    cacheLista = r.lista;
    ouvirPainel(r.aoVivo);
    // No painel, o cache do aparelho passa a espelhar o banco: pedidos velhos
    // ou de teste guardados neste navegador não voltam a aparecer.
    if (telaInterna()) salvarLocal(r.lista);
  } else if ("semBanco" in r) {
    modoServidor = false; // site sem banco configurado: modo local
    conexao = null;
    cacheLista = ler();
  } else {
    // Banco fora do ar: mantém o que veio do banco da última vez (nunca o
    // cache do aparelho, que pode ter pedidos velhos) e avisa na tela.
    conexao = "fora";
  }
  notificar();
}

const aoVoltar = () => {
  if (document.visibilityState === "visible") refetch();
};

function iniciarPoll() {
  assinantes += 1;
  if (pollTimer) return;
  // Loja do cliente: mostra o cache do aparelho enquanto carrega. No painel,
  // só o que vem do banco.
  if (modoServidor === null && !telaInterna()) cacheLista = ler();
  refetch();
  // Quase tempo real: a cada 5 s e na hora em que a aba volta a ficar visível.
  pollTimer = setInterval(refetch, 5000);
  document.addEventListener("visibilitychange", aoVoltar);
  window.addEventListener("focus", aoVoltar);
}

function pararPoll() {
  assinantes = Math.max(0, assinantes - 1);
  if (assinantes === 0 && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
    pararAoVivo?.();
    pararAoVivo = null;
    canalAoVivo = null;
    document.removeEventListener("visibilitychange", aoVoltar);
    window.removeEventListener("focus", aoVoltar);
  }
}

/** O painel está conseguindo falar com o banco? ("fora" = não responde) */
export function useConexaoPainel(): "ok" | "fora" | null {
  const [c, setC] = useState(conexao);
  useEffect(() => {
    const h = () => setC(conexao);
    window.addEventListener(EVT, h);
    iniciarPoll();
    return () => {
      window.removeEventListener(EVT, h);
      pararPoll();
    };
  }, []);
  return c;
}

// Fonte de verdade para as telas: banco quando disponível, senão localStorage.
function snapshot(): PedidoLive[] {
  return modoServidor === false ? ler() : cacheLista;
}

// --- Escrita ---
function gerarNumero(qtd: number) {
  return String(8400 + qtd + Math.floor(Math.random() * 90));
}

type NovoPedido = Omit<PedidoLive, "id" | "numero" | "criadoEm" | "status">;

function inserir(
  p: NovoPedido,
  opts: { status?: StatusLive; marcarUltimo?: boolean; jornada?: boolean } = {}
) {
  const lista = ler();
  const agora = Date.now();
  const pedido: PedidoLive = {
    ...p,
    id: crypto.randomUUID(),
    numero: gerarNumero(lista.length),
    criadoEm: agora,
    status: opts.status ?? "Novo",
    pagoStatus: p.pagoStatus ?? "pendente",
    valorPago: p.valorPago ?? 0,
    historico: [{ em: agora, texto: "Pedido criado" }],
  };
  // Cache local imediato (o aparelho que fez o pedido vê na hora).
  salvarLocal([pedido, ...lista]);
  cacheLista = [pedido, ...cacheLista.filter((x) => x.id !== pedido.id)];
  if (opts.marcarUltimo) localStorage.setItem(KEY_ULTIMO, pedido.id);
  notificar();
  // Sobe para o Supabase em segundo plano — cruza aparelhos.
  // Pedido feito pelo cliente na loja leva os códigos anônimos da visita.
  confirmacoes.set(pedido.id, enviarServidor(pedido, opts.jornada ? idsJornada() : null));
  return pedido;
}

// Pedido do DELIVERY: entra como "Novo" e vira o "último pedido" acompanhado.
export function adicionarPedido(p: NovoPedido) {
  const pedido = inserir(p, { status: "Novo", marcarUltimo: true, jornada: true });
  registrarMeuPedido(pedido); // guarda no histórico do aparelho do cliente
  return pedido;
}

// Venda do PDV: já concluída — entra como "Entregue"; não é o pedido acompanhado.
export function registrarVendaPDV(
  p: Omit<NovoPedido, "canal" | "modo" | "entrega">
) {
  return inserir(
    { ...p, canal: "PDV", modo: "retirada", entrega: "Venda no balcão (PDV)" },
    { status: "Entregue", marcarUltimo: false }
  );
}

// Entrega criada PELO BALCÃO/PDV para um cliente que não conseguiu pedir sozinho.
// Entra como "Novo" (vai para o Recebimento e segue o fluxo de entrega). O
// endereço vem de quem está operando o PDV.
export function registrarEntregaPDV(p: Omit<NovoPedido, "canal" | "modo">) {
  return inserir(
    { ...p, canal: "Delivery", modo: "entrega" },
    { status: "Novo", marcarUltimo: false }
  );
}

// Pedido de ATACADO: entra como "Novo" (vira comanda na gestão/recebimento) e
// segue também para o WhatsApp. Não é o pedido acompanhado pelo cliente.
export function registrarPedidoAtacado(
  p: Omit<NovoPedido, "canal" | "modo" | "entrega">
) {
  return inserir(
    { ...p, canal: "Atacado", modo: "retirada", entrega: "Atacado — combinar" },
    { status: "Novo", marcarUltimo: false }
  );
}

function atualizarStatusLocal(id: string, status: StatusLive) {
  salvarLocal(ler().map((p) => (p.id === id ? { ...p, status } : p)));
  cacheLista = cacheLista.map((p) => (p.id === id ? { ...p, status } : p));
  notificar();
}

export function atualizarStatus(id: string, status: StatusLive) {
  atualizarStatusLocal(id, status); // otimista
  fetch(`/api/pedidos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  })
    .then(() => refetch())
    .catch(() => {});
}

export function avancarStatus(id: string) {
  const fonte = cacheLista.length ? cacheLista : ler();
  const p = fonte.find((x) => x.id === id);
  if (!p) return;
  const i = FLUXO.indexOf(p.status);
  // Fora do fluxo (cancelado) não avança: reabrir é uma ação própria.
  if (i >= 0 && i < FLUXO.length - 1)
    salvarPedido(id, { status: FLUXO[i + 1] }, `Status: ${FLUXO[i + 1]}`);
}

// Define um status específico (gestão pode pular etapas).
export function definirStatus(id: string, status: StatusLive, evento?: string): Promise<boolean> {
  return salvarPedido(id, { status }, evento ?? `Status: ${status}`);
}

// Edição genérica do pedido (itens, total, pagamento, status, obs...) com
// registro no histórico. Otimista + servidor.
type PatchPedido = Partial<
  Pick<
    PedidoLive,
    | "itens"
    | "total"
    | "pagamento"
    | "pagoStatus"
    | "valorPago"
    | "observacao"
    | "status"
    | "pago"
  >
>;

// Devolve se o servidor gravou (em modo só-local, sem banco, vale o aparelho).
// Quem chama pode avisar o operador quando NÃO gravou — sem isso a tela dizia
// "atualizado" e, segundos depois, o valor antigo voltava sem explicação.
export function salvarPedido(id: string, patch: PatchPedido, evento?: string): Promise<boolean> {
  const aplicar = (p: PedidoLive): PedidoLive => ({
    ...p,
    ...patch,
    historico: evento
      ? [...(p.historico ?? []), { em: Date.now(), texto: evento }]
      : p.historico,
  });
  salvarLocal(ler().map((p) => (p.id === id ? aplicar(p) : p)));
  cacheLista = cacheLista.map((p) => (p.id === id ? aplicar(p) : p));
  notificar();

  const atual = cacheLista.find((p) => p.id === id);
  const body: Record<string, unknown> = {};
  if (patch.itens !== undefined) body.itens = patch.itens;
  if (patch.total !== undefined) body.total = patch.total;
  if (patch.pagamento !== undefined) body.pagamento = patch.pagamento;
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.pago !== undefined) body.pago = patch.pago;
  if (patch.pagoStatus !== undefined) body.pago_status = patch.pagoStatus;
  if (patch.valorPago !== undefined) body.valor_pago = patch.valorPago;
  if (patch.observacao !== undefined) body.observacao = patch.observacao;
  if (evento && atual) body.historico = atual.historico;

  return fetch(`/api/pedidos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then(async (r) => {
      await refetch();
      return r.ok || modoServidor === false;
    })
    .catch(() => modoServidor === false);
}

// Marca pago/pendente (compat + novo status de pagamento).
export function marcarPago(id: string, pago: boolean): Promise<boolean> {
  const p = cacheLista.find((x) => x.id === id);
  return salvarPedido(
    id,
    {
      pago,
      pagoStatus: pago ? "pago" : "pendente",
      valorPago: pago ? p?.total ?? 0 : 0,
    },
    pago ? "Pagamento marcado como pago" : "Pagamento marcado como pendente"
  );
}

// Exclui/cancela um pedido (otimista + servidor).
export function excluirPedido(id: string) {
  salvarLocal(ler().filter((p) => p.id !== id));
  cacheLista = cacheLista.filter((p) => p.id !== id);
  notificar();
  fetch(`/api/pedidos/${id}`, { method: "DELETE" })
    .then(() => refetch())
    .catch(() => {});
}

// --- Hooks ---
function useLista(): PedidoLive[] {
  const [lista, setLista] = useState<PedidoLive[]>(() => snapshot());
  useEffect(() => {
    iniciarPoll();
    const h = () => setLista(snapshot());
    window.addEventListener(EVT, h);
    window.addEventListener("storage", h);
    setLista(snapshot());
    return () => {
      window.removeEventListener(EVT, h);
      window.removeEventListener("storage", h);
      pararPoll();
    };
  }, []);
  return lista;
}

export function usePedidosLive(): PedidoLive[] {
  return useLista();
}

export function useUltimoPedido(): PedidoLive | undefined {
  const lista = useLista();
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window !== "undefined") setId(localStorage.getItem(KEY_ULTIMO));
  }, []);
  if (!id) return undefined;
  return lista.find((p) => p.id === id) ?? ler().find((p) => p.id === id);
}

// Pedido por ID — para o link de acompanhamento compartilhável (/pedido/[id]).
// Busca no cache local e no servidor (funciona em qualquer aparelho). Quando o
// painel muda o status, chega um sinal pelo Realtime e a tela busca na hora;
// sem o sinal, confere sozinha a cada 8 s (30 s com o sinal ligado) e sempre
// que a pessoa volta para a aba.
export function usePedidoPorId(id: string): {
  pedido?: PedidoLive;
  carregando: boolean;
} {
  const [pedido, setPedido] = useState<PedidoLive | undefined>(() =>
    cacheLista.find((p) => p.id === id)
  );
  const [carregando, setCarregando] = useState(!pedido);

  useEffect(() => {
    let vivo = true;
    let aoVivo = false;
    let ultima = 0;
    const local = () => cacheLista.find((p) => p.id === id);
    async function buscar() {
      ultima = Date.now();
      const l = local();
      if (l && vivo) setPedido(l);
      try {
        const res = await fetch(`/api/pedidos/${id}`, { cache: "no-store" });
        const j = await res.json();
        if (!vivo) return;
        if (j.pedido) {
          const doServidor = rowParaLive(j.pedido);
          // Fora do painel o servidor manda só o andamento (sem dados
          // pessoais). Se este aparelho fez o pedido, completa com a cópia dele.
          const meu = j.publico ? local() ?? ler().find((p) => p.id === id) : undefined;
          setPedido(
            meu
              ? { ...meu, status: doServidor.status, numero: doServidor.numero || meu.numero }
              : doServidor
          );
        }
      } catch {
        // mantém o que tiver do cache local
      }
      if (vivo) setCarregando(false);
    }
    buscar();
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultima >= (aoVivo ? 30000 : 8000)) buscar();
    }, 2000);
    const pararSinal = /^[0-9a-f-]{36}$/i.test(id)
      ? escutar(`pedido:${id}`, () => buscar(), (ok) => {
          aoVivo = ok;
        })
      : () => {};
    const aoVoltar = () => {
      if (document.visibilityState === "visible") buscar();
    };
    const h = () => {
      const l = local();
      if (l) setPedido(l);
    };
    window.addEventListener(EVT, h);
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    return () => {
      vivo = false;
      clearInterval(t);
      pararSinal();
      window.removeEventListener(EVT, h);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
    };
  }, [id]);

  return { pedido, carregando };
}

// --- Clientes derivados dos pedidos ---
export type ClienteAgg = {
  chave: string; // telefone (ou nome quando sem telefone)
  nome: string;
  telefone?: string;
  qtdPedidos: number; // compras (sem contar os cancelados)
  qtdCancelados: number;
  totalGasto: number; // só das compras
  ultimoPedidoEm: number; // última compra; sem compra, o último pedido
  inativoDias: number;
  canais: Array<"Delivery" | "PDV" | "Atacado">;
};

// Chave de identidade do cliente: telefone (só dígitos) ou, sem telefone, o nome.
export const chaveCliente = (p: { telefone?: string; cliente: string }) =>
  (p.telefone && p.telefone.replace(/\D/g, "")) || p.cliente;

// Venda de balcão sem nome nem telefone não é um cliente para a lista.
const anonimo = (p: { telefone?: string; cliente: string }) =>
  !(p.telefone ?? "").replace(/\D/g, "") && /^\s*(consumidor|cliente|balc[aã]o)?\s*$/i.test(p.cliente ?? "");

function agregarClientes(lista: PedidoLive[]): ClienteAgg[] {
  const mapa = new Map<string, ClienteAgg & { ultimaCompraEm: number }>();
  for (const p of lista) {
    if (anonimo(p)) continue;
    const chave = chaveCliente(p);
    if (!chave) continue;
    // Pedido cancelado não conta como compra (nem no total), mas o cliente
    // aparece: ele pediu, é um contato da loja.
    const compra = p.status !== "Cancelado";
    const atual = mapa.get(chave);
    if (atual) {
      if (compra) {
        atual.qtdPedidos += 1;
        atual.totalGasto += p.total;
        if (p.criadoEm > atual.ultimaCompraEm) atual.ultimaCompraEm = p.criadoEm;
      } else atual.qtdCancelados += 1;
      if (p.criadoEm > atual.ultimoPedidoEm) atual.ultimoPedidoEm = p.criadoEm;
      if (!atual.canais.includes(p.canal)) atual.canais.push(p.canal);
      if (!atual.telefone && p.telefone) atual.telefone = p.telefone;
    } else {
      mapa.set(chave, {
        chave,
        nome: p.cliente,
        telefone: p.telefone,
        qtdPedidos: compra ? 1 : 0,
        qtdCancelados: compra ? 0 : 1,
        totalGasto: compra ? p.total : 0,
        ultimoPedidoEm: p.criadoEm,
        ultimaCompraEm: compra ? p.criadoEm : 0,
        inativoDias: 0,
        canais: [p.canal],
      });
    }
  }
  const agora = Date.now();
  return Array.from(mapa.values())
    .map(({ ultimaCompraEm, ...c }) => {
      const base = ultimaCompraEm || c.ultimoPedidoEm;
      return {
        ...c,
        ultimoPedidoEm: base,
        inativoDias: Math.floor((agora - base) / (1000 * 60 * 60 * 24)),
      };
    })
    .sort((a, b) => b.ultimoPedidoEm - a.ultimoPedidoEm);
}

export function useClientes(): ClienteAgg[] {
  const lista = useLista();
  return agregarClientes(lista);
}
