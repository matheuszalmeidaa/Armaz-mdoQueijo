"use client";

// Regras da loja editáveis pelo lojista, guardadas no Supabase (/api/config).
// A loja do cliente recebe só a parte pública; o painel recebe e salva a
// config completa. regras.ts guarda apenas os PADRÕES (não importa este
// arquivo — evita ciclo).

import { useEffect, useState } from "react";
import { REGRAS, type BairroEntrega } from "./regras";

// Cupom configurável pelo lojista. `minimo` = "válido a partir de R$ X".
export type CupomCfg = {
  codigo: string;
  tipo: "percent" | "reais";
  valor: number;
  minimo: number; // 0 = sem mínimo
  descricao: string;
  ativo: boolean;
};

// Promoções automáticas: cupons que o sistema aplica sozinho no checkout
// conforme o histórico do cliente (1ª compra, aniversário, cliente inativo).
export type PromoRegra = {
  ativo: boolean;
  tipo: "percent" | "reais";
  valor: number;
  minimo: number; // 0 = sem mínimo
};
export type PromoAuto = {
  primeiraCompra: PromoRegra;
  aniversario: PromoRegra;
  inativo: PromoRegra & { dias: number }; // inativo há N dias
};
export const PROMO_PADRAO: PromoAuto = {
  primeiraCompra: { ativo: false, tipo: "percent", valor: 10, minimo: 0 },
  aniversario: { ativo: false, tipo: "percent", valor: 15, minimo: 0 },
  inativo: { ativo: false, tipo: "reais", valor: 20, minimo: 0, dias: 60 },
};

export type DiaHorario = { aberto: boolean; abre: string; fecha: string };
export type Excecao = {
  data: string; // "YYYY-MM-DD"
  aberto: boolean;
  abre: string;
  fecha: string;
  motivo: string;
  // Dia fechado em que o site NÃO recebe pedido nem para depois (a venda é só
  // na loja física). Sem isto, loja fechada + "pedido com a loja fechada"
  // ligado deixa o cliente pedir e combinar depois.
  semPedidos?: boolean;
};
export type Redes = { instagram: string; facebook: string; whatsapp: string };

// Como a loja decide se está aberta:
//  - "auto"    → segue o horário da semana e os dias personalizados;
//  - "aberta"  → o lojista abriu na mão (horário estendido); vale até o fim do dia;
//  - "fechada" → o lojista fechou na mão; fica assim até ele reabrir.
export type ModoLoja = "auto" | "aberta" | "fechada";

export type ConfigLoja = {
  frete: number; // taxa padrão de entrega (R$)
  descontoPix: number; // fração 0..1
  tempoEntregaMin: number; // minutos
  tempoEntregaMax: number; // minutos
  toleranciaCorte: number; // %
  whatsapp: string;
  somPedido: boolean;
  cashbackAtivo: boolean;
  cashbackPercent: number; // fração 0..1
  cupons: CupomCfg[];
  // Só na parte pública: a loja tem algum cupom ativo? (os códigos não vão para
  // o cliente; isto decide se o campo "Cupom de desconto" aparece no pedido)
  temCupom?: boolean;
  promoAuto: PromoAuto; // cupons automáticos por perfil do cliente
  aceitaPedidos: boolean; // false = fechada na mão (formato antigo, ainda lido)
  modoLoja?: ModoLoja; // abre/fecha manual (ausente = "auto")
  abertaAte?: number; // quando termina o "aberta" manual (fim daquele dia)
  horarios: DiaHorario[]; // 0=domingo .. 6=sábado
  excecoes: Excecao[]; // dias personalizados (sobrepõem a semana)
  redes: Redes;
  heroImg: string; // banner da vitrine (URL ou caminho em /produtos); "" = gradiente
  heroTag: string; // etiqueta do banner
  heroTitulo: string; // título do banner
  pixChave: string; // chave Pix mostrada ao cliente
  pedidoMinimo: number; // valor mínimo do pedido (entrega); 0 = sem mínimo
  metaDiaria?: number; // meta de vendas do dia no painel (R$); 0/ausente = sem meta
  // Ticket médio de antes da loja nova (informado pelo lojista, ex.: o do
  // ola.click). A tela Análises compara com ele. 0/ausente = sem comparação.
  ticketAntes?: number;
  bairros?: BairroEntrega[]; // bairros com taxa de entrega própria
  entregaAtiva: boolean; // oferece entrega no delivery
  retiradaAtiva: boolean; // oferece retirada na loja
  agendamentoAtivo: boolean; // aceita pedido com a loja fechada (com aviso ao cliente)
  // Regras de quantidade mínima do ATACADO (seção 4/5):
  atacadoRegraMin: "nenhum" | "produto" | "pedido" | "ambos";
  atacadoPedidoMinimo: number; // qtd mínima somada do pedido de atacado
  categorias: string[]; // categorias do catálogo (editáveis pelo lojista)
  categoriasOcultas: string[]; // categorias escondidas do cliente
  // Catálogo de Natal na loja (seção, selos e cards enfeitados). Desligado fora
  // da época: os produtos marcados ficam guardados para o ano seguinte.
  natalAtivo?: boolean;
  temaEpoca?: "ano-novo" | "natal"; // tema da lista de destaque (padrão: Ano Novo)
  metaPixelId?: string; // ID do Pixel da Meta (Facebook/Instagram Ads); "" = desligado
  pixelPedirConsentimento?: boolean; // pede permissão antes de medir (LGPD); padrão: sim
};

