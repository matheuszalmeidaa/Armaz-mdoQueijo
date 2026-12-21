"use client";

// Chegada de mercadoria, feita para o leitor de código de barras:
// bipa o produto → diz quanto fica em cada loja → Enter → bipa o próximo.
// Também dá para buscar pelo nome ou ler com a câmera do celular. Cada produto
// só aparece em "Recebido agora" depois que o servidor confirma a gravação.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  salvarProduto,
  salvarProdutoComCfg,
  useCatalogo,
  useCfgMapa,
} from "@/lib/catalogo-store";
import { registrarChegadaConfirmada, useEstoque } from "@/lib/estoque-store";
import { useLojas } from "@/lib/lojas-store";
import { bateNome, type Produto, type Variante } from "@/lib/catalogo";
import { acharPorCodigo, limparCodigo, nomeDoAchado, pareceCodigo } from "@/lib/codigo-barras";
import { useLeitorDeMao } from "@/lib/leitor-de-mao";
import { LeitorCodigo } from "@/components/LeitorCodigo";
import { ModalVincular } from "@/components/ModalVincularCodigo";
import { ProdutoImagem } from "@/components/ProdutoImagem";

const num = (v: string) => Math.max(0, Number(String(v).replace(",", ".")) || 0);
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/\.?0+$/, "").replace(".", ","));
const SEM_LOJA = "";

// Um bloco = uma validade, com a quantidade de cada loja.
type Bloco = { validade: string; lote: string; qtd: Record<string, string> };
const blocoVazio = (): Bloco => ({ validade: "", lote: "", qtd: {} });

type Recebido = {
  id: number;
  nome: string;
  un: string;
  partes: { loja: string; qtd: number }[];
  hora: string;
};

