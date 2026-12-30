"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/lib/cart";
import { useClientes } from "@/lib/pedidos-store";
import { useConfig } from "@/lib/config-store";
import { cupomAutomatico, CODIGOS_AUTO } from "@/lib/promocoes";
import { CheckoutStepper } from "@/components/CheckoutStepper";
import { ResumoPedidoMini } from "@/components/ResumoPedidoMini";
import { rastrear, reais } from "@/lib/pixel";

// Lembra o aniversário por telefone (neste aparelho) para não pedir de novo.
const ANIV_KEY = "armazem-aniversarios";
function lerAniversarios(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(ANIV_KEY) || "{}");
  } catch {
    return {};
  }
}
function salvarAniversario(telDigitos: string, data: string) {
  if (!telDigitos || !data) return;
  try {
    const m = lerAniversarios();
    m[telDigitos] = data;
    localStorage.setItem(ANIV_KEY, JSON.stringify(m));
  } catch {}
}

// Máscara de telefone BR, limitada a 11 dígitos (DDD + número).
// `anterior` é o que estava no campo: se entraram vários dígitos de uma vez
// (colado ou preenchido pelo aparelho), o número pode vir com o +55 do país —
// aí o 55 sai, senão o DDD viraria "55" e o resto ficaria cortado.
function mascararTelefone(v: string, anterior = "") {
  let d = v.replace(/\D/g, "").replace(/^0+/, ""); // sem o 0 da operadora (073...)
  const deUmaVez = d.length - anterior.replace(/\D/g, "").length > 1;
  if (deUmaVez && d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export default function Identificacao() {
  const router = useRouter();
  const { dados, setDados, itens, total, qtdItens } = useCart();
  const clientes = useClientes();
  // Pixel: começou a finalizar (uma vez ao abrir o checkout com itens).
  const marcouCheckout = useRef(false);
  useEffect(() => {
    if (marcouCheckout.current || !itens.length) return;
    marcouCheckout.current = true;
    rastrear("InitiateCheckout", {
      content_ids: itens.map((i) => i.produtoId),
      content_type: "product",
      num_items: qtdItens,
      value: reais(total),
      currency: "BRL",
    });
  }, [itens, total, qtdItens]);
  const cfg = useConfig();
  const [telefone, setTelefone] = useState(dados.telefone ?? "");
  const [nome, setNome] = useState(dados.nome ?? "");
  const [aniversario, setAniversario] = useState(dados.aniversario ?? "");

  const digitos = telefone.replace(/\D/g, "");
  // Número é o ID do cliente: se já existe (neste aparelho), reconhece.
  const existente =
    digitos.length >= 10 ? clientes.find((c) => c.chave === digitos) : undefined;

  // Reconhecido: preenche o nome cadastrado quando o campo ainda está vazio.
  useEffect(() => {
    if (existente && !nome.trim()) setNome(existente.nome);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existente?.chave]);

  // Lembra o aniversário salvo para este número (quando ainda não preenchido).
  useEffect(() => {
    if (digitos.length >= 10 && !aniversario) {
      const salvo = lerAniversarios()[digitos];
      if (salvo) setAniversario(salvo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digitos]);

  // Cupom automático aplicável a este cliente (1ª compra / aniversário / inativo).
  const promo = useMemo(() => {
    if (digitos.length < 10) return null;
    return cupomAutomatico(cfg.promoAuto, {
      qtdPedidos: existente?.qtdPedidos ?? 0,
      inativoDias: existente?.inativoDias ?? 0,
      aniversario,
    });
  }, [digitos, existente, aniversario, cfg.promoAuto]);

  const valido = nome.trim().length > 2 && digitos.length >= 10;

  function continuar() {
    // Sempre mantemos o primeiro nome cadastrado para este número (para nós).
    const nomeCanonico = existente?.nome ?? nome.trim();
    if (aniversario) salvarAniversario(digitos, aniversario);

    // Aplica o cupom automático — sem sobrescrever um cupom manual já digitado.
    const manualValido =
      dados.cupom && !CODIGOS_AUTO.includes(dados.cupom.toUpperCase());
    const extra =
      promo && !manualValido
        ? { cupom: promo.codigo, cupomAuto: promo }
        : {};

    setDados({ nome: nomeCanonico, telefone, aniversario, ...extra });
    // Retirada na loja não precisa de endereço.
    router.push(
      dados.modo === "retirada" ? "/checkout/revisao" : "/checkout/endereco"
    );
  }

  return (
    <main className="mx-auto flex min-h-full max-w-[28rem] flex-col pb-28">
      <header className="sticky top-0 z-50 flex items-center gap-md border-b border-outline-variant/30 bg-surface/90 px-md py-sm backdrop-blur-md">
        <Link
          href="/carrinho"
          className="flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <span className="font-display text-headline-md text-primary">
          Armazém do Queijo
        </span>
      </header>

      <CheckoutStepper atual="identificacao" modo={dados.modo} />

      <ResumoPedidoMini />

      <div className="px-md pt-sm">
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary text-on-primary">
          <span className="material-symbols-outlined text-[32px]">
            person_add
          </span>
        </div>
        <h1 className="mt-md font-headline-lg text-headline-lg text-on-surface">
          Bem-vindo ao Armazém!
        </h1>
        <p className="mt-xs text-body-md text-on-surface-variant">
          Para continuar seu pedido, precisamos te conhecer um pouquinho melhor.
        </p>

        {/* Telefone (é o identificador do cliente) */}
        <label htmlFor="cli-telefone" className="mt-lg block text-label-md text-on-surface">
          Telefone / WhatsApp
        </label>
        <div className="mt-sm flex items-center gap-sm">
          <div className="flex items-center rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-3" aria-hidden="true">
            <span className="text-body-lg text-on-surface-variant">+55</span>
          </div>
          <div className="flex flex-grow items-center gap-sm rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-3 focus-within:border-primary">
            <span className="material-symbols-outlined text-on-surface-variant">
              call
            </span>
            <input
              id="cli-telefone"
              name="telefone"
              type="tel"
              autoComplete="tel-national"
              value={telefone}
              onChange={(e) => setTelefone(mascararTelefone(e.target.value, telefone))}
              inputMode="numeric"
              enterKeyHint="next"
              placeholder="(73) 99999-9999"
              className="w-full bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant/60"
            />
          </div>
        </div>

        {existente && (
          <p className="mt-sm flex items-center gap-1 text-label-md text-tertiary">
            <span className="material-symbols-outlined text-[18px]">
              waving_hand
            </span>
            Que bom te ver de novo, {existente.nome.split(" ")[0]}!
          </p>
        )}

        {/* Nome */}
        <label htmlFor="cli-nome" className="mt-lg block text-label-md text-on-surface">
          Nome
        </label>
        <div className="mt-sm flex items-center gap-sm rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-3 focus-within:border-primary">
          <span className="material-symbols-outlined text-on-surface-variant">
            person
          </span>
          <input
            id="cli-nome"
            name="nome"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={80}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: João da Silva"
            className="w-full bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant/60"
          />
        </div>

        {/* Aniversário (opcional) — habilita o mimo de aniversário */}
        {cfg.promoAuto?.aniversario?.ativo && (
          <>
            <label className="mt-lg block text-label-md text-on-surface">
              Seu aniversário{" "}
              <span className="text-on-surface-variant">(opcional)</span>
            </label>
            <div className="mt-sm flex items-center gap-sm rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-3 focus-within:border-primary">
              <span className="material-symbols-outlined text-on-surface-variant">
                cake
              </span>
              <input
                type="date"
                value={aniversario}
                onChange={(e) => setAniversario(e.target.value)}
                className="w-full bg-transparent text-body-lg outline-none"
              />
            </div>
            <p className="mt-1 text-caption text-on-surface-variant">
              Ganhe um mimo no mês do seu aniversário.
            </p>
          </>
        )}

        {/* Cupom automático detectado */}
        {promo && (
          <div className="mt-lg flex items-start gap-sm rounded-lg border border-tertiary/40 bg-tertiary/5 px-md py-3">
            <span className="material-symbols-outlined text-tertiary">
              redeem
            </span>
            <div>
              <p className="text-label-md font-semibold text-tertiary">
                Você ganhou um cupom!
              </p>
              <p className="text-body-md text-on-surface-variant">
                {promo.descricao} — aplicado automaticamente no seu pedido.
              </p>
            </div>
          </div>
        )}

        {/* Nota de segurança */}
        <div className="mt-lg flex items-start gap-sm rounded-lg border border-dashed border-secondary/40 bg-cream-surface px-md py-3">
          <span className="material-symbols-outlined text-secondary">
            shield
          </span>
          <p className="text-body-md text-on-surface-variant">
            Seus dados estão seguros conosco. Usamos seu telefone apenas para
            atualizações do seu pedido no Armazém do Queijo.
          </p>
        </div>
      </div>

      {/* Botão */}
      <div className="glass-nav fixed bottom-0 left-1/2 z-50 w-full max-w-[28rem] -translate-x-1/2 border-t border-outline-variant/20 bg-surface/95 px-md py-sm backdrop-blur-md">
        <button
          onClick={continuar}
          disabled={!valido}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-lg py-4 text-body-lg font-semibold text-on-primary shadow-lg transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          Continuar
          <span className="material-symbols-outlined">arrow_forward</span>
        </button>
      </div>
    </main>
  );
}
