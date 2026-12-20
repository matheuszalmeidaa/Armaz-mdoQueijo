"use client";

// "De qual produto é este código?": liga um código de barras ainda desconhecido
// a um produto (ou a uma variação dele). Usado no PDV e na conferência de
// estoque — da próxima vez, é só ler o código.

import { useState } from "react";
import { bateNome, type Produto, type Variante } from "@/lib/catalogo";

export function ModalVincular({
  codigo,
  produtos,
  variantesDe,
  onEscolher,
  onFechar,
}: {
  codigo: string;
  produtos: Produto[];
  variantesDe: (id: string) => Variante[];
  onEscolher: (p: Produto, v?: Variante) => void;
  onFechar: () => void;
}) {
  const [q, setQ] = useState("");
  const [gravando, setGravando] = useState(false);
  const achados = produtos.filter((p) => !q.trim() || bateNome(p.nome, q)).slice(0, 30);
  const escolher = (p: Produto, v?: Variante) => {
    if (gravando) return;
    setGravando(true);
    onEscolher(p, v);
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ligar código a um produto"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-[30rem] flex-col rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-outline-variant/40 p-5">
          <h3 className="text-title-lg font-semibold text-on-surface">
            De qual produto é este código?
          </h3>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Código <span className="num font-semibold text-on-surface">{codigo}</span>. Escolha o
            produto: o código fica gravado nele e, da próxima vez, é só ler.
          </p>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar produto pelo nome"
            aria-label="Buscar produto pelo nome"
            className="mt-3 w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-body-lg outline-none focus:border-primary"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {achados.length === 0 && (
            <p className="p-4 text-center text-body-md text-on-surface-variant">
              Nenhum produto com esse nome.
            </p>
          )}
          {achados.map((p) => {
            const vs = variantesDe(p.id);
            return (
              <div key={p.id} className="border-b border-outline-variant/30 py-1 last:border-0">
                <button
                  type="button"
                  disabled={gravando}
                  onClick={() => escolher(p)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-surface-container disabled:opacity-50"
                >
                  <span className="text-body-lg text-on-surface">{p.nome}</span>
                  {p.codigoBarras && (
                    <span className="flex-shrink-0 text-caption text-on-surface-variant">
                      já tem código
                    </span>
                  )}
                </button>
                {vs.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={gravando}
                    onClick={() => escolher(p, v)}
                    className="ml-4 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-body-md text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
                  >
                    <span>só a variação {v.nome}</span>
                    {v.codigoBarras && <span className="text-caption">já tem código</span>}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
        <div className="border-t border-outline-variant/40 p-3">
          <button
            type="button"
            onClick={onFechar}
            className="w-full rounded-xl border border-outline-variant py-2.5 text-label-lg text-on-surface"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