export default function ChegadaMercadoria() {
  const catalogo = useCatalogo();
  const cfgMapa = useCfgMapa();
  const estoque = useEstoque();
  const { lojas } = useLojas();

  const [busca, setBusca] = useState("");
  const [produtoId, setProdutoId] = useState("");
  const [blocos, setBlocos] = useState<Bloco[]>([blocoVazio()]);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [recebidos, setRecebidos] = useState<Recebido[]>([]);
  const [leitorAberto, setLeitorAberto] = useState(false);
  const [codigoNovo, setCodigoNovo] = useState<string | null>(null);

  const campoBusca = useRef<HTMLInputElement>(null);
  const primeiraQtd = useRef<HTMLInputElement>(null);

  // Colunas de quantidade: uma por loja (ou uma só, sem lojas cadastradas).
  const destinos = useMemo(
    () => (lojas.length ? lojas.map((l) => ({ id: l.id, nome: l.nome })) : [{ id: SEM_LOJA, nome: "Quantidade" }]),
    [lojas]
  );
  const produto = catalogo.find((p) => p.id === produtoId);
  const un = produto?.tipo === "peso" ? "kg" : "un";
  const total = blocos.reduce((s, b) => s + destinos.reduce((t, d) => t + num(b.qtd[d.id] ?? ""), 0), 0);

  // Quanto o sistema tem hoje deste produto em cada loja.
  const noSistema = (loja: string) =>
    estoque.lotes
      .filter((l) => l.produtoId === produtoId && (l.lojaId ?? "") === loja)
      .reduce((s, l) => s + l.qtd - l.usado, 0);

  const achados = useMemo(() => {
    const q = busca.trim();
    if (q.length < 2 || pareceCodigo(q)) return [];
    return catalogo.filter((p) => bateNome(p.nome, q)).slice(0, 8);
  }, [busca, catalogo]);

  // Produto escolhido: o cursor cai na quantidade da primeira loja.
  useEffect(() => {
    if (produtoId) primeiraQtd.current?.focus();
  }, [produtoId]);

  function escolher(p: Produto, nota?: string) {
    setProdutoId(p.id);
    setBlocos([blocoVazio()]);
    setBusca("");
    setAviso(nota ? { ok: true, texto: nota } : null);
  }

  function limpar() {
    setProdutoId("");
    setBlocos([blocoVazio()]);
    campoBusca.current?.focus();
  }

  // Grava o que está na tela. Devolve true se gravou.
  async function registrar(): Promise<boolean> {
    if (!produto || total <= 0 || salvando) return false;
    setSalvando(true);
    const entradas = blocos.flatMap((b) =>
      destinos
        .map((d) => ({
          lojaId: d.id || undefined,
          qtd: num(b.qtd[d.id] ?? ""),
          validade: b.validade || undefined,
          codigo: b.lote.trim() || undefined,
        }))
        .filter((e) => e.qtd > 0)
    );
    const r = await registrarChegadaConfirmada(produto.id, entradas);
    setSalvando(false);
    if (!r.ok) {
      setAviso({ ok: false, texto: r.erro });
      return false;
    }
    const partes = destinos
      .map((d) => ({ loja: d.nome, qtd: blocos.reduce((s, b) => s + num(b.qtd[d.id] ?? ""), 0) }))
      .filter((x) => x.qtd > 0);
    setRecebidos((lista) => [
      {
        id: Date.now(),
        nome: produto.nome,
        un,
        partes,
        hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      },
      ...lista,
    ]);
    setAviso({ ok: true, texto: `Registrado: ${produto.nome} — ${fmt(total)} ${un}.` });
    limpar();
    return true;
  }

  // Um código chegou (leitor de mão, câmera ou digitado).
  async function aoLerCodigo(bruto: string) {
    const codigo = limparCodigo(bruto);
    if (!codigo || salvando) return;
    setLeitorAberto(false);
    const achado = acharPorCodigo(codigo, catalogo, cfgMapa);
    if (achado && achado.produto.id === produtoId) {
      primeiraQtd.current?.focus(); // bipou o mesmo produto de novo
      return;
    }
    // Havia um produto com quantidade na tela: grava antes de trocar.
    if (produtoId && total > 0 && !(await registrar())) return;
    if (!achado) {
      setCodigoNovo(codigo);
      return;
    }
    escolher(achado.produto, achado.variante ? `Lido: ${nomeDoAchado(achado)}` : undefined);
  }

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
      setAviso({
        ok: false,
        texto: /perfil/i.test(r.erro ?? "")
          ? "Só o administrador liga um código novo a um produto. Busque o produto pelo nome e avise o administrador."
          : `Não foi possível gravar o código: ${r.erro ?? "tente de novo"}`,
      });
      return;
    }
    escolher(p, `Código ${codigo} gravado em ${v ? `${p.nome} — ${v.nome}` : p.nome}.`);
  }

  // Leitor de mão: funciona com o cursor em qualquer lugar da tela.
  useLeitorDeMao(aoLerCodigo, !codigoNovo);

  const mudarBloco = (i: number, patch: Partial<Bloco>) =>
    setBlocos((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const mudarQtd = (i: number, loja: string, valor: string) =>
    setBlocos((bs) => bs.map((b, j) => (j === i ? { ...b, qtd: { ...b.qtd, [loja]: valor } } : b)));

  return (
    <div className="mx-auto max-w-[46rem] space-y-lg pb-xl" data-chegada>
      <div className="flex items-start gap-sm">
        <Link
          href="/admin/estoque"
          aria-label="Voltar ao estoque"
          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary hover:bg-surface-container active:scale-95"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">Chegada de mercadoria</h1>
          <p className="text-body-md text-on-surface-variant">
            Bipe o produto, diga quanto fica em cada loja e aperte Enter. O leitor funciona com o
            cursor em qualquer lugar da tela.
          </p>
        </div>
      </div>

      {catalogo.length === 0 ? (
        <div className="rounded-xl border border-outline-variant/40 bg-cream-surface p-lg text-center">
          <p className="text-body-md text-on-surface-variant">
            Cadastre um produto primeiro em{" "}
            <Link href="/admin/produtos/novo" className="text-primary underline">
              Produtos → Novo produto
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          {/* 1. Qual produto chegou */}
          <section className="space-y-sm rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
            <div className="flex gap-2">
              <div className="relative flex-grow">
                <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant">
                  barcode_scanner
                </span>
                <input
                  ref={campoBusca}
                  autoFocus
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (pareceCodigo(busca)) {
                      void aoLerCodigo(busca);
                      setBusca("");
                    } else if (achados.length === 1) escolher(achados[0]);
                  }}
                  placeholder="Bipe o código ou busque pelo nome"
                  aria-label="Bipar o código ou buscar o produto pelo nome"
                  className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-3 pl-10 text-body-lg outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => setLeitorAberto(true)}
                className="flex shrink-0 items-center gap-1 rounded-xl border border-outline-variant px-3 text-label-md text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                <span className="hidden sm:inline">Câmera</span>
              </button>
            </div>

            {achados.length > 0 && (
              <ul className="overflow-hidden rounded-xl border border-outline-variant/50">
                {achados.map((p) => (
                  <li key={p.id} className="border-b border-outline-variant/30 last:border-0">
                    <button
                      type="button"
                      onClick={() => escolher(p)}
                      className="flex w-full items-center justify-between gap-sm px-md py-2.5 text-left text-body-md text-on-surface hover:bg-surface-container"
                    >
                      <span>{p.nome}</span>
                      <span className="shrink-0 text-label-sm text-on-surface-variant">{p.categoria}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {busca.trim().length >= 2 && !pareceCodigo(busca) && achados.length === 0 && (
              <p className="px-1 text-label-md text-on-surface-variant">Nenhum produto com esse nome.</p>
            )}

            {aviso && (
              <p
                role={aviso.ok ? "status" : "alert"}
                className={`flex items-start gap-2 rounded-lg px-md py-2 text-label-md ${
                  aviso.ok ? "bg-tertiary-container/40 text-tertiary" : "bg-error-container/50 text-on-error-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{aviso.ok ? "check_circle" : "error"}</span>
                {aviso.texto}
              </p>
            )}
          </section>

          {/* 2. Quanto chegou, por loja */}
          {produto && (
            <section
              data-produto-chegando
              className="space-y-md rounded-2xl border-2 border-primary/50 bg-surface-container-lowest p-md"
            >
              <div className="flex items-center gap-md">
                <ProdutoImagem
                  src={produto.img}
                  alt=""
                  icone={produto.icone}
                  iconSize={28}
                  className="h-16 w-16 shrink-0 overflow-hidden rounded-lg object-cover"
                />
                <div className="min-w-0 flex-grow">
                  <p className="text-body-lg font-semibold leading-snug text-on-surface">{produto.nome}</p>
                  <p className="text-caption text-on-surface-variant">
                    {produto.categoria}
                    {produto.codigoBarras ? ` · Código ${produto.codigoBarras}` : " · sem código de barras"}
                  </p>
                  <p className="text-caption text-on-surface-variant">
                    No sistema: {destinos.map((d) => `${d.id ? d.nome : "total"} ${fmt(noSistema(d.id))}`).join(" · ")} {un}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={limpar}
                  className="shrink-0 rounded-full border border-outline-variant px-3 py-1.5 text-label-sm text-on-surface"
                >
                  Trocar
                </button>
              </div>

              <form
                className="space-y-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  void registrar();
                }}
              >
                {blocos.map((b, i) => (
                  <div key={i} className="space-y-sm rounded-xl bg-surface-container-low p-sm">
                    <div className="flex flex-wrap gap-sm">
                      {destinos.map((d, k) => (
                        <label key={d.id} className="min-w-[7.5rem] flex-1 text-label-md text-on-surface">
                          {d.nome}
                          <span className="mt-1 flex items-center gap-1">
                            <input
                              ref={i === 0 && k === 0 ? primeiraQtd : undefined}
                              value={b.qtd[d.id] ?? ""}
                              onChange={(e) => mudarQtd(i, d.id, e.target.value.replace(/[^0-9.,]/g, ""))}
                              inputMode="decimal"
                              placeholder="0"
                              aria-label={`Quantidade para ${d.nome}${blocos.length > 1 ? `, validade ${i + 1}` : ""}`}
                              className="h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-center text-[20px] font-semibold outline-none focus:border-primary"
                            />
                            <span className="text-label-sm text-on-surface-variant">{un}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-end gap-sm">
                      <label className="text-label-sm text-on-surface-variant">
                        Validade (se tiver)
                        <input
                          type="date"
                          value={b.validade}
                          onChange={(e) => mudarBloco(i, { validade: e.target.value })}
                          className="mt-1 block rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-2 text-body-md text-on-surface outline-none focus:border-primary"
                        />
                      </label>
                      <label className="min-w-[8rem] flex-1 text-label-sm text-on-surface-variant">
                        Lote (opcional)
                        <input
                          value={b.lote}
                          onChange={(e) => mudarBloco(i, { lote: e.target.value })}
                          placeholder="número do lote"
                          className="mt-1 block w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-2 text-body-md text-on-surface outline-none focus:border-primary"
                        />
                      </label>
                      {blocos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBlocos((bs) => bs.filter((_, j) => j !== i))}
                          className="rounded-lg px-2 py-2 text-label-sm text-danger-red"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setBlocos((bs) => [...bs, blocoVazio()])}
                  className="flex items-center gap-1 text-label-md text-secondary"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  Chegou com outra validade também
                </button>

                <button
                  type="submit"
                  disabled={total <= 0 || salvando}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-lg py-3.5 text-body-lg font-semibold text-on-primary shadow-lg active:scale-[0.99] disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[22px]">inventory</span>
                  {salvando
                    ? "Registrando…"
                    : total > 0
                      ? `Registrar ${fmt(total)} ${un} (Enter)`
                      : "Digite a quantidade"}
                </button>
                <p className="text-center text-label-sm text-on-surface-variant">
                  Bipar o próximo produto também registra este.
                </p>
              </form>
            </section>
          )}

          {/* 3. O que já entrou nesta sessão */}
          {recebidos.length > 0 && (
            <section aria-label="Recebido agora" data-recebidos>
              <h2 className="mb-sm font-headline-md text-headline-md text-on-surface">
                Recebido agora ({recebidos.length})
              </h2>
              <ul className="space-y-2">
                {recebidos.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-start justify-between gap-sm rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-md py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-body-md text-on-surface">{r.nome}</p>
                      <p className="text-label-sm text-on-surface-variant">
                        {r.partes.map((x) => `${x.loja === "Quantidade" ? "" : `${x.loja}: `}${fmt(x.qtd)} ${r.un}`).join(" · ")}
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-label-sm text-tertiary">
                      <span className="material-symbols-outlined text-[16px]">check_circle</span>
                      {r.hora}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-sm text-label-sm text-on-surface-variant">
                Lançou errado? Em{" "}
                <Link href="/admin/estoque" className="text-primary underline underline-offset-2">
                  Estoque
                </Link>{" "}
                dá para abrir o produto e corrigir ou apagar o lote.
              </p>
            </section>
          )}
        </>
      )}

      {leitorAberto && (
        <LeitorCodigo
          titulo="Ler o código do produto que chegou"
          onLer={(c) => void aoLerCodigo(c)}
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
    </div>
  );
}
