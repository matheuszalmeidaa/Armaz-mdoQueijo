"use client";

// Oferta do "Combina com": quando o cliente adiciona um produto ao carrinho,
// aparece uma faixa discreta com o que combina com ele — um toque para levar
// junto. Não trava a tela: fecha no X, no "Continuar" ou ao ir para o carrinho
// (pela barra "Ver meu pedido", que fica logo abaixo).
//
// Regras para não cansar o cliente: uma vez por produto em cada visita, nunca
// para um item que já veio de uma sugestão e, depois de duas ofertas fechadas
// sem levar nada, não aparece mais naquela visita.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart";
import { getProduto } from "@/lib/catalogo";
import { useCfgMapa } from "@/lib/catalogo-store";
import { useEstoque } from "@/lib/estoque-store";
import { registrar } from "@/lib/jornada";
import {
  calcularSugestoes,
  ItemAcompanhamento,
  type Sugestao,
} from "@/components/Acompanhamentos";

const K_VISTAS = "armazem-oferta-vistas"; // produtos que já tiveram oferta nesta visita
const K_RECUSAS = "armazem-oferta-recusas"; // ofertas fechadas sem levar nada
const MAX_RECUSAS = 2;
const ONDE = /^\/(loja|produto)(\/|$)/;

function lerSessao<T>(chave: string, padrao: T): T {
  try {
    const t = sessionStorage.getItem(chave);
    return t ? (JSON.parse(t) as T) : padrao;
  } catch {
    return padrao;
  }
}
function gravarSessao(chave: string, valor: unknown) {
  try {
    sessionStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* sem armazenamento: a oferta pode repetir, sem prejuízo */
  }
}

type Oferta = { ancora: string; pares: Sugestao[]; levou: boolean };

// Só existe na vitrine (loja e página do produto). Fora dela — carrinho,
// checkout, painel, PDV, login — nada daqui é montado: nem a oferta, nem as
// buscas de catálogo e estoque que ela usa. Sair da vitrine encerra a oferta.
export function OfertaCombina() {
  const caminho = usePathname() ?? "";
  return ONDE.test(caminho) ? <OfertaNaVitrine /> : null;
}

function OfertaNaVitrine() {
  const { ultimaAdicao, itens } = useCart();
  const cfgMapa = useCfgMapa();
  useEstoque(); // mantém o estoque carregado (sugestão esgotada não é oferecida)
  const [oferta, setOferta] = useState<Oferta | null>(null);

  // Valores mais recentes para o momento em que a oferta abre.
  const atual = useRef({ cfgMapa, noCarrinho: [] as string[] });
  useEffect(() => {
    atual.current = { cfgMapa, noCarrinho: itens.map((i) => i.produtoId) };
  });

  // Um produto entrou no carrinho: decide se oferece.
  useEffect(() => {
    // Adição antiga (feita antes de chegar à vitrine) não abre oferta.
    if (!ultimaAdicao || Date.now() - ultimaAdicao.em > 3000) return;
    const { produtoId, origem } = ultimaAdicao;
    // Espera a animação do produto voando para o carrinho.
    const t = setTimeout(() => {
      if (origem?.startsWith("combina")) {
        // Aceitou uma sugestão: a oferta aberta deixa de contar como recusada.
        setOferta((o) => (o ? { ...o, levou: true } : o));
        return;
      }
      if (!ONDE.test(window.location.pathname)) return;
      if (lerSessao<number>(K_RECUSAS, 0) >= MAX_RECUSAS) return;
      const vistas = lerSessao<string[]>(K_VISTAS, []);
      if (vistas.includes(produtoId)) return;
      const pares = calcularSugestoes(
        [produtoId],
        atual.current.noCarrinho,
        atual.current.cfgMapa
      );
      if (pares.length === 0) return;
      gravarSessao(K_VISTAS, [...vistas, produtoId]);
      setOferta({ ancora: produtoId, pares, levou: false });
      registrar({
        tipo: "oferta",
        produto: produtoId,
        dados: { pares: pares.map((s) => s.produto.id) },
      });
    }, 650);
    return () => clearTimeout(t);
  }, [ultimaAdicao]);

  function fechar() {
    if (oferta && !oferta.levou) gravarSessao(K_RECUSAS, lerSessao<number>(K_RECUSAS, 0) + 1);
    setOferta(null);
  }

  useEffect(() => {
    if (!oferta) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!oferta.levou) gravarSessao(K_RECUSAS, lerSessao<number>(K_RECUSAS, 0) + 1);
      setOferta(null);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [oferta]);

  const produto = oferta ? getProduto(oferta.ancora) : undefined;
  if (!oferta || !produto) return null;
  const noCarrinho = itens.map((i) => i.produtoId);

  return (
    <aside
      role="dialog"
      aria-label={`Combina com ${produto.nome}`}
      data-oferta-combina
      // Fica logo acima da barra "Ver meu pedido" da vitrine.
      className="fixed inset-x-0 bottom-[5.5rem] z-40 px-2 sm:inset-x-auto sm:right-4 sm:w-[25rem] sm:px-0"
    >
      <div className="animate-[subir_.28s_ease-out] overflow-hidden rounded-3xl border border-outline-variant/70 bg-surface shadow-[0_-8px_40px_-12px_rgba(0,0,0,0.35)]">
        <div className="flex items-start gap-sm px-md pt-md">
          <div className="min-w-0 flex-grow">
            <p className="flex items-center gap-1 text-label-sm font-semibold uppercase tracking-wide text-tertiary">
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              Adicionado ao carrinho
            </p>
            <h2 className="mt-1 font-produto text-[19px] font-semibold leading-tight text-on-surface">
              Combina com {produto.nome}
            </h2>
            {produto.combinaMotivo && (
              <p className="mt-1 text-label-md leading-snug text-on-surface-variant">
                {produto.combinaMotivo}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={fechar}
            aria-label="Fechar sugestões"
            className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <ul className="max-h-[40vh] space-y-sm overflow-y-auto px-md py-sm">
          {oferta.pares.map(({ produto: p, de }) => (
            <ItemAcompanhamento
              key={p.id}
              produto={p}
              noCarrinho={noCarrinho.includes(p.id)}
              origem="combina-oferta"
              de={de}
            />
          ))}
        </ul>

        <div className="border-t border-outline-variant/50 bg-surface-container-low px-md py-2">
          <button
            type="button"
            onClick={fechar}
            className="w-full rounded-full py-2 text-label-md text-on-surface-variant hover:text-on-surface"
          >
            Continuar comprando
          </button>
        </div>
      </div>
    </aside>
  );
}
