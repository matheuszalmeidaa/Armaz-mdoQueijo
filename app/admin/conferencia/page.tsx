"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useEstoque, salvarConferencia } from "@/lib/estoque-store";
import { useLojas } from "@/lib/lojas-store";
import {
  salvarProduto,
  salvarProdutoComCfg,
  useCatalogo,
  useCfgMapa,
} from "@/lib/catalogo-store";
import { acharPorCodigo, limparCodigo, nomeDoAchado, pareceCodigo } from "@/lib/codigo-barras";
import { LeitorCodigo } from "@/components/LeitorCodigo";
import { useLeitorDeMao } from "@/lib/leitor-de-mao";
import { ModalVincular } from "@/components/ModalVincularCodigo";
import { useQuemEntrou } from "@/lib/quem-entrou";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { confirmar } from "@/components/Dialogo";
import type { Produto, Variante } from "@/lib/catalogo";
import type { AvisoConferencia, Conferencia, EstoqueDados } from "@/lib/estoque";
import {
  avaliar,
  contagemCompleta,
  dataCurta,
  diasAte,
  diasDesdeConferencia,
  linhasDoSistema,
  type ContagemProduto,
  type LinhaSistema,
} from "@/lib/conferencia";

type Rascunho = { inicio: number; contagens: Record<string, ContagemProduto> };
type Etapa = "inicio" | "contando" | "resumo" | "salvo";

const SEM_LOJA = "__sem_loja__";
const chaveRascunho = (loja: string) => `conferencia-rascunho:${loja}`;
const lojaReal = (loja: string) => (loja === SEM_LOJA ? undefined : loja);

function lerRascunho(loja: string): Rascunho | null {
  try {
    const t = localStorage.getItem(chaveRascunho(loja));
    return t ? (JSON.parse(t) as Rascunho) : null;
  } catch {
    return null;
  }
}
function gravarRascunho(loja: string, r: Rascunho | null) {
  try {
    if (r) localStorage.setItem(chaveRascunho(loja), JSON.stringify(r));
    else localStorage.removeItem(chaveRascunho(loja));
  } catch {
    /* sem armazenamento: a contagem vale só enquanto a tela estiver aberta */
  }
}

