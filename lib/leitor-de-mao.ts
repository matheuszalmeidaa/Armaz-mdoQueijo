"use client";

// Leitor de código de barras "de mão" (USB ou Bluetooth).
//
// Esse tipo de leitor se comporta como um teclado: digita o código muito rápido
// e, quase sempre, aperta Enter (ou Tab) no fim. Este gancho reconhece essa
// rajada em QUALQUER lugar da tela — o operador não precisa clicar num campo
// antes de bipar.
//
// Como o leitor "digita", os números podem cair no campo que estava com o
// cursor (a quantidade de outro produto, por exemplo). Quando a rajada é
// reconhecida, o campo volta ao valor que tinha antes e o Enter do leitor não
// aciona nada na tela: só a leitura é entregue.
//
// Gente digitando não é confundida com o leitor: ninguém digita 6 caracteres
// com menos de 50 ms entre eles.

import { useEffect, useRef } from "react";
import { limparCodigo } from "./codigo-barras";

const PAUSA_MAX_MS = 90; // maior pausa entre duas teclas do leitor
const MEDIA_MAX_MS = 50; // ritmo médio de um leitor (gente fica bem acima disso)
const MIN_COM_ENTER = 6; // etiqueta própria curta também vale, se terminar em Enter/Tab
const MIN_SEM_ENTER = 8; // leitor configurado sem Enter: só códigos longos
const ESPERA_FIM_MS = 140; // sem Enter: a rajada termina quando o leitor para

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

// Devolve o campo ao valor de antes da rajada, avisando o React.
function restaurar(el: Campo, valor: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, valor);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/**
 * Chama `aoLer(codigo)` quando um leitor de mão bipa, esteja o cursor onde
 * estiver. `ativo = false` desliga (ex.: com uma janela de escolha aberta).
 */
export function useLeitorDeMao(aoLer: (codigo: string) => void, ativo = true) {
  const entregar = useRef(aoLer);
  useEffect(() => {
    entregar.current = aoLer;
  });

  useEffect(() => {
    if (!ativo) return;
    let teclas: { c: string; t: number }[] = [];
    let campo: { el: Campo; valor: string } | null = null;
    let fim: ReturnType<typeof setTimeout> | null = null;

    const zerar = () => {
      teclas = [];
      campo = null;
      if (fim) clearTimeout(fim);
      fim = null;
    };

    const ehRajada = (minimo: number) => {
      if (teclas.length < minimo) return false;
      const duracao = teclas[teclas.length - 1].t - teclas[0].t;
      return duracao / (teclas.length - 1) <= MEDIA_MAX_MS;
    };

    const concluir = () => {
      const codigo = limparCodigo(teclas.map((k) => k.c).join(""));
      const c = campo;
      zerar();
      if (!codigo) return;
      if (c && c.el.isConnected && c.el.value !== c.valor) restaurar(c.el, c.valor);
      entregar.current(codigo);
    };

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      const agora = performance.now();

      if (e.key === "Enter" || e.key === "Tab") {
        const ultima = teclas[teclas.length - 1];
        if (ultima && agora - ultima.t <= PAUSA_MAX_MS && ehRajada(MIN_COM_ENTER)) {
          // É o Enter do leitor: não envia formulário nem aperta botão.
          e.preventDefault();
          e.stopPropagation();
          concluir();
        } else {
          zerar();
        }
        return;
      }
      if (e.key === "Shift") return; // leitores mandam Shift antes de letra maiúscula
      // Tecla segurada, setas, apagar…: não é leitor.
      if (e.key.length !== 1 || e.repeat) return zerar();

      if (teclas.length && agora - teclas[teclas.length - 1].t > PAUSA_MAX_MS) zerar();
      if (!teclas.length) {
        const el = document.activeElement;
        campo =
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement ||
          el instanceof HTMLSelectElement
            ? { el, valor: el.value }
            : null;
      }
      teclas.push({ c: e.key, t: agora });
      if (fim) clearTimeout(fim);
      fim = setTimeout(() => (ehRajada(MIN_SEM_ENTER) ? concluir() : zerar()), ESPERA_FIM_MS);
    };

    // Fase de captura: vê a tecla antes dos campos e botões da tela.
    window.addEventListener("keydown", aoTeclar, true);
    return () => {
      window.removeEventListener("keydown", aoTeclar, true);
      zerar();
    };
  }, [ativo]);
}
