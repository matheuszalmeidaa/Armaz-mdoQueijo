"use client";

// Organizar catálogo: uma tela só para refinar e segmentar os produtos.
// Edição rápida (nome, categoria, preço), marcações (Catálogo de Natal + selo,
// novidade, esgotado, oculto), pendências de cadastro e ações em lote.
// Nada é gravado até "Salvar alterações" — e só os produtos alterados são
// enviados (os demais ficam intocados).

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { bateNome, type Produto, type ProdutoCfg } from "@/lib/catalogo";
import { importarProdutos, useCatalogo, useCfgMapa } from "@/lib/catalogo-store";
import { atualizarConfig, useConfig } from "@/lib/config-store";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { BolinhaIcone, SeloNatal } from "@/components/Natal";
import { EPOCAS, MAX_SELO_NATAL, epocaDe, limparSeloNatal, type TemaEpoca } from "@/lib/natal";
import { confirmar } from "@/components/Dialogo";

type Rascunho = {
  nome?: string;
  categoria?: string;
  preco?: string;
  natal?: boolean;
  seloNatal?: string;
  novidade?: boolean;
  esgotado?: boolean;
  oculto?: boolean;
};
type Segmento = "todos" | "natal" | "novidade" | "esgotado" | "oculto" | "pendencia" | "alterado";

const num = (v: string) => Number(String(v).replace(/\./g, "").replace(",", ".")) || 0;
const chave = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const POR_PAGINA = 40;

// Pendências de cadastro: o que vale a pena conferir em cada produto.
function pendenciasDe(p: Produto, nomesRepetidos: Set<string>, categorias: string[]): string[] {
  const r: string[] = [];
  const nome = p.nome ?? "";
  const letras = nome.replace(/\d+[\d.,]*\s*(g|kg|ml|l|un|unid)\b/gi, "").replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letras.length >= 6 && letras === letras.toUpperCase()) r.push("nome todo em maiúsculas");
  if (/\s[.,;:]|[a-zà-ÿ]\.[a-zà-ÿ]|,,|\.\.|^[a-zà-ÿ][A-ZÀ-Ý]|\s[a-zà-ÿ]\s\d/.test(nome))
    r.push("letra ou pontuação sobrando no nome");
  if (/\b0,\d{3}\s*g\b/i.test(nome)) r.push("peso escrito como 0,300g");
  if (/(^|\s)([A-Za-zÀ-ÿ]{3,})\s+\2(\s|$)/i.test(nome)) r.push("palavra repetida no nome");
  if (nomesRepetidos.has(chave(nome))) r.push("mesmo nome de outro produto");
  const d = (p.descricao ?? "").trim();
  if (!d) r.push("sem descrição");
  else if (d.length < 12) r.push("descrição muito curta");
  if (!p.img) r.push("sem foto");
  if (p.tipo === "unidade" && !(p.preco > 0)) r.push("sem preço");
  if (!categorias.includes(p.categoria)) r.push("categoria fora da lista");
  return r;
}

