"use client";

// Lista de produtos do painel: foto, situação (esgotado, oculto, novidade),
// busca por nome e filtro por categoria. No celular vira uma lista de cartões,
// com editar e excluir sempre à vista.

import Link from "next/link";
import { useMemo, useState } from "react";
import { bateNome, brl, type Produto } from "@/lib/catalogo";
import { excluirProduto, useCatalogo, useCfgMapa } from "@/lib/catalogo-store";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { confirmar } from "@/components/Dialogo";

type Situacao = "todos" | "venda" | "esgotado" | "oculto";
const POR_PAGINA = 60;
// Colunas da lista no computador: produto, categoria, venda, preço, ações.
const COLUNAS = "md:grid-cols-[minmax(0,1fr)_15rem_8rem_7.5rem_5.5rem] md:items-center md:gap-md";

const precoDe = (p: Produto) =>
  p.tipo === "peso" ? `${brl(p.faixas?.[0]?.kg ?? 0)}/kg` : brl(p.preco);

function Foto({ p }: { p: Produto }) {
  if (!p.img)
    return (
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-secondary-container to-primary-container/20">
        <span className="material-symbols-outlined text-[20px] text-primary/40">{p.icone}</span>
      </div>
    );
  return <ProdutoImagem src={p.img} alt="" icone={p.icone} className="h-11 w-11 flex-shrink-0 rounded-lg" iconSize={20} />;
}

function Marcas({ esgotado, oculto, novidade }: { esgotado: boolean; oculto: boolean; novidade: boolean }) {
  if (!esgotado && !oculto && !novidade) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {esgotado && (
        <span className="rounded-full bg-danger-red/10 px-2 py-0.5 text-[11px] font-semibold text-danger-red">Esgotado</span>
      )}
      {oculto && (
        <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant">
          Oculto na loja
        </span>
      )}
      {novidade && (
        <span className="rounded-full bg-warning-amber/25 px-2 py-0.5 text-[11px] font-semibold text-secondary">Novidade</span>
      )}
    </span>
  );
}