export const CONFIG_PADRAO: ConfigLoja = {
  frete: REGRAS.frete,
  descontoPix: REGRAS.descontoPix,
  tempoEntregaMin: REGRAS.tempoEntregaMin,
  tempoEntregaMax: REGRAS.tempoEntregaMax,
  toleranciaCorte: 10,
  // WhatsApp da loja (o mesmo das páginas /bio e /reino). É por ele que o
  // pedido chega; o lojista pode trocar em Configurações.
  whatsapp: "7398141510",
  somPedido: true,
  cashbackAtivo: REGRAS.cashback.ativo,
  cashbackPercent: REGRAS.cashback.percent,
  cupons: [], // sem cupons de exemplo — o lojista cria os seus em Configurações
  promoAuto: PROMO_PADRAO,
  aceitaPedidos: true,
  // 0=domingo .. 6=sábado. Padrão = horário da loja: seg a sex 9h–18h30,
  // sábado 9h–12h, domingo fechado. O lojista ajusta em Configurações.
  horarios: Array.from({ length: 7 }, (_, dia) =>
    dia === 0
      ? { aberto: false, abre: "09:00", fecha: "12:00" }
      : dia === 6
        ? { aberto: true, abre: "09:00", fecha: "12:00" }
        : { aberto: true, abre: "09:00", fecha: "18:30" }
  ),
  excecoes: [],
  redes: { instagram: "", facebook: "", whatsapp: "" },
  heroImg: "",
  heroTag: "",
  heroTitulo: "",
  pixChave: "",
  pedidoMinimo: 0,
  metaDiaria: 0,
  ticketAntes: 0,
  bairros: [], // o lojista cadastra em Configurações → Entrega por bairro
  entregaAtiva: true,
  retiradaAtiva: true,
  // Loja fechada: o cliente vê, pede e é avisado de que combinamos a entrega
  // quando abrirmos. O lojista pode desligar isso em Configurações.
  agendamentoAtivo: true,
  atacadoRegraMin: "nenhum",
  atacadoPedidoMinimo: 0,
  categorias: ["Queijos", "Doces", "Mel", "Charcutaria"],
  categoriasOcultas: [],
  natalAtivo: false,
  temaEpoca: "ano-novo",
  metaPixelId: "",
  pixelPedirConsentimento: true,
};

// Fotos disponíveis para o banner sem upload (as que já vêm no projeto).
export const FOTOS_VITRINE = [
  // Fotos reais da loja primeiro.
  "/produtos/reino.webp",
  "/produtos/tetra.webp",
  "/produtos/kit-provolone.webp",
  "/produtos/salame.webp",
  "/produtos/canastra.png",
  "/produtos/figueira.png",
  "/produtos/meiacura.png",
  "/produtos/tabua.png",
  "/produtos/defumados.png",
  "/produtos/geleia.png",
  "/produtos/mel.png",
];

export const DIAS_SEMANA = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

const hmParaMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