const unidadeDo = (p?: Produto): "un" | "kg" => (p?.tipo === "peso" ? "kg" : "un");
const fmtQ = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(".", ","));
const quando = (ms: number) =>
  new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function AdminConferencia() {
  const estoque = useEstoque();
  const { lojas, carregando: carregandoLojas } = useLojas();
  const catalogo = useCatalogo();
  const { nome: quem } = useQuemEntrou();

  const [etapa, setEtapa] = useState<Etapa>("inicio");
  const [loja, setLoja] = useState<string>("");
  const [rascunho, setRascunho] = useState<Rascunho>({ inicio: 0, contagens: {} });
  const [mostrar, setMostrar] = useState<"estoque" | "todos">("estoque");
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [salva, setSalva] = useState<Conferencia | null>(null);

  // Leitor de código de barras: bipa o produto e já cai na contagem dele.
  const cfgMapa = useCfgMapa();
  const [leitorAberto, setLeitorAberto] = useState(false);
  const [lido, setLido] = useState<{ id: string; nota?: string } | null>(null);
  const [codigoNovo, setCodigoNovo] = useState<string | null>(null);
  const [avisoLeitura, setAvisoLeitura] = useState<{ ok: boolean; texto: string } | null>(null);

  function aoLerCodigo(bruto: string) {
    const codigo = limparCodigo(bruto);
    if (!codigo) return;
    const achado = acharPorCodigo(codigo, catalogo, cfgMapa);
    setLeitorAberto(false);
    if (!achado) {
      // Código ainda sem produto: pergunta de qual é e grava nele.
      setCodigoNovo(codigo);
      setAvisoLeitura(null);
      return;
    }
    setCodigoNovo(null);
    setLido({ id: achado.produto.id, nota: achado.variante ? `Variação lida: ${achado.variante.nome}` : undefined });
    setAvisoLeitura({ ok: true, texto: nomeDoAchado(achado) });
  }

  // Leitor de mão: bipa de qualquer lugar da tela, mesmo com o cursor na
  // quantidade de outro produto (o número do código não entra na contagem).
  useLeitorDeMao(aoLerCodigo, etapa === "contando" && !codigoNovo);

  async function vincularCodigo(p: Produto, v?: Variante) {
    const codigo = codigoNovo;
    if (!codigo) return;
    const cfg = cfgMapa[p.id] ?? {};
    const r = v
      ? await salvarProdutoComCfg(p, {
          ...cfg,
          variantes: (cfg.variantes ?? []).map((x) => (x.id === v.id ? { ...x, codigoBarras: codigo } : x)),
        })
      : await salvarProduto({ ...p, codigoBarras: codigo });
    setCodigoNovo(null);
    if (!r.ok) {
      setAvisoLeitura({
        ok: false,
        texto: /perfil/i.test(r.erro ?? "")
          ? "Só o administrador liga um código novo a um produto. Ache o produto pela busca e avise o administrador."
          : `Não foi possível gravar o código: ${r.erro ?? "tente de novo"}`,
      });
      return;
    }
    setLido({ id: p.id, nota: `Código ${codigo} gravado neste produto.` });
    setAvisoLeitura({ ok: true, texto: `Código gravado em ${v ? `${p.nome} — ${v.nome}` : p.nome}` });
  }

  // Lojas para conferir (e "sem loja" se houver estoque antigo sem loja).
  const opcoesLoja = useMemo(() => {
    const ops = lojas.map((l) => ({ id: l.id, nome: l.nome }));
    const temSemLoja = estoque.lotes.some((l) => !l.lojaId);
    if (temSemLoja || ops.length === 0) ops.push({ id: SEM_LOJA, nome: ops.length ? "Sem loja definida" : "Estoque geral" });
    return ops;
  }, [lojas, estoque.lotes]);
  const nomeLoja = (id?: string) =>
    opcoesLoja.find((o) => o.id === (id ?? SEM_LOJA))?.nome ?? lojas.find((l) => l.id === id)?.nome ?? "Sem loja";

  const porId = useMemo(() => new Map(catalogo.map((p) => [p.id, p])), [catalogo]);

  function comecar(id: string) {
    const r = lerRascunho(id);
    setLoja(id);
    setRascunho(r ?? { inicio: Date.now(), contagens: {} });
    setMostrar("estoque");
    setBusca("");
    setCategoria("");
    setErro("");
    setEtapa("contando");
  }
  async function recomecar(id: string) {
    if (
      !(await confirmar({
        titulo: "Começar de novo?",
        mensagem: "A contagem que estava pela metade neste aparelho será descartada.",
        okLabel: "Começar de novo",
        perigo: true,
      }))
    )
      return;
    gravarRascunho(id, null);
    comecar(id);
  }

  function mudarContagem(produtoId: string, c: ContagemProduto | null) {
    setRascunho((r) => {
      const contagens = { ...r.contagens };
      if (c) contagens[produtoId] = c;
      else delete contagens[produtoId];
      const novo = { ...r, contagens };
      gravarRascunho(loja, novo);
      return novo;
    });
  }

  // Produtos da conferência desta loja.
  const lojaId = lojaReal(loja);
  const idsComEstoque = useMemo(() => {
    const s = new Set<string>();
    for (const l of estoque.lotes) if ((l.lojaId ?? "") === (lojaId ?? "")) s.add(l.produtoId);
    return s;
  }, [estoque.lotes, lojaId]);
  const lista = useMemo(() => {
    const ids = new Set<string>(mostrar === "todos" ? catalogo.map((p) => p.id) : idsComEstoque);
    // Contados que saíram do filtro continuam na lista.
    for (const id of Object.keys(rascunho.contagens)) ids.add(id);
    const termo = busca.trim().toLowerCase();
    return Array.from(ids)
      .map((id) => ({ id, p: porId.get(id) }))
      .filter(({ id, p }) => {
        if (categoria && p?.categoria !== categoria) return false;
        if (termo && !(p?.nome ?? id).toLowerCase().includes(termo)) return false;
        return true;
      })
      .sort((a, b) =>
        (a.p?.categoria ?? "").localeCompare(b.p?.categoria ?? "") ||
        (a.p?.nome ?? a.id).localeCompare(b.p?.nome ?? b.id)
      );
  }, [mostrar, catalogo, idsComEstoque, rascunho.contagens, busca, categoria, porId]);
  const categorias = useMemo(
    () => Array.from(new Set(catalogo.map((p) => p.categoria))).sort(),
    [catalogo]
  );

  const contados = Object.values(rascunho.contagens).filter(contagemCompleta);
  // "Avisar quando restar" mudado em produto que não foi contado: vale também.
  const soMinimo = Object.values(rascunho.contagens).filter(
    (c) => !contagemCompleta(c) && c.minimo !== undefined
  );
  const [hoje] = useState(() => new Date());
  const resumo = contados.map((c) => {
    const sis = c.base ?? linhasDoSistema(estoque.lotes, c.produtoId, lojaId);
    return { c, avisos: avaliar(sis, c.linhas, hoje, unidadeDo(porId.get(c.produtoId))) };
  });
  const temAlgo = contados.length > 0 || soMinimo.length > 0;

  async function salvar() {
    const comAviso = resumo.filter((r) => r.avisos.length).length;
    if (
      !(await confirmar({
        titulo: "Salvar a conferência?",
        mensagem: `${contados.length ? `O estoque de ${nomeLoja(lojaId)} passa a ser o que foi contado em ${contados.length} produto${contados.length === 1 ? "" : "s"}${comAviso ? ` (${comAviso} com aviso)` : ""}. Vendas e entradas registradas depois da contagem são mantidas. Os produtos não contados não mudam.` : ""}${soMinimo.length ? ` ${soMinimo.length} aviso${soMinimo.length === 1 ? "" : "s"} de "avisar quando restar" também ${soMinimo.length === 1 ? "será salvo" : "serão salvos"}.` : ""}`.trim(),
        okLabel: "Salvar e acertar o estoque",
      }))
    )
      return;
    setSalvando(true);
    setErro("");
    const r = await salvarConferencia(
      lojaId,
      [...contados, ...soMinimo].map((c) => ({ ...c, unidade: unidadeDo(porId.get(c.produtoId)) })),
      quem || "Equipe"
    );
    setSalvando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    gravarRascunho(loja, null);
    setSalva(r.conferencia);
    setEtapa("salvo");
  }

  // ---------- Telas ----------
  if (etapa === "inicio")
    return (
      <Inicio
        estoque={estoque}
        opcoes={opcoesLoja}
        carregando={carregandoLojas}
        nomeLoja={nomeLoja}
        porId={porId}
        onComecar={comecar}
        onRecomecar={recomecar}
      />
    );

  if (etapa === "salvo" && salva)
    return (
      <div className="mx-auto max-w-[44rem] space-y-lg">
        <div className="rounded-2xl border border-tertiary/30 bg-tertiary-container/30 p-lg text-center">
          <span className="material-symbols-outlined text-[48px] text-tertiary">task_alt</span>
          <h1 className="mt-2 font-headline-md text-headline-md text-on-surface">Conferência salva</h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            {nomeLoja(salva.lojaId)} · {salva.produtos ?? salva.itens.length} produtos conferidos ·{" "}
            {salva.itens.filter((i) => i.avisos.length).length} com aviso. O estoque já foi acertado.
          </p>
        </div>
        <ListaAvisos itens={salva.itens} porId={porId} />
        <button
          onClick={() => setEtapa("inicio")}
          className="w-full rounded-lg bg-primary py-3 text-label-md text-on-primary"
        >
          Voltar para a conferência
        </button>
      </div>
    );

  if (etapa === "resumo")
    return (
      <div className="mx-auto max-w-[44rem] space-y-lg pb-24">
        <div>
          <button onClick={() => setEtapa("contando")} className="flex items-center gap-1 text-label-md text-primary">
            <span className="material-symbols-outlined text-[18px]">arrow_back</span> Voltar a contar
          </button>
          <h1 className="mt-2 font-headline-lg text-headline-lg text-primary">Resumo da conferência</h1>
          <p className="text-body-md text-on-surface-variant">
            {nomeLoja(lojaId)} · {contados.length} produto{contados.length === 1 ? "" : "s"} contado
            {contados.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-sm">
          <Numero rotulo="Contados" valor={contados.length} />
          <Numero rotulo="Conferem" valor={resumo.filter((r) => !r.avisos.some((a) => a.grave)).length} cor="text-tertiary" />
          <Numero rotulo="Com problema" valor={resumo.filter((r) => r.avisos.some((a) => a.grave)).length} cor="text-danger-red" />
        </div>
        {soMinimo.length > 0 && (
          <p className="flex gap-1 text-body-md text-on-surface-variant">
            <span className="material-symbols-outlined text-[18px]">notifications</span>
            Também {soMinimo.length === 1 ? "será salvo 1 aviso" : `serão salvos ${soMinimo.length} avisos`} de
            &quot;avisar quando restar&quot; em produtos que não foram contados.
          </p>
        )}
        <ListaAvisos
          itens={resumo.map((r) => ({
            produtoId: r.c.produtoId,
            avisos: r.avisos,
            sistema: 0,
            contado: 0,
            linhas: [],
          }))}
          porId={porId}
        />
        {erro && (
          <p role="alert" className="rounded-lg bg-error-container/50 p-sm text-label-md text-on-error-container">
            {erro}
          </p>
        )}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline-variant/40 bg-surface/95 p-md backdrop-blur lg:left-[17rem]">
          <button
            onClick={salvar}
            disabled={salvando || !temAlgo}
            className="mx-auto flex w-full max-w-[44rem] items-center justify-center gap-2 rounded-lg bg-primary py-3 text-label-md text-on-primary disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[20px]">inventory</span>
            {salvando ? "Salvando…" : "Salvar e acertar o estoque"}
          </button>
        </div>
      </div>
    );

  // Contando
  const feitosNaLista = lista.filter(({ id }) => contagemCompleta(rascunho.contagens[id])).length;
  return (
    <div className="mx-auto max-w-[44rem] space-y-md pb-28">
      <div className="flex items-start justify-between gap-sm">
        <div>
          <button onClick={() => setEtapa("inicio")} className="flex items-center gap-1 text-label-md text-primary">
            <span className="material-symbols-outlined text-[18px]">arrow_back</span> Conferência
          </button>
          <h1 className="mt-1 font-headline-lg text-headline-lg text-primary">{nomeLoja(lojaId)}</h1>
          <p className="text-body-md text-on-surface-variant">
            Conte o que tem na prateleira, por vencimento. Toque em <b>Ler código</b> para bipar o
            produto e cair direto na quantidade dele. A contagem fica guardada neste aparelho até
            salvar.
          </p>
        </div>
      </div>

      <div className="sticky top-0 z-20 -mx-md space-y-2 border-b border-outline-variant/40 bg-surface-container-low/95 px-md py-sm backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="h-2 flex-grow overflow-hidden rounded-full bg-surface-container">
            <div
              className="h-full rounded-full bg-tertiary transition-all"
              style={{ width: `${lista.length ? (feitosNaLista / lista.length) * 100 : 0}%` }}
            />
          </div>
          <span className="shrink-0 text-label-sm text-on-surface-variant">
            {feitosNaLista} de {lista.length}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-full bg-surface-container p-0.5 text-label-sm">
            {(["estoque", "todos"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMostrar(m)}
                className={`rounded-full px-3 py-1.5 ${mostrar === m ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-variant"}`}
              >
                {m === "estoque" ? "Com estoque nesta loja" : "Todo o catálogo"}
              </button>
            ))}
          </div>
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-label-sm"
            aria-label="Categoria"
          >
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              // Leitor de mão: digita o código e manda Enter.
              if (e.key === "Enter" && pareceCodigo(busca)) {
                e.preventDefault();
                aoLerCodigo(busca);
                setBusca("");
              }
            }}
            placeholder="Buscar produto ou bipar o código"
            className="min-w-[9rem] flex-grow rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-label-sm outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => {
              setAvisoLeitura(null);
              setLeitorAberto(true);
            }}
            className="flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-label-sm font-semibold text-on-primary"
          >
            <span className="material-symbols-outlined text-[18px]">barcode_scanner</span>
            Ler código
          </button>
        </div>
      </div>

      {avisoLeitura && !avisoLeitura.ok && (
        <p role="alert" className="rounded-lg bg-error-container/50 p-sm text-label-md text-on-error-container">
          {avisoLeitura.texto}
        </p>
      )}

      {lido && (
        <section
          aria-label="Produto lido"
          data-produto-lido
          className="space-y-2 rounded-2xl border-2 border-primary/50 bg-primary/5 p-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="flex items-center gap-1 whitespace-nowrap text-label-md font-semibold text-primary">
              <span className="material-symbols-outlined text-[18px]">barcode_scanner</span>
              Produto lido
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setAvisoLeitura(null);
                  setLeitorAberto(true);
                }}
                className="flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-label-sm font-semibold text-on-primary"
              >
                Ler o próximo
              </button>
              <button
                type="button"
                onClick={() => setLido(null)}
                className="rounded-full border border-outline-variant px-3 py-1.5 text-label-sm text-on-surface"
              >
                Fechar
              </button>
            </div>
          </div>
          {lido.nota && <p className="px-1 text-label-sm text-on-surface-variant">{lido.nota}</p>}
          <CartaoProduto
            key={`lido-${lido.id}`}
            produtoId={lido.id}
            produto={porId.get(lido.id)}
            sistema={linhasDoSistema(estoque.lotes, lido.id, lojaId)}
            contagem={rascunho.contagens[lido.id]}
            minimoAtual={estoque.minimos[lido.id]}
            onChange={(c) => mudarContagem(lido.id, c)}
            autoFoco
          />
        </section>
      )}

      {leitorAberto && (
        <LeitorCodigo
          titulo="Ler o código do produto"
          aviso={avisoLeitura}
          onLer={aoLerCodigo}
          onFechar={() => setLeitorAberto(false)}
        />
      )}
      {codigoNovo && (
        <ModalVincular
          codigo={codigoNovo}
          produtos={catalogo}
          variantesDe={(id) => cfgMapa[id]?.variantes ?? []}
          onFechar={() => setCodigoNovo(null)}
          onEscolher={vincularCodigo}
        />
      )}

      {lista.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-lg text-center text-body-md text-on-surface-variant">
          {mostrar === "estoque" && !busca && !categoria ? (
            <>
              Ainda não há estoque lançado nesta loja. Toque em <b>Todo o catálogo</b> para contar os
              produtos e lançar o estoque inicial pela conferência.
            </>
          ) : (
            "Nenhum produto com esse filtro."
          )}
        </div>
      ) : (
        lista.filter(({ id }) => id !== lido?.id).map(({ id, p }) => (
          <CartaoProduto
            key={id}
            produtoId={id}
            produto={p}
            sistema={linhasDoSistema(estoque.lotes, id, lojaId)}
            contagem={rascunho.contagens[id]}
            minimoAtual={estoque.minimos[id]}
            onChange={(c) => mudarContagem(id, c)}
          />
        ))
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline-variant/40 bg-surface/95 p-md backdrop-blur lg:left-[17rem]">
        <button
          onClick={() => setEtapa("resumo")}
          disabled={!temAlgo}
          className="mx-auto flex w-full max-w-[44rem] items-center justify-center gap-2 rounded-lg bg-primary py-3 text-label-md text-on-primary disabled:opacity-40"
        >
          Ver resumo ({contados.length} contado{contados.length === 1 ? "" : "s"})
          <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
}

