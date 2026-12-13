// Conferência de estoque: a contagem da prateleira comparada com o sistema.
// Lógica pura (sem tela e sem rede) — a tela usa `avaliar` enquanto a pessoa
// conta, e o salvar usa `aplicarContagem` para acertar os lotes.

import {
  restanteLote,
  type AvisoConferencia,
  type Conferencia,
  type EstoqueDados,
  type ItemConferencia,
  type Lote,
  type Movimento,
} from "./estoque";

export const DIAS_VENCE_LOGO = 7;
export const CONFERENCIAS_GUARDADAS = 20; // o histórico fica dentro do estoque, que o painel baixa a cada 15 s

/** Uma linha da contagem: quanto há de um vencimento (validade vazia = sem data). */
export type LinhaContagem = { validade?: string; contado: number | null };
export type ContagemProduto = {
  produtoId: string;
  linhas: LinhaContagem[];
  /** Avisar quando restar N ou menos. undefined = não mexer; null = tirar o aviso. */
  minimo?: number | null;
  unidade?: "un" | "kg";
  /** O que o sistema dizia QUANDO o produto foi contado. Vendas e entradas
   * registradas depois da contagem (rascunho de um dia para o outro) são
   * somadas por cima da contagem ao salvar, em vez de serem apagadas. */
  base?: LinhaSistema[];
};
export type LinhaSistema = { validade?: string; sistema: number };

const chave = (v?: string) => v || "";
const arred = (n: number) => Math.round(n * 1000) / 1000;

export function dataCurta(v?: string): string {
  if (!v) return "sem data";
  const [a, m, d] = v.split("-");
  return a && m && d ? `${d}/${m}` : v;
}