// Modo em vigor (considera o formato antigo e o prazo do "aberta" manual).
export function modoDaLoja(cfg: ConfigLoja, agora: Date = new Date()): ModoLoja {
  if (cfg.modoLoja === "fechada" || cfg.aceitaPedidos === false) return "fechada";
  if (cfg.modoLoja === "aberta") {
    return !cfg.abertaAte || agora.getTime() < cfg.abertaAte ? "aberta" : "auto";
  }
  return "auto";
}

// Fim do dia de hoje (23:59:59) — até quando vale o "abrir agora".
export function fimDoDia(agora: Date = new Date()): number {
  const d = new Date(agora);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

const isoDe = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Horário de um dia: o dia personalizado (se houver) ou o da semana.
function horarioDoDia(cfg: ConfigLoja, dia: Date): DiaHorario | undefined {
  return cfg.excecoes.find((e) => e.data === isoDe(dia)) ?? cfg.horarios[dia.getDay()];
}

// Está aberta agora? Considera o abre/fecha manual, os dias personalizados e o
// horário semanal. Quando fechada, traz um motivo amigável.
export function lojaAbertaAgora(
  cfg: ConfigLoja,
  agora: Date = new Date()
): { aberta: boolean; motivo?: string; manual?: boolean; semPedidos?: boolean } {
  const modo = modoDaLoja(cfg, agora);
  if (modo === "fechada")
    return { aberta: false, motivo: "Estamos fechados no momento.", manual: true };
  if (modo === "aberta") return { aberta: true, manual: true };

  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  const exc = cfg.excecoes.find((e) => e.data === isoDe(agora));
  const dia = exc ?? cfg.horarios[agora.getDay()];
  if (!dia || !dia.aberto)
    return {
      aberta: false,
      motivo: (exc && exc.motivo) || "Estamos fechados hoje.",
      ...(exc && exc.semPedidos ? { semPedidos: true } : {}),
    };

  const dentro = agoraMin >= hmParaMin(dia.abre) && agoraMin <= hmParaMin(dia.fecha);
  return dentro
    ? { aberta: true }
    : { aberta: false, motivo: `Atendemos hoje das ${dia.abre} às ${dia.fecha}.` };
}

// Quando a loja abre de novo, pelo horário cadastrado: "hoje às 09:00",
// "amanhã às 09:00", "segunda às 09:00". null se não houver dia aberto nos
// próximos 7 dias (ou se foi fechada na mão — aí não há previsão).
export function proximaAbertura(cfg: ConfigLoja, agora: Date = new Date()): string | null {
  if (modoDaLoja(cfg, agora) === "fechada") return null;
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  for (let i = 0; i < 8; i++) {
    const dia = new Date(agora);
    dia.setDate(agora.getDate() + i);
    const h = horarioDoDia(cfg, dia);
    if (!h?.aberto) continue;
    if (i === 0 && agoraMin >= hmParaMin(h.abre)) continue; // hoje já passou da abertura
    const quando =
      i === 0 ? "hoje" : i === 1 ? "amanhã" : DIAS_SEMANA[dia.getDay()].toLowerCase();
    return `${quando} às ${h.abre}`;
  }
  return null;
}

// Com a loja fechada, o cliente ainda pode deixar o pedido registrado? Só com
// "pedido com a loja fechada" ligado e fora de um dia marcado como sem pedidos.
export function pedeComLojaFechada(cfg: ConfigLoja, agora: Date = new Date()): boolean {
  const st = lojaAbertaAgora(cfg, agora);
  return !st.aberta && cfg.agendamentoAtivo && !st.semPedidos;
}

// O que o cliente lê quando a loja está fechada mas aceita pedidos: ele pode
// pedir, e a loja entra em contato ao abrir para combinar a entrega/retirada.
export function avisoLojaFechada(
  cfg: ConfigLoja,
  modo: "entrega" | "retirada" = "entrega",
  agora: Date = new Date()
): string {
  const abre = proximaAbertura(cfg, agora);
  return (
    `A loja está fechada agora${abre ? ` (abre ${abre})` : ""}. ` +
    "Você pode fazer o pedido normalmente: ele fica registrado e entramos em " +
    `contato assim que abrirmos para combinar a ${modo === "retirada" ? "retirada" : "entrega"}.`
  );
}

// Duas cópias no aparelho, que NUNCA se misturam:
//  - KEY: a parte pública (o que a loja do cliente recebe, sem cupons).
//  - KEY_PAINEL: a config completa (só nas telas internas, com login).
const KEY = "armazem-config";
const KEY_PAINEL = "armazem-config-painel";
const EVT = "config-change";

// Telas internas (painel e PDV) trabalham com a config COMPLETA.
function telaInterna(): boolean {
  if (typeof window === "undefined") return false;
  return /^\/(admin|pdv)(\/|$)/.test(window.location.pathname);
}

function lerChave(chave: string): ConfigLoja | null {
  try {
    const raw = localStorage.getItem(chave);
    return raw ? { ...CONFIG_PADRAO, ...JSON.parse(raw) } : null;
  } catch {
    return null;
  }
}

export function lerConfig(): ConfigLoja {
  if (typeof window === "undefined") return CONFIG_PADRAO;
  if (telaInterna()) {
    if (completoCarregado && servidorCfg) return servidorCfg;
    return lerChave(KEY_PAINEL) ?? lerChave(KEY) ?? CONFIG_PADRAO;
  }
  return lerChave(KEY) ?? CONFIG_PADRAO;
}

// --- Ponte com o servidor (Supabase via /api/config) ---
// modoServidor: null = ainda não sabemos; true = banco ligado; false = o
// servidor avisou que não há banco (modo local, tudo neste aparelho).
let modoServidor: boolean | null = null;
let servidorCfg: ConfigLoja | null = null;
// A config completa (com cupons) já chegou do servidor nesta tela?
let completoCarregado = false;
// A primeira consulta da configuração já terminou (com resposta ou com falha)?
let cfgRespondeu = false;
let cfgTimer: ReturnType<typeof setInterval> | null = null;
let assinantes = 0;

function notificar() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT));
}