// ---------- Início: lojas, lembrete semanal e histórico ----------
function Inicio({
  estoque,
  opcoes,
  carregando,
  nomeLoja,
  porId,
  onComecar,
  onRecomecar,
}: {
  estoque: EstoqueDados;
  opcoes: { id: string; nome: string }[];
  carregando: boolean;
  nomeLoja: (id?: string) => string;
  porId: Map<string, Produto>;
  onComecar: (id: string) => void;
  onRecomecar: (id: string) => void;
}) {
  const [aberta, setAberta] = useState<string | null>(null);
  const [agora] = useState(() => Date.now());
  const historico = estoque.conferencias ?? [];
  return (
    <div className="mx-auto max-w-[44rem] space-y-lg">
      <div>
        <h1 className="font-headline-lg text-headline-lg text-primary">Conferência de estoque</h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          Uma vez por semana, conte o que tem na prateleira de cada loja. O sistema compara com o
          estoque, mostra o que falta ou sobra, o que venceu e quando o vencimento mais antigo ficou
          para trás — e acerta o estoque ao salvar.
        </p>
      </div>

      {carregando ? (
        <p className="text-body-md text-on-surface-variant">Carregando…</p>
      ) : (
        <div className="space-y-sm">
          {opcoes.map((o) => {
            const dias = diasDesdeConferencia(estoque, o.id === SEM_LOJA ? undefined : o.id, agora);
            const atrasada = dias === null || dias >= 7;
            const rasc = lerRascunho(o.id);
            const nRasc = rasc ? Object.values(rasc.contagens).filter(contagemCompleta).length : 0;
            return (
              <div
                key={o.id}
                className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
              >
                <div className="flex items-center gap-md">
                  <span className="material-symbols-outlined text-secondary">storefront</span>
                  <div className="min-w-0 flex-grow">
                    <p className="text-body-lg text-on-surface">{o.nome}</p>
                    <p className={`text-caption ${atrasada ? "text-warning-amber" : "text-on-surface-variant"}`}>
                      {dias === null
                        ? "Nunca conferida"
                        : dias === 0
                          ? "Conferida hoje"
                          : `Última conferência há ${dias} dia${dias > 1 ? "s" : ""}`}
                      {atrasada && dias !== null ? " · está na hora de conferir" : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-sm flex flex-wrap gap-2">
                  <button
                    onClick={() => onComecar(o.id)}
                    className="flex items-center gap-1 rounded-lg bg-primary px-md py-2 text-label-md text-on-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]">fact_check</span>
                    {nRasc ? `Continuar (${nRasc} já contados)` : "Começar conferência"}
                  </button>
                  {rasc && (
                    <button
                      onClick={() => onRecomecar(o.id)}
                      className="rounded-lg px-md py-2 text-label-md text-on-surface-variant"
                    >
                      Começar de novo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {opcoes.length === 1 && opcoes[0].id === SEM_LOJA && (
            <p className="text-caption text-on-surface-variant">
              Para conferir cada loja separada, cadastre o Centro e o São Caetano em{" "}
              <Link href="/admin/lojas" className="underline">
                Lojas
              </Link>{" "}
              (administrador).
            </p>
          )}
        </div>
      )}

      <section className="space-y-sm">
        <h2 className="text-label-md uppercase tracking-wide text-on-surface-variant">Conferências anteriores</h2>
        {historico.length === 0 ? (
          <p className="text-body-md text-on-surface-variant">Nenhuma conferência salva ainda.</p>
        ) : (
          historico.slice(0, 12).map((c) => {
            const comAviso = c.itens.filter((i) => i.avisos.some((a) => a.grave)).length;
            return (
              <div key={c.id} className="rounded-xl bg-surface-container-lowest p-md">
                <button
                  onClick={() => setAberta(aberta === c.id ? null : c.id)}
                  className="flex w-full items-center gap-sm text-left"
                  aria-expanded={aberta === c.id}
                >
                  <span className="min-w-0 flex-grow">
                    <span className="block text-body-md text-on-surface">
                      {nomeLoja(c.lojaId)} · {quando(c.em)}
                    </span>
                    <span className="block text-caption text-on-surface-variant">
                      {c.por} · {c.produtos ?? c.itens.length} produtos ·{" "}
                      {comAviso ? `${comAviso} com problema` : "tudo conferiu"}
                    </span>
                  </span>
                  <span className="material-symbols-outlined">{aberta === c.id ? "expand_less" : "expand_more"}</span>
                </button>
                {aberta === c.id && (
                  <div className="mt-sm">
                    <ListaAvisos itens={c.itens} porId={porId} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

function Numero({ rotulo, valor, cor = "text-on-surface" }: { rotulo: string; valor: number; cor?: string }) {
  return (
    <div className="rounded-xl bg-surface-container-lowest p-sm text-center">
      <p className={`font-headline-md text-headline-md ${cor}`}>{valor}</p>
      <p className="text-caption text-on-surface-variant">{rotulo}</p>
    </div>
  );
}

function ListaAvisos({
  itens,
  porId,
}: {
  itens: { produtoId: string; avisos: AvisoConferencia[] }[];
  porId: Map<string, Produto>;
}) {
  const comAviso = itens.filter((i) => i.avisos.length);
  if (!comAviso.length)
    return <p className="text-body-md text-on-surface-variant">Tudo conferiu: nenhuma divergência.</p>;
  const ordem = (i: { avisos: AvisoConferencia[] }) => (i.avisos.some((a) => a.grave) ? 0 : 1);
  return (
    <ul className="space-y-2">
      {[...comAviso].sort((a, b) => ordem(a) - ordem(b)).map((i) => (
        <li key={i.produtoId} className="rounded-lg border border-outline-variant/30 bg-surface-container-lowest p-sm">
          <p className="text-label-md text-on-surface">{porId.get(i.produtoId)?.nome ?? i.produtoId}</p>
          {i.avisos.map((a, k) => (
            <p
              key={k}
              className={`mt-1 flex gap-1 text-caption ${a.grave ? "text-danger-red" : "text-on-surface-variant"}`}
            >
              <span className="material-symbols-outlined text-[16px]">{a.grave ? "error" : "info"}</span>
              {a.texto}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

// ---------- Cartão de um produto ----------
function CartaoProduto({
  produtoId,
  produto,
  sistema,
  contagem,
  minimoAtual,
  onChange,
  autoFoco = false,
}: {
  produtoId: string;
  produto?: Produto;
  sistema: LinhaSistema[];
  contagem?: ContagemProduto;
  minimoAtual?: number;
  onChange: (c: ContagemProduto | null) => void;
  autoFoco?: boolean; // produto lido pelo código: o cursor já cai na quantidade
}) {
  const un = unidadeDo(produto);
  // O que o sistema dizia quando o produto começou a ser contado (fica no
  // rascunho). Se mudou depois (venda ou entrada), avisa e soma ao salvar.
  const atual = sistema;
  const base = contagem?.base ?? atual;
  const mudouDepois =
    Boolean(contagem?.base) &&
    JSON.stringify(contagem?.base ?? []) !== JSON.stringify(atual);
  const totalSistema = base.reduce((s, l) => s + l.sistema, 0);
  const linhas =
    contagem?.linhas ??
    (base.length ? base.map((s) => ({ validade: s.validade, contado: null })) : [{ validade: "", contado: null }]);
  const completa = contagemCompleta(contagem);
  const avisos = completa ? avaliar(base, linhas, new Date(), un) : [];
  const grave = avisos.some((a) => a.grave);
  const doSistema = (v?: string) => base.find((s) => (s.validade ?? "") === (v ?? ""));

  const atualizar = (
    novas: { validade?: string; contado: number | null }[],
    minimo: number | null | undefined = contagem?.minimo
  ) => onChange({ produtoId, linhas: novas, minimo, base });
  const passo = un === "kg" ? 0.1 : 1;

  return (
    <article
      className={`rounded-xl border bg-surface-container-lowest p-md shadow-[0_1px_4px_rgba(0,0,0,0.05)] ${
        !completa ? "border-outline-variant/20" : grave ? "border-danger-red/50" : avisos.length ? "border-warning-amber/60" : "border-tertiary/40"
      }`}
    >
      <div className="flex gap-md">
        <ProdutoImagem
          src={produto?.img ?? ""}
          alt={produto?.nome ?? produtoId}
          icone={produto?.icone ?? "inventory_2"}
          iconSize={28}
          className="h-16 w-16 shrink-0 overflow-hidden rounded-lg object-cover"
        />
        <div className="min-w-0 flex-grow">
          <p className="text-body-lg leading-snug text-on-surface">{produto?.nome ?? produtoId}</p>
          <p className="text-caption text-on-surface-variant">
            {produto?.categoria ?? "Produto fora do catálogo"} · No sistema: {fmtQ(totalSistema)} {un}
            {produto?.codigoBarras ? ` · Código ${produto.codigoBarras}` : ""}
          </p>
        </div>
        <span
          className={`h-fit shrink-0 rounded-full px-2.5 py-1 text-label-sm ${
            !completa
              ? "bg-surface-container text-on-surface-variant"
              : grave
                ? "bg-error-container text-on-error-container"
                : avisos.length
                  ? "bg-warning-amber/15 text-on-surface"
                  : "bg-tertiary-container/40 text-tertiary"
          }`}
        >
          {!completa ? "A contar" : grave ? "Atenção" : avisos.length ? "Aviso" : "Confere"}
        </span>
      </div>

      <div className="mt-sm space-y-2">
        {linhas.map((l, i) => {
          const s = doSistema(l.validade);
          const d = diasAte(l.validade, new Date());
          const novaLinha = !s;
          return (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-container-low px-sm py-2">
              <div className="min-w-[8.5rem] flex-grow">
                {novaLinha ? (
                  <label className="flex items-center gap-1 text-caption text-on-surface-variant">
                    Vence em
                    <input
                      type="date"
                      value={l.validade ?? ""}
                      onChange={(e) =>
                        atualizar(linhas.map((x, k) => (k === i ? { ...x, validade: e.target.value || undefined } : x)))
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-lowest px-1.5 py-1 text-label-sm"
                    />
                  </label>
                ) : (
                  <p className="text-label-md text-on-surface">
                    {l.validade ? `Vence ${dataCurta(l.validade)}` : "Sem data"}
                    {d !== null && (
                      <span className={`ml-1 text-caption ${d < 0 ? "text-danger-red" : d <= 7 ? "text-warning-amber" : "text-on-surface-variant"}`}>
                        {d < 0 ? "· vencido" : d === 0 ? "· vence hoje" : `· em ${d} dia${d > 1 ? "s" : ""}`}
                      </span>
                    )}
                  </p>
                )}
                <p className="text-caption text-on-surface-variant">
                  {s ? `sistema: ${fmtQ(s.sistema)} ${un}` : "não está no sistema"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Menos um"
                  onClick={() =>
                    atualizar(linhas.map((x, k) => (k === i ? { ...x, contado: Math.max(0, Math.round(((x.contado ?? s?.sistema ?? 0) - passo) * 1000) / 1000) } : x)))
                  }
                  className="grid h-9 w-9 place-items-center rounded-lg border border-outline-variant text-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]">remove</span>
                </button>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  aria-label={`Quantidade contada ${l.validade ? `do vencimento ${dataCurta(l.validade)}` : ""}`}
                  value={l.contado ?? ""}
                  placeholder="?"
                  autoFocus={autoFoco && i === 0}
                  onChange={(e) => {
                    const v = e.target.value === "" ? null : Math.max(0, Number(e.target.value.replace(",", ".")));
                    atualizar(linhas.map((x, k) => (k === i ? { ...x, contado: Number.isFinite(v as number) || v === null ? v : null } : x)));
                  }}
                  className="h-9 w-16 rounded-lg border border-outline-variant bg-surface-container-lowest text-center text-body-lg outline-none focus:border-primary"
                />
                <button
                  type="button"
                  aria-label="Mais um"
                  onClick={() =>
                    atualizar(linhas.map((x, k) => (k === i ? { ...x, contado: Math.round(((x.contado ?? s?.sistema ?? 0) + passo) * 1000) / 1000 } : x)))
                  }
                  className="grid h-9 w-9 place-items-center rounded-lg border border-outline-variant text-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </button>
                <span className="w-6 text-caption text-on-surface-variant">{un}</span>
                {novaLinha && linhas.length > 1 && (
                  <button
                    type="button"
                    aria-label="Tirar esta linha"
                    onClick={() => atualizar(linhas.filter((_, k) => k !== i))}
                    className="grid h-9 w-9 place-items-center text-on-surface-variant"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-sm flex flex-wrap items-center gap-2">
        {base.length > 0 && (
          <button
            type="button"
            onClick={() => atualizar(base.map((s) => ({ validade: s.validade, contado: s.sistema })))}
            className="flex items-center gap-1 rounded-lg border border-tertiary/40 px-sm py-1.5 text-label-md text-tertiary"
          >
            <span className="material-symbols-outlined text-[18px]">check</span>
            Confere com o sistema
          </button>
        )}
        <button
          type="button"
          onClick={() => atualizar(linhas.map((l) => ({ ...l, contado: 0 })))}
          className="flex items-center gap-1 rounded-lg border border-outline-variant px-sm py-1.5 text-label-md text-on-surface"
        >
          <span className="material-symbols-outlined text-[18px]">block</span>
          Acabou
        </button>
        <button
          type="button"
          onClick={() => atualizar([...linhas, { validade: undefined, contado: null }])}
          className="flex items-center gap-1 rounded-lg px-sm py-1.5 text-label-md text-primary"
        >
          <span className="material-symbols-outlined text-[18px]">add_circle</span>
          Outro vencimento
        </button>
        {contagem && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="ml-auto text-label-sm text-on-surface-variant underline"
          >
            Limpar
          </button>
        )}
      </div>

      <label className="mt-sm flex flex-wrap items-center gap-2 text-caption text-on-surface-variant">
        <span className="material-symbols-outlined text-[16px]">notifications</span>
        Avisar quando restar
        <input
          type="number"
          inputMode="numeric"
          min={0}
          value={contagem?.minimo === null ? "" : (contagem?.minimo ?? minimoAtual ?? "")}
          placeholder="—"
          onChange={(e) => {
            // Vazio = tirar o aviso deste produto.
            const v = e.target.value === "" ? null : Math.max(0, Number(e.target.value));
            atualizar(contagem?.linhas ?? linhas, v === null || Number.isFinite(v) ? v : undefined);
          }}
          className="h-8 w-16 rounded-md border border-outline-variant bg-surface-container-lowest text-center text-label-md"
        />
        {un} ou menos
      </label>

      {mudouDepois && (
        <p className="mt-sm flex gap-1 text-caption text-on-surface-variant">
          <span className="material-symbols-outlined text-[16px]">sync</span>
          O estoque deste produto mudou depois que você contou (venda ou entrada). Ao salvar, essas
          mudanças são somadas à sua contagem.
        </p>
      )}
      {avisos.length > 0 && (
        <ul className="mt-sm space-y-1">
          {avisos.map((a, k) => (
            <li key={k} className={`flex gap-1 text-caption ${a.grave ? "text-danger-red" : "text-on-surface-variant"}`}>
              <span className="material-symbols-outlined text-[16px]">{a.grave ? "error" : "info"}</span>
              {a.texto}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