export function diasAte(validade: string | undefined, hoje: Date): number | null {
  if (!validade) return null;
  const h = new Date(hoje);
  h.setHours(0, 0, 0, 0);
  const d = new Date(validade + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  return Math.round((d.getTime() - h.getTime()) / 86_400_000);
}

/** O que o sistema diz ter de um produto numa loja, por vencimento (mais antigo primeiro). */
export function linhasDoSistema(lotes: Lote[], produtoId: string, lojaId?: string): LinhaSistema[] {
  const porData = new Map<string, number>();
  for (const l of lotes) {
    if (l.produtoId !== produtoId || chave(l.lojaId) !== chave(lojaId)) continue;
    const r = restanteLote(l);
    if (r <= 0) continue;
    porData.set(chave(l.validade), (porData.get(chave(l.validade)) ?? 0) + r);
  }
  return Array.from(porData.entries())
    .map(([v, s]) => ({ validade: v || undefined, sistema: arred(s) }))
    .sort((a, b) => (a.validade ?? "9999").localeCompare(b.validade ?? "9999"));
}

/** Junta a contagem com o sistema, vencimento a vencimento. */
export function juntar(sistema: LinhaSistema[], contagem: LinhaContagem[]) {
  const m = new Map<string, { validade?: string; sistema: number; contado: number }>();
  for (const s of sistema) m.set(chave(s.validade), { validade: s.validade, sistema: s.sistema, contado: 0 });
  for (const c of contagem) {
    const k = chave(c.validade);
    const atual = m.get(k) ?? { validade: c.validade || undefined, sistema: 0, contado: 0 };
    atual.contado = arred(atual.contado + (c.contado ?? 0));
    m.set(k, atual);
  }
  return Array.from(m.values()).sort((a, b) =>
    (a.validade ?? "9999").localeCompare(b.validade ?? "9999")
  );
}

const fmt = (n: number, un: string) =>
  `${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")} ${un}`;

/** Avisos da contagem de um produto. */
export function avaliar(
  sistema: LinhaSistema[],
  contagem: LinhaContagem[],
  hoje: Date,
  unidade: "un" | "kg" = "un"
): AvisoConferencia[] {
  const avisos: AvisoConferencia[] = [];
  const linhas = juntar(sistema, contagem);
  const totS = arred(linhas.reduce((s, l) => s + l.sistema, 0));
  const totC = arred(linhas.reduce((s, l) => s + l.contado, 0));

  if (totC < totS)
    avisos.push({
      tipo: "falta",
      grave: true,
      texto: `Faltam ${fmt(arred(totS - totC), unidade)}: o sistema tinha ${fmt(totS, unidade)}, foram contadas ${fmt(totC, unidade)}.`,
    });
  else if (totC > totS)
    avisos.push({
      tipo: "sobra",
      grave: false,
      texto: `Sobram ${fmt(arred(totC - totS), unidade)}: o sistema tinha ${fmt(totS, unidade)}, foram contadas ${fmt(totC, unidade)}.`,
    });

  for (const l of linhas) {
    if (l.contado <= 0) continue;
    const d = diasAte(l.validade, hoje);
    if (d === null) continue;
    if (d < 0)
      avisos.push({
        tipo: "vencido",
        grave: true,
        texto: `${fmt(l.contado, unidade)} vencidas em ${dataCurta(l.validade)}: tire da prateleira.`,
      });
    else if (d <= DIAS_VENCE_LOGO)
      avisos.push({
        tipo: "vence_logo",
        grave: false,
        texto: `${fmt(l.contado, unidade)} vencem ${d === 0 ? "hoje" : `em ${d} dia${d > 1 ? "s" : ""}`} (${dataCurta(l.validade)}): venda primeiro.`,
      });
  }

  // O mais antigo ficou para trás: sobrou mais do vencimento antigo do que o
  // sistema esperava, e faltou de um vencimento mais novo — vendeu-se o novo
  // primeiro e o antigo está chegando perto de vencer na prateleira.
  const comData = linhas.filter((l) => l.validade);
  for (let i = 0; i < comData.length; i++) {
    const antigo = comData[i];
    if (antigo.contado <= antigo.sistema) continue;
    const novo = comData.slice(i + 1).find((l) => l.contado < l.sistema);
    if (novo) {
      avisos.push({
        tipo: "antigo_para_tras",
        grave: true,
        texto: `O vencimento mais antigo (${dataCurta(antigo.validade)}) ficou para trás e saiu o mais novo (${dataCurta(novo.validade)}). Coloque o de ${dataCurta(antigo.validade)} na frente.`,
      });
      break;
    }
  }

  const semData = linhas.find((l) => !l.validade && l.contado > 0);
  if (semData)
    avisos.push({
      tipo: "sem_validade",
      grave: false,
      texto: `${fmt(semData.contado, unidade)} sem data de validade anotada.`,
    });

  return avisos;
}

/** A contagem do produto está completa? (toda linha tem número) */
export const contagemCompleta = (c?: ContagemProduto) =>
  Boolean(c && c.linhas.length > 0 && c.linhas.every((l) => l.contado !== null && l.contado >= 0));

/**
 * Acerta os lotes de UMA loja com o que foi contado e registra a conferência.
 * Para cada vencimento, o estoque passa a ser o contado MAIS o que mudou no
 * sistema depois da contagem (vendas e entradas registradas entre contar e
 * salvar). Se ficou menos que o sistema, a diferença sai dos lotes mais
 * antigos; se ficou mais, soma no lote daquele vencimento (ou cria um).
 * Vencimentos que estavam no sistema e não apareceram na contagem ficam
 * zerados. Produtos não contados não mudam — mas o "avisar quando restar"
 * vale mesmo sem contar.
 */
export function aplicarContagem(
  dados: EstoqueDados,
  lojaId: string | undefined,
  contagens: ContagemProduto[],
  por: string,
  agora: number
): { dados: EstoqueDados; conferencia: Conferencia } {
  const novoId = (p: string, n: number) =>
    typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${p}-${agora}-${n}`;
  const id = novoId("conf", 0);
  let lotes = dados.lotes.map((l) => ({ ...l }));
  const minimos = { ...dados.minimos };
  const movs: Movimento[] = [];
  const itens: ItemConferencia[] = [];
  let produtos = 0;
  const hoje = new Date(agora);

  for (const c of contagens) {
    if (c.minimo === null) delete minimos[c.produtoId];
    else if (typeof c.minimo === "number" && Number.isFinite(c.minimo) && c.minimo >= 0)
      minimos[c.produtoId] = c.minimo;
    if (!contagemCompleta(c)) continue;
    produtos++;

    const atual = linhasDoSistema(lotes, c.produtoId, lojaId);
    const referencia = c.base ?? atual;
    const unidade = c.unidade ?? "un";
    const avisos = avaliar(referencia, c.linhas, hoje, unidade);
    const linhas = juntar(referencia, c.linhas);

    const qtdEm = (ls: { validade?: string; sistema: number }[], k: string) =>
      ls.find((l) => chave(l.validade) === k)?.sistema ?? 0;
    const chaves = new Set([...linhas.map((l) => chave(l.validade)), ...atual.map((l) => chave(l.validade))]);

    for (const k of chaves) {
      const contado = linhas.find((l) => chave(l.validade) === k)?.contado ?? 0;
      const alvo = Math.max(0, arred(contado + qtdEm(atual, k) - qtdEm(referencia, k)));
      const doVenc = lotes
        .filter(
          (l) =>
            l.produtoId === c.produtoId &&
            chave(l.lojaId) === chave(lojaId) &&
            chave(l.validade) === k
        )
        .sort((a, b) => a.entradaEm - b.entradaEm);
      const resta = arred(doVenc.reduce((s, l) => s + restanteLote(l), 0));
      if (alvo < resta) {
        let tirar = arred(resta - alvo);
        for (const l of doVenc) {
          if (tirar <= 1e-9) break;
          const pega = Math.min(restanteLote(l), tirar);
          lotes = lotes.map((x) => (x.id === l.id ? { ...x, usado: arred(x.usado + pega) } : x));
          tirar = arred(tirar - pega);
        }
      } else if (alvo > resta) {
        const somar = arred(alvo - resta);
        const ultimo = doVenc[doVenc.length - 1];
        if (ultimo) lotes = lotes.map((x) => (x.id === ultimo.id ? { ...x, qtd: arred(x.qtd + somar) } : x));
        else
          lotes.push({
            id: novoId("lote", lotes.length),
            produtoId: c.produtoId,
            lojaId: lojaId || undefined,
            qtd: somar,
            usado: 0,
            entradaEm: agora,
            validade: k || undefined,
          });
      }
    }

    const totRef = arred(referencia.reduce((s, l) => s + l.sistema, 0));
    const totC = arred(linhas.reduce((s, l) => s + l.contado, 0));
    if (totC !== totRef)
      movs.push({
        id: novoId("mov", movs.length),
        tipo: "ajuste",
        produtoId: c.produtoId,
        qtd: arred(totC - totRef),
        origemLojaId: lojaId || undefined,
        destinoLojaId: lojaId || undefined,
        em: agora,
        motivo: "conferencia",
        conferenciaId: id,
      });

    // Só os produtos com aviso entram no histórico (o resto conferiu).
    if (avisos.length) itens.push({ produtoId: c.produtoId, sistema: totRef, contado: totC, linhas, avisos });
  }

  const conferencia: Conferencia = { id, lojaId: lojaId || undefined, em: agora, por, produtos, itens };
  return {
    dados: {
      ...dados,
      lotes,
      minimos,
      movimentos: [...movs, ...dados.movimentos],
      conferencias: produtos
        ? [conferencia, ...(dados.conferencias ?? [])].slice(0, CONFERENCIAS_GUARDADAS)
        : dados.conferencias ?? [],
    },
    conferencia,
  };
}

/** Dias desde a última conferência da loja (null = nunca conferida). */
export function diasDesdeConferencia(dados: EstoqueDados, lojaId: string | undefined, agora: number): number | null {
  const ultima = (dados.conferencias ?? []).find((c) => chave(c.lojaId) === chave(lojaId));
  if (!ultima) return null;
  return Math.floor((agora - ultima.em) / 86_400_000);
}