// Fonte de verdade para as telas: banco quando há linha; senão o aparelho/padrão.
function snapshotCfg(): ConfigLoja {
  if (modoServidor && servidorCfg) return servidorCfg;
  return lerConfig();
}

async function refetchCfg() {
  const interna = telaInterna();
  try {
    const res = await fetch(interna ? "/api/config?completo=1" : "/api/config", {
      cache: "no-store",
    });
    const j = await res.json();
    if (j.semBanco) {
      modoServidor = false;
      completoCarregado = false;
    } else if (j.error || !res.ok) {
      // Falha do servidor/banco ou sessão vencida: mantém o que a tela já tinha
      // e NÃO libera salvar por cima (não sabemos o que está no banco).
      completoCarregado = false;
    } else {
      modoServidor = true;
      completoCarregado = interna && j.completo === true;
      if (j.dados) {
        servidorCfg = { ...CONFIG_PADRAO, ...j.dados };
        if (typeof window !== "undefined")
          localStorage.setItem(
            completoCarregado ? KEY_PAINEL : KEY,
            JSON.stringify(servidorCfg)
          );
      } else if (completoCarregado) {
        // Banco ligado e ainda sem config salva: parte do padrão.
        servidorCfg = lerChave(KEY_PAINEL) ?? CONFIG_PADRAO;
      }
    }
  } catch {
    completoCarregado = false;
  }
  cfgRespondeu = true;
  notificar();
}

// Carrega a config atual de forma assíncrona (usado pela tela de configurações
// para editar sempre o que está no banco, não um cache velho do aparelho).
export async function carregarConfig(): Promise<ConfigLoja> {
  await refetchCfg();
  return snapshotCfg();
}

// Salva a config inteira. Só o painel salva, e só depois de ter recebido a
// config COMPLETA do servidor — assim uma tela desatualizada (ou a parte
// pública, que vem sem cupons) nunca sobrescreve o que está no banco.
// Retorna false quando não pôde salvar.
export function salvarConfig(c: ConfigLoja): boolean {
  if (typeof window === "undefined") return false;
  const local = modoServidor === false; // sem banco: vale só neste aparelho
  if (!local && !(telaInterna() && completoCarregado)) {
    console.warn("Config não salva: a versão completa ainda não foi carregada do servidor.");
    return false;
  }
  localStorage.setItem(KEY_PAINEL, JSON.stringify(c)); // cache imediato
  if (local) localStorage.setItem(KEY, JSON.stringify(c)); // modo local: a loja lê daqui
  servidorCfg = c; // otimista
  notificar();
  if (local) return true;
  // Sobe para o Supabase — faz o config bater em qualquer aparelho.
  fetch("/api/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dados: c }),
  })
    .then(() => refetchCfg())
    .catch(() => {});
  return true;
}