export default function AdminProdutos() {
  const catalogo = useCatalogo();
  const cfg = useCfgMapa();
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [situacao, setSituacao] = useState<Situacao>("todos");
  const [mostrar, setMostrar] = useState(POR_PAGINA);

  const oculto = (p: Produto) => cfg[p.id]?.oculto === true;
  const categorias = useMemo(() => [...new Set(catalogo.map((p) => p.categoria))].filter(Boolean), [catalogo]);
  const total = {
    todos: catalogo.length,
    venda: catalogo.filter((p) => !p.esgotado && !oculto(p)).length,
    esgotado: catalogo.filter((p) => p.esgotado).length,
    oculto: catalogo.filter(oculto).length,
  };
  const lista = catalogo.filter(
    (p) =>
      (!busca.trim() || bateNome(p.nome, busca)) &&
      (!categoria || p.categoria === categoria) &&
      (situacao === "todos" ||
        (situacao === "venda" && !p.esgotado && !oculto(p)) ||
        (situacao === "esgotado" && p.esgotado === true) ||
        (situacao === "oculto" && oculto(p))),
  );
  const visiveis = lista.slice(0, mostrar);

  const excluir = async (p: Produto) => {
    if (
      await confirmar({
        titulo: "Excluir produto",
        mensagem: `Excluir "${p.nome}" do catálogo? Para só tirar da loja, use "Oculto" em Organizar catálogo.`,
        okLabel: "Excluir",
        perigo: true,
      })
    )
      excluirProduto(p.id);
  };

  const acoes = (p: Produto) => (
    <div className="flex flex-shrink-0 items-center justify-end gap-1">
      <Link
        href={`/admin/produtos/${p.id}/editar`}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-surface-container active:scale-95"
        title="Editar"
        aria-label={`Editar ${p.nome}`}
      >
        <span className="material-symbols-outlined text-[20px]">edit</span>
      </Link>
      <button
        onClick={() => excluir(p)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-danger-red hover:bg-surface-container active:scale-95"
        title="Excluir"
        aria-label={`Excluir ${p.nome}`}
      >
        <span className="material-symbols-outlined text-[20px]">delete</span>
      </button>
    </div>
  );

  const SITUACOES: { id: Situacao; nome: string }[] = [
    { id: "todos", nome: "Todos" },
    { id: "venda", nome: "À venda" },
    { id: "esgotado", nome: "Esgotados" },
    { id: "oculto", nome: "Ocultos" },
  ];

  return (
    <div className="space-y-md" data-produtos>
      <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">Produtos</h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            {total.todos} no catálogo · {total.venda} à venda · {total.esgotado} {total.esgotado === 1 ? "esgotado" : "esgotados"} ·{" "}
            {total.oculto} {total.oculto === 1 ? "oculto" : "ocultos"}
          </p>
        </div>
        <div className="flex flex-wrap gap-sm">
          <Link
            href="/admin/catalogo"
            className="flex items-center gap-1 rounded-lg border border-outline-variant px-md py-2.5 text-label-md text-primary active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[20px]">tune</span>
            Organizar catálogo
          </Link>
          <Link
            href="/admin/produtos/novo"
            className="flex items-center gap-1 rounded-lg bg-primary px-md py-2.5 text-label-md text-on-primary shadow active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[20px]">add</span>
            Novo produto
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-sm sm:flex-row">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3">
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant">search</span>
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setMostrar(POR_PAGINA);
            }}
            placeholder="Buscar produto pelo nome"
            aria-label="Buscar produto pelo nome"
            className="h-11 w-full bg-transparent text-body-md outline-none placeholder:text-on-surface-variant/70"
          />
        </label>
        <select
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value);
            setMostrar(POR_PAGINA);
          }}
          aria-label="Filtrar por categoria"
          className="h-11 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 text-body-md"
        >
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Situação">
        {SITUACOES.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={situacao === s.id}
            onClick={() => {
              setSituacao(s.id);
              setMostrar(POR_PAGINA);
            }}
            className={`rounded-full border px-3 py-1.5 text-label-md ${
              situacao === s.id
                ? "border-primary bg-primary text-on-primary"
                : "border-outline-variant/50 bg-surface-container-lowest text-on-surface"
            }`}
          >
            {s.nome} <span className="opacity-70">{total[s.id]}</span>
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <p className="rounded-xl border border-dashed border-outline-variant/50 bg-surface-container-lowest px-md py-lg text-center text-body-md text-on-surface-variant">
          {catalogo.length === 0 ? "Nenhum produto no catálogo ainda." : "Nenhum produto com esse filtro."}
        </p>
      ) : (
        <>
          {/* Uma linha por produto: cartão no celular, colunas no computador. */}
          <div className="md:overflow-hidden md:rounded-xl md:border md:border-outline-variant/10 md:bg-surface-container-lowest md:shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className={`hidden border-b border-outline-variant/20 px-md py-3 text-label-sm font-medium uppercase tracking-wide text-on-surface-variant md:grid ${COLUNAS}`}>
              <span>Produto</span>
              <span>Categoria</span>
              <span>Venda</span>
              <span className="text-right">Preço</span>
              <span />
            </div>
            <ul className="space-y-2 md:space-y-0 md:divide-y md:divide-outline-variant/20">
              {visiveis.map((p) => (
                <li
                  key={p.id}
                  data-produto={p.id}
                  className={`flex items-center gap-sm rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-2.5 shadow-[0_1px_4px_rgba(0,0,0,0.05)] md:grid md:rounded-none md:border-0 md:bg-transparent md:px-md md:py-2.5 md:shadow-none md:hover:bg-surface-container-low ${COLUNAS}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-sm">
                    <Foto p={p} />
                    <div className="min-w-0 leading-tight">
                      <p className="font-medium text-on-surface">{p.nome}</p>
                      {p.produtor && <span className="hidden text-label-sm text-on-surface-variant md:inline">{p.produtor}</span>}
                      <p className="mt-0.5 text-label-sm text-on-surface-variant md:hidden">
                        {p.categoria} · <span className="font-semibold text-primary">{precoDe(p)}</span>
                      </p>
                      <Marcas esgotado={p.esgotado === true} oculto={oculto(p)} novidade={p.novidade === true} />
                    </div>
                  </div>
                  <div className="hidden md:block">
                    <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm">{p.categoria}</span>
                  </div>
                  <div className="hidden md:block">
                    {p.tipo === "peso" ? (
                      <span className="flex w-fit items-center gap-1 rounded-full bg-warning-amber/20 px-2 py-0.5 text-label-sm text-secondary">
                        <span className="material-symbols-outlined text-[14px]">scale</span>
                        Por peso
                      </span>
                    ) : (
                      <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm">Por unidade</span>
                    )}
                  </div>
                  <div className="hidden whitespace-nowrap text-right text-body-md font-medium text-primary md:block">{precoDe(p)}</div>
                  {acoes(p)}
                </li>
              ))}
            </ul>
          </div>

          {lista.length > visiveis.length && (
            <button
              onClick={() => setMostrar((n) => n + POR_PAGINA)}
              className="mx-auto block rounded-lg border border-outline-variant px-md py-2.5 text-label-md text-primary active:scale-[0.98]"
            >
              Mostrar mais {Math.min(POR_PAGINA, lista.length - visiveis.length)} de {lista.length - visiveis.length}
            </button>
          )}
        </>
      )}

      <p className="text-caption text-on-surface-variant">
        Enquanto a loja oficial for o ola.click, esgotados, preços e produtos novos vêm de lá sozinhos — veja em{" "}
        <Link href="/admin/ola" className="underline">
          Conferir com o ola.click
        </Link>
        . Para mexer em vários de uma vez, use{" "}
        <Link href="/admin/catalogo" className="underline">
          Organizar catálogo
        </Link>
        .
      </p>
    </div>
  );
}