export default function OrganizarCatalogo() {
  const catalogo = useCatalogo();
  const cfgMapa = useCfgMapa();
  const cfgLoja = useConfig();
  const [rascunhos, setRascunhos] = useState<Record<string, Rascunho>>({});
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [segmento, setSegmento] = useState<Segmento>("todos");
  // Tema da lista de destaque: Ano Novo (padrão) ou Natal. Os produtos marcados são os mesmos.
  const epoca = epocaDe(cfgLoja);
  // Com a lista desligada, a coluna e as ações dela só aparecem na aba da época.
  const verNatal = cfgLoja.natalAtivo === true || segmento === "natal";
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  // Linha mexida continua na tela mesmo que a edição a tire do filtro (ex.: apagar o
  // nome com a busca ligada, ou corrigir a pendência dentro de "Com pendência").
  // Trocar de filtro ou salvar solta as linhas.
  const [fixadas, setFixadas] = useState<Set<string>>(new Set());
  const [limite, setLimite] = useState(POR_PAGINA);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const categorias = useMemo(
    () => [...new Set([...(cfgLoja.categorias ?? []), ...catalogo.map((p) => p.categoria)])].filter(Boolean),
    [cfgLoja.categorias, catalogo]
  );

  // Valor atual de cada linha = original + o que foi alterado e ainda não salvo.
  const linhas = useMemo(
    () =>
      catalogo.map((p) => {
        const d = rascunhos[p.id] ?? {};
        return {
          p,
          alterado: Object.keys(d).length > 0,
          nome: d.nome ?? p.nome,
          categoria: d.categoria ?? p.categoria,
          preco: d.preco ?? (p.tipo === "unidade" ? String(p.preco).replace(".", ",") : ""),
          natal: d.natal ?? Boolean(p.natal),
          seloNatal: d.seloNatal ?? p.seloNatal ?? "",
          novidade: d.novidade ?? Boolean(p.novidade),
          esgotado: d.esgotado ?? Boolean(p.esgotado),
          oculto: d.oculto ?? Boolean(cfgMapa[p.id]?.oculto),
        };
      }),
    [catalogo, rascunhos, cfgMapa]
  );

  const nomesRepetidos = useMemo(() => {
    const vistos = new Map<string, number>();
    for (const l of linhas) vistos.set(chave(l.nome), (vistos.get(chave(l.nome)) ?? 0) + 1);
    return new Set([...vistos].filter(([, n]) => n > 1).map(([k]) => k));
  }, [linhas]);

  const comPendencias = useMemo(
    () =>
      linhas.map((l) => ({
        ...l,
        pendencias: pendenciasDe(
          { ...l.p, nome: l.nome, categoria: l.categoria } as Produto,
          nomesRepetidos,
          categorias
        ),
      })),
    [linhas, nomesRepetidos, categorias]
  );

  const contagem = {
    todos: comPendencias.length,
    natal: comPendencias.filter((l) => l.natal).length,
    novidade: comPendencias.filter((l) => l.novidade).length,
    esgotado: comPendencias.filter((l) => l.esgotado).length,
    oculto: comPendencias.filter((l) => l.oculto).length,
    pendencia: comPendencias.filter((l) => l.pendencias.length > 0).length,
    alterado: comPendencias.filter((l) => l.alterado).length,
  };

  const filtradas = comPendencias.filter((l) => {
    if (fixadas.has(l.p.id)) return true;
    if (busca.trim() && !bateNome(l.nome, busca)) return false;
    if (categoria && l.categoria !== categoria && !(l.p.categoriasExtras ?? []).includes(categoria))
      return false;
    if (segmento === "natal") return l.natal;
    if (segmento === "novidade") return l.novidade;
    if (segmento === "esgotado") return l.esgotado;
    if (segmento === "oculto") return l.oculto;
    if (segmento === "pendencia") return l.pendencias.length > 0;
    if (segmento === "alterado") return l.alterado;
    return true;
  });
  const visiveis = filtradas.slice(0, limite);

  // Sair com alteração pendente: o navegador pergunta antes.
  useEffect(() => {
    if (contagem.alterado === 0) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [contagem.alterado]);

  // Guarda só o que difere do original (voltar ao valor original desfaz).
  function alterar(id: string, patch: Rascunho, fixar = true) {
    const p = catalogo.find((x) => x.id === id);
    if (!p) return;
    setAviso(null);
    if (fixar) setFixadas((antes) => (antes.has(id) ? antes : new Set(antes).add(id)));
    setRascunhos((antes) => {
      const d: Rascunho = { ...(antes[id] ?? {}), ...patch };
      const original: Required<Rascunho> = {
        nome: p.nome,
        categoria: p.categoria,
        preco: p.tipo === "unidade" ? String(p.preco).replace(".", ",") : "",
        natal: Boolean(p.natal),
        seloNatal: p.seloNatal ?? "",
        novidade: Boolean(p.novidade),
        esgotado: Boolean(p.esgotado),
        oculto: Boolean(cfgMapa[id]?.oculto),
      };
      for (const k of Object.keys(d) as (keyof Rascunho)[]) {
        const igual =
          k === "preco" ? num(String(d[k])) === num(original.preco) : d[k] === original[k];
        if (igual) delete d[k];
      }
      const depois = { ...antes };
      if (Object.keys(d).length) depois[id] = d;
      else delete depois[id];
      return depois;
    });
  }

  function emLote(patch: Rascunho) {
    // Só fixa o que já está na tela: seleção feita em outro filtro não aparece aqui.
    const naTela = new Set(filtradas.map((l) => l.p.id));
    for (const id of selecionados) alterar(id, patch, naTela.has(id));
  }

  const invalidos = comPendencias.filter(
    (l) => l.alterado && (!l.nome.trim() || (l.p.tipo === "unidade" && !(num(l.preco) > 0)))
  );

  async function salvar() {
    if (salvando || contagem.alterado === 0 || invalidos.length) return;
    setSalvando(true);
    const itens: { produto: Produto; cfg?: ProdutoCfg }[] = [];
    for (const l of comPendencias) {
      const d = rascunhos[l.p.id];
      if (!d) continue;
      const base = {
        ...l.p,
        nome: l.nome.trim(),
        categoria: l.categoria,
        categoriasExtras: l.p.categoriasExtras?.filter((c) => c !== l.categoria),
        natal: l.natal || undefined,
        seloNatal: l.natal ? limparSeloNatal(l.seloNatal) || undefined : undefined,
        novidade: l.novidade || undefined,
        esgotado: l.esgotado || undefined,
      };
      const produto = (
        l.p.tipo === "unidade" ? { ...base, preco: num(l.preco) } : base
      ) as Produto;
      const cfg =
        d.oculto !== undefined
          ? { ...(cfgMapa[l.p.id] ?? {}), oculto: l.oculto || undefined }
          : undefined;
      itens.push({ produto, cfg });
    }
    const r = await importarProdutos(itens);
    setSalvando(false);
    if (r.ok) {
      setRascunhos({});
      setSelecionados(new Set());
      setFixadas(new Set());
      setAviso({
        ok: true,
        texto: `${itens.length} ${itens.length === 1 ? "produto salvo" : "produtos salvos"}.`,
      });
    } else {
      setAviso({ ok: false, texto: `Não foi possível salvar: ${r.erro ?? "tente de novo"}.` });
    }
  }

  const SEGMENTOS: { id: Segmento; rotulo: string }[] = [
    { id: "todos", rotulo: "Todos" },
    { id: "natal", rotulo: epoca.titulo },
    { id: "novidade", rotulo: "Novidades" },
    { id: "esgotado", rotulo: "Esgotados" },
    { id: "oculto", rotulo: "Ocultos" },
    { id: "pendencia", rotulo: "Com pendência" },
  ];
  const todosMarcados = visiveis.length > 0 && visiveis.every((l) => selecionados.has(l.p.id));

  return (
    <div className="space-y-md pb-28">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">Organizar catálogo</h1>
          <p className="mt-1 max-w-[60ch] text-body-md text-on-surface-variant">
            Refine os produtos em um lugar só: nome, categoria, preço e marcações. Nada muda na
            loja até você tocar em <strong>Salvar alterações</strong>.
          </p>
        </div>
        <Link
          href="/admin/produtos/novo"
          className="flex items-center gap-1 rounded-lg bg-primary px-md py-2.5 text-label-md text-on-primary shadow active:scale-[0.98]"
        >
          <span className="material-symbols-outlined text-[20px]">add</span>
          Novo produto
        </Link>
      </div>

      {/* Segmentos */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Segmentos do catálogo">
        {SEGMENTOS.map((sg) => (
          <button
            key={sg.id}
            role="tab"
            aria-selected={segmento === sg.id}
            onClick={() => {
              setSegmento(sg.id);
              setLimite(POR_PAGINA);
              setFixadas(new Set());
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-label-md ${
              segmento === sg.id
                ? sg.id === "natal"
                  ? epoca.id === "natal"
                    ? "border-[#b3261e] bg-[#b3261e] text-white"
                    : "border-[#14203f] bg-[#14203f] text-[#f7dc92]"
                  : "border-primary bg-primary text-on-primary"
                : sg.id === "natal"
                  ? "border-[#e2b74e] bg-[#fff6dc] text-[#7a3d06]"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface"
            }`}
          >
            {sg.id === "natal" && <BolinhaIcone cor={segmento === "natal" ? "#f3c94f" : epoca.id === "natal" ? "#c8322b" : "#b8860b"} />}
            {sg.rotulo}
            <span className="num opacity-70">{contagem[sg.id]}</span>
          </button>
        ))}
      </div>

      {/* Lista de destaque da época: tema (Ano Novo ou Natal) e ligada/desligada na loja */}
      {segmento === "natal" && (
        <div data-natal-chave={cfgLoja.natalAtivo ? "ligado" : "desligado"} data-epoca={epoca.id} className="flex flex-wrap items-start gap-3 rounded-2xl border border-[#e2b74e] bg-[#fff6dc] p-4 text-[#5c2f05]">
          <BolinhaIcone cor={epoca.id === "natal" ? "#c8322b" : "#b8860b"} />
          <div className="min-w-[14rem] flex-1">
            <p className="text-title-md font-semibold">{epoca.titulo} {cfgLoja.natalAtivo ? "ligado" : "desligado"} na loja</p>
            <p className="text-body-md">
              {cfgLoja.natalAtivo
                ? `Os produtos marcados aparecem na seção de ${epoca.nome}, com selo e card enfeitado.`
                : `A loja não mostra nada de ${epoca.nome}. Os produtos marcados ficam guardados aqui.`}
            </p>
            <div role="group" aria-label="Tema da lista" className="mt-2 flex w-fit rounded-lg border border-[#e2b74e] bg-white/60 p-0.5">
              {(Object.keys(EPOCAS) as TemaEpoca[]).map((t) => (
                <button
                  key={t}
                  data-epoca-tema={t}
                  aria-pressed={epoca.id === t}
                  onClick={() => atualizarConfig(() => ({ temaEpoca: t }))}
                  className={`rounded-md px-3 py-1 text-label-md ${epoca.id === t ? "bg-[#5c2f05] font-semibold text-white" : "text-[#5c2f05]"}`}
                >
                  {EPOCAS[t].nome}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => atualizarConfig((c) => ({ natalAtivo: !c.natalAtivo }))}
            role="switch"
            aria-checked={cfgLoja.natalAtivo === true}
            aria-label={`${epoca.titulo} na loja`}
            className={`relative mt-1 h-7 w-12 flex-shrink-0 rounded-full transition-colors ${cfgLoja.natalAtivo ? "bg-[#1f7a4d]" : "bg-[#d9c9a3]"}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${cfgLoja.natalAtivo ? "left-[1.375rem]" : "left-0.5"}`} />
          </button>
        </div>
      )}

      {/* Busca e categoria */}
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-[14rem] flex-1 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 focus-within:border-primary">
          <span className="material-symbols-outlined text-on-surface-variant">search</span>
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setLimite(POR_PAGINA);
              setFixadas(new Set());
            }}
            placeholder="Buscar produto pelo nome"
            aria-label="Buscar produto pelo nome"
            className="w-full bg-transparent text-body-md outline-none"
          />
        </label>
        <select
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value);
            setLimite(POR_PAGINA);
            setFixadas(new Set());
          }}
          aria-label="Filtrar por categoria"
          className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md outline-none"
        >
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Ações em lote */}
      {selecionados.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-label-md">
          <span className="font-semibold">{selecionados.size} selecionado(s):</span>
          {verNatal && (
            <>
              <button onClick={() => emLote({ natal: true })} className="rounded-full border border-[#e2b74e] bg-[#fff6dc] px-3 py-1 text-[#7a3d06]">
                Colocar no {epoca.nome}
              </button>
              <button onClick={() => emLote({ natal: false })} className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1">
                Tirar do {epoca.nome}
              </button>
            </>
          )}
          <button onClick={() => emLote({ esgotado: true })} className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1">
            Marcar esgotado
          </button>
          <button onClick={() => emLote({ esgotado: false })} className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1">
            Marcar disponível
          </button>
          <button onClick={() => emLote({ oculto: true })} className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1">
            Ocultar
          </button>
          <button onClick={() => emLote({ oculto: false })} className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1">
            Mostrar
          </button>
          <select
            value=""
            onChange={(e) => e.target.value && emLote({ categoria: e.target.value })}
            aria-label="Mover selecionados para a categoria"
            className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1"
          >
            <option value="">Mover para…</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button onClick={() => setSelecionados(new Set())} className="ml-auto text-on-surface-variant underline">
            Limpar seleção
          </button>
        </div>
      )}

      {/* Tabela */}
      <div className="overflow-x-auto rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-card">
        <table className="w-full min-w-[64rem] table-fixed text-left">
          <colgroup>
            <col className="w-10" />
            <col />
            <col className="w-[13rem]" />
            <col className="w-[6.75rem]" />
            <col className="w-[12rem]" />
            <col className="w-[4.75rem]" />
            <col className="w-[4.75rem]" />
            <col className="w-[4.25rem]" />
            <col className="w-10" />
          </colgroup>
          <thead>
            <tr className="border-b border-outline-variant/40 text-label-sm uppercase tracking-wide text-on-surface-variant">
              <th className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={todosMarcados}
                  onChange={(e) => {
                    const novo = new Set(selecionados);
                    for (const l of visiveis) e.target.checked ? novo.add(l.p.id) : novo.delete(l.p.id);
                    setSelecionados(novo);
                  }}
                  aria-label="Selecionar todos os produtos da lista"
                  className="h-4 w-4"
                />
              </th>
              <th className="px-2 py-2.5 font-medium">Produto</th>
              <th className="px-2 py-2.5 font-medium">Categoria</th>
              <th className="px-2 py-2.5 font-medium">Preço</th>
              {verNatal && <th className="px-2 py-2.5 font-medium">{epoca.titulo}</th>}
              <th className="px-2 py-2.5 text-center font-medium">Novidade</th>
              <th className="px-2 py-2.5 text-center font-medium">Esgotado</th>
              <th className="px-2 py-2.5 text-center font-medium">Oculto</th>
              <th className="px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/30">
            {visiveis.map((l) => (
              <tr
                key={l.p.id}
                data-id={l.p.id}
                className={`align-top text-body-md ${l.alterado ? "bg-[#fffbea]" : ""}`}
              >
                <td className="px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={selecionados.has(l.p.id)}
                    onChange={(e) => {
                      const novo = new Set(selecionados);
                      e.target.checked ? novo.add(l.p.id) : novo.delete(l.p.id);
                      setSelecionados(novo);
                    }}
                    aria-label={`Selecionar ${l.nome}`}
                    className="mt-2 h-4 w-4"
                  />
                </td>
                <td className="px-2 py-2.5">
                  <div className="flex items-start gap-2.5">
                    <ProdutoImagem
                      src={l.p.img}
                      alt=""
                      icone={l.p.icone}
                      className="h-11 w-11 flex-shrink-0 rounded-lg"
                      iconSize={20}
                    />
                    <div className="min-w-0 flex-1">
                      <textarea
                        value={l.nome}
                        onChange={(e) => alterar(l.p.id, { nome: e.target.value.replace(/\s*\n\s*/g, " ") })}
                        aria-label="Nome"
                        rows={Math.min(4, Math.max(1, Math.ceil(l.nome.length / 20)))}
                        className={`block w-full resize-none rounded-md border bg-transparent px-2 py-1.5 leading-snug outline-none [field-sizing:content] focus:border-primary ${
                          l.nome.trim() ? "border-transparent hover:border-outline-variant" : "border-danger-red"
                        }`}
                      />
                      {l.pendencias.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1 px-2">
                          {l.pendencias.map((t) => (
                            <span key={t} className="rounded-full bg-warning-amber/25 px-2 py-0.5 text-[11px] text-on-surface">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-2 py-2.5">
                  <select
                    value={l.categoria}
                    onChange={(e) => alterar(l.p.id, { categoria: e.target.value })}
                    aria-label="Categoria"
                    className="w-full truncate rounded-md border border-transparent bg-transparent px-1.5 py-1.5 outline-none hover:border-outline-variant focus:border-primary"
                  >
                    {!categorias.includes(l.categoria) && <option value={l.categoria}>{l.categoria}</option>}
                    {categorias.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-2.5">
                  {l.p.tipo === "unidade" ? (
                    <label className={`flex w-full items-center gap-1 rounded-md border px-2 py-1.5 focus-within:border-primary ${
                      num(l.preco) > 0 ? "border-transparent hover:border-outline-variant" : "border-danger-red"
                    }`}>
                      <span className="text-label-sm text-on-surface-variant">R$</span>
                      <input
                        value={l.preco}
                        onChange={(e) => alterar(l.p.id, { preco: e.target.value })}
                        inputMode="decimal"
                        aria-label="Preço"
                        className="num w-full bg-transparent outline-none"
                      />
                    </label>
                  ) : (
                    <span className="px-2 text-label-sm text-on-surface-variant">por peso</span>
                  )}
                </td>
                {verNatal && (
                <td className="px-2 py-2.5">
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={l.natal}
                      aria-label={`No ${epoca.titulo}`}
                      onClick={() => alterar(l.p.id, { natal: !l.natal })}
                      className={`flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-label-sm ${
                        l.natal
                          ? "border-[#5c2f05] bg-[#5c2f05] font-semibold text-white"
                          : "border-outline-variant text-on-surface-variant hover:border-[#e2b74e]"
                      }`}
                    >
                      <BolinhaIcone cor={l.natal ? "#f3c94f" : "#c9c1b6"} className="h-3.5 w-3.5" />
                      {l.natal ? `No ${epoca.nome}` : "Fora"}
                    </button>
                    {l.natal && (
                      <>
                        <input
                          value={l.seloNatal}
                          onChange={(e) => alterar(l.p.id, { seloNatal: e.target.value.slice(0, MAX_SELO_NATAL) })}
                          list="selos-natal"
                          placeholder="Selo (opcional)"
                          aria-label={`Selo de ${epoca.nome}`}
                          className="w-full rounded-md border border-outline-variant bg-transparent px-2 py-1 text-label-sm outline-none focus:border-primary"
                        />
                        <SeloNatal texto={l.seloNatal} className="w-fit max-w-full" />
                      </>
                    )}
                  </div>
                </td>
                )}
                {(["novidade", "esgotado", "oculto"] as const).map((campo) => (
                  <td key={campo} className="px-2 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={l[campo]}
                      onChange={(e) => alterar(l.p.id, { [campo]: e.target.checked })}
                      aria-label={campo === "novidade" ? "Novidade" : campo === "esgotado" ? "Esgotado" : "Oculto"}
                      className="mt-2 h-4 w-4"
                    />
                  </td>
                ))}
                <td className="px-2 py-2.5 text-right">
                  <Link
                    href={`/admin/produtos/${encodeURIComponent(l.p.id)}/editar`}
                    title="Abrir o cadastro completo"
                    className="material-symbols-outlined mt-1 text-[20px] text-on-surface-variant hover:text-primary"
                  >
                    edit
                  </Link>
                </td>
              </tr>
            ))}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={verNatal ? 9 : 8} className="px-md py-xl text-center text-body-md text-on-surface-variant">
                  {catalogo.length === 0
                    ? "Ainda não há produtos no banco. Use Produtos → Importar para trazer o catálogo."
                    : "Nenhum produto neste filtro."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <datalist id="selos-natal">
          {epoca.selos.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </div>

      {filtradas.length > visiveis.length && (
        <button
          onClick={() => setLimite((n) => n + POR_PAGINA)}
          className="mx-auto block rounded-full border border-outline-variant px-lg py-2 text-label-md text-on-surface"
        >
          Mostrar mais {Math.min(POR_PAGINA, filtradas.length - visiveis.length)} de{" "}
          {filtradas.length - visiveis.length}
        </button>
      )}

      {/* Barra de salvar */}
      {(contagem.alterado > 0 || aviso) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant bg-surface-container-lowest/95 px-md py-3 backdrop-blur lg:left-[17rem]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
            {aviso && (
              <span role="status" className={`text-label-md font-semibold ${aviso.ok ? "text-tertiary" : "text-danger-red"}`}>
                {aviso.texto}
              </span>
            )}
            {contagem.alterado > 0 && (
              <>
                <button
                  onClick={() => {
                    setSegmento("alterado");
                    setBusca("");
                    setCategoria("");
                    setLimite(POR_PAGINA);
                    setFixadas(new Set());
                  }}
                  className="text-label-md text-on-surface underline"
                >
                  {contagem.alterado} {contagem.alterado === 1 ? "produto alterado" : "produtos alterados"}
                </button>
                {invalidos.length > 0 && (
                  <span role="alert" className="text-label-md font-semibold text-danger-red">
                    Corrija nome ou preço em branco para salvar.
                  </span>
                )}
                <button
                  onClick={async () => {
                    const n = contagem.alterado;
                    const ok = await confirmar({
                      titulo: "Descartar alterações?",
                      mensagem: `${n} ${n === 1 ? "produto volta" : "produtos voltam"} a ficar como está na loja. O que você mudou aqui e ainda não salvou se perde.`,
                      okLabel: "Descartar",
                      cancelLabel: "Continuar editando",
                      perigo: true,
                    });
                    if (!ok) return;
                    setRascunhos({});
                    setFixadas(new Set());
                    setAviso(null);
                  }}
                  className="ml-auto rounded-lg border border-outline-variant px-md py-2.5 text-label-md text-on-surface"
                >
                  Descartar
                </button>
                <button
                  onClick={salvar}
                  disabled={salvando || invalidos.length > 0}
                  className="rounded-lg bg-primary px-lg py-2.5 text-label-md font-semibold text-on-primary shadow disabled:opacity-40"
                >
                  {salvando ? "Salvando…" : "Salvar alterações"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