// Altera só alguns campos, sempre por cima da versão mais nova do servidor.
// Use este no lugar de montar a config inteira a partir de um valor em tela.
// Só devolve true quando o banco CONFIRMOU que salvou (ex.: abrir/fechar a loja).
export async function atualizarConfig(
  mudar: Partial<ConfigLoja> | ((atual: ConfigLoja) => Partial<ConfigLoja>)
): Promise<boolean> {
  if (modoServidor !== false && !completoCarregado) await refetchCfg();
  const base = snapshotCfg();
  const parte = typeof mudar === "function" ? mudar(base) : mudar;
  const nova = { ...base, ...parte };
  if (modoServidor === false) return salvarConfig(nova); // sem banco: só neste aparelho
  if (!(telaInterna() && completoCarregado)) return false; // banco não respondeu
  servidorCfg = nova; // otimista
  notificar();
  try {
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dados: nova }),
    });
    if (!res.ok) {
      await refetchCfg(); // volta ao que está no banco
      return false;
    }
  } catch {
    await refetchCfg();
    return false;
  }
  try {
    localStorage.setItem(KEY_PAINEL, JSON.stringify(nova));
  } catch {
    /* sem armazenamento */
  }
  refetchCfg();
  return true;
}

// A página chega do servidor desenhada com a configuração padrão. O primeiro
// desenho no aparelho precisa ser igual; a configuração guardada no aparelho
// (e depois a do servidor) entra logo após montar. Sem isso, quem já tinha
// visitado a loja tinha a página inteira redesenhada do zero a cada visita.
// Depois da primeira montagem, as trocas de tela já começam com a versão certa.
let primeiraMontagemFeita = false;

export function useConfig(): ConfigLoja {
  const [cfg, setCfg] = useState<ConfigLoja>(() =>
    primeiraMontagemFeita ? snapshotCfg() : CONFIG_PADRAO
  );
  useEffect(() => {
    primeiraMontagemFeita = true;
    const recomputar = () => setCfg(snapshotCfg());
    // Assina o polling compartilhado (uma só chamada mesmo com vários useConfig).
    assinantes += 1;
    if (!cfgTimer) {
      refetchCfg();
      cfgTimer = setInterval(refetchCfg, 15000);
    }
    recomputar();
    window.addEventListener(EVT, recomputar);
    window.addEventListener("storage", recomputar);
    return () => {
      window.removeEventListener(EVT, recomputar);
      window.removeEventListener("storage", recomputar);
      assinantes = Math.max(0, assinantes - 1);
      if (assinantes === 0 && cfgTimer) {
        clearInterval(cfgTimer);
        cfgTimer = null;
      }
    };
  }, []);
  return cfg;
}

// Quanto esperar pela configuração antes de mostrar a situação com o que há.
const ESPERA_SITUACAO_MS = 5000;

/**
 * Situação da loja (aberta/fechada) para MOSTRAR na tela.
 *
 * Devolve null enquanto ainda não dá para saber: a página foi montada no
 * servidor — às vezes só uma vez, na publicação — sem o relógio de agora nem a
 * configuração atual. Antes desta regra, o aviso "Estamos fechados" ficava
 * gravado no HTML e aparecia por um instante para todo visitante, mesmo com a
 * loja aberta, até a página "acordar" no aparelho.
 *
 * Quem decide algo na hora (carrinho, revisão do pedido) continua usando
 * lojaAbertaAgora(cfg) direto.
 */
export function useStatusLoja(): ReturnType<typeof lojaAbertaAgora> | null {
  const cfg = useConfig();
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const conferir = () => {
      if (cfgRespondeu) setPronto(true);
    };
    conferir();
    window.addEventListener(EVT, conferir);
    // Configuração demorando demais: mostra a situação com o que este aparelho tem.
    const limite = setTimeout(() => setPronto(true), ESPERA_SITUACAO_MS);
    return () => {
      window.removeEventListener(EVT, conferir);
      clearTimeout(limite);
    };
  }, []);
  return pronto ? lojaAbertaAgora(cfg) : null;
}
