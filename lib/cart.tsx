"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CupomAplicavel } from "./regras";
import { rastrear, reais } from "./pixel";
import { registrar } from "./jornada";

export type ItemCarrinho = {
  key: string; // produtoId + peso (para diferenciar pesos do mesmo produto)
  produtoId: string;
  nome: string;
  icone: string;
  img?: string; // foto do produto (para exibir no carrinho/checkout)
  pesoG?: number; // presente em produtos por peso
  qtd: number; // produtos por unidade
  precoLinha: number; // preço já calculado desta linha (inclui adicionais)
  adicionais?: { nome: string; preco: number }[]; // complementos escolhidos
  // De onde o item entrou no carrinho: "vitrine", "produto", "busca",
  // "recompra" ou "combina-oferta" / "combina-produto" / "combina-carrinho".
  // Vai com o pedido: é como a loja sabe o que o "Combina com" vendeu.
  origem?: string;
  combinaDe?: string; // produto que puxou a sugestão (quando veio do combina)
};

export type DadosCheckout = {
  nome?: string;
  telefone?: string;
  // Endereço estruturado + string formatada para exibição/mensagem.
  endereco?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  referencia?: string;
  cep?: string; // só dígitos
  geoLink?: string; // link do Google Maps (GPS) anexado ao pedido
  pagamento?: "pix" | "cartao" | "dinheiro";
  trocoPara?: number; // quando pagamento = dinheiro
  modo?: "entrega" | "retirada";
  zonaId?: string;
  lojaRetiradaId?: string;
  cupom?: string;
  // Cupom automático (1ª compra / aniversário / inativo) resolvido no checkout.
  cupomAuto?: CupomAplicavel;
  aniversario?: string; // data de nascimento do cliente (opcional)
};

type CartCtx = {
  itens: ItemCarrinho[];
  add: (item: ItemCarrinho) => void;
  alterarQtd: (key: string, delta: number) => void;
  remover: (key: string) => void;
  /** Acerta o preço das linhas cujo produto mudou de preço no catálogo. */
  acertarPrecos: (precos: Record<string, number>) => void;
  limpar: () => void;
  /** Pedido feito: esvazia o carrinho e esquece a forma de pagamento, gravando na hora. */
  concluirPedido: () => void;
  total: number;
  qtdItens: number;
  dados: DadosCheckout;
  setDados: (patch: Partial<DadosCheckout>) => void;
};

const Ctx = createContext<CartCtx | null>(null);
const STORAGE_KEY = "armazem-carrinho";
const PAGAMENTO_V2 = "armazem-pagamento-escolha"; // marca: este aparelho já passou a escolher o pagamento a cada pedido
const DADOS_KEY = "armazem-checkout";

export function CartProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemCarrinho[]>([]);
  // A forma de pagamento não vem marcada: o cliente escolhe na revisão, a
  // cada pedido.
  const [dados, setDadosState] = useState<DadosCheckout>({
    modo: "entrega",
  });
  const [hidratado, setHidratado] = useState(false);

  // Carrega do localStorage no cliente
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setItens(JSON.parse(raw));
      const rawDados = localStorage.getItem(DADOS_KEY);
      if (rawDados) {
        const guardados = JSON.parse(rawDados) as DadosCheckout;
        // Aparelho que guardava a forma de pagamento de um pedido antigo (ou o
        // "Pix" que vinha marcado): esquece uma vez; daqui em diante ela é
        // limpa a cada pedido feito.
        if (!localStorage.getItem(PAGAMENTO_V2)) {
          delete guardados.pagamento;
          delete guardados.trocoPara;
        }
        setDadosState(guardados);
      }
      localStorage.setItem(PAGAMENTO_V2, "1");
    } catch {}
    setHidratado(true);
  }, []);

  // Persiste
  useEffect(() => {
    if (hidratado) localStorage.setItem(STORAGE_KEY, JSON.stringify(itens));
  }, [itens, hidratado]);

  useEffect(() => {
    if (hidratado) localStorage.setItem(DADOS_KEY, JSON.stringify(dados));
  }, [dados, hidratado]);

  // Retrato do carrinho para a medição da loja (só produtos e valores): é o
  // que permite ver os carrinhos que ficaram pelo caminho. Um carrinho que
  // nunca teve nada não gera retrato.
  const teveItens = useRef(false);
  useEffect(() => {
    if (!hidratado) return;
    if (itens.length) teveItens.current = true;
    else if (!teveItens.current) return;
    const t = setTimeout(() => {
      registrar({
        tipo: "carrinho",
        valor: reais(itens.reduce((s, x) => s + x.precoLinha, 0)),
        qtd: itens.reduce((s, x) => s + x.qtd, 0),
        dados: {
          itens: itens.map((x) => ({
            p: x.produtoId,
            n: x.nome,
            q: x.qtd,
            v: reais(x.precoLinha),
          })),
        },
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [itens, hidratado]);

  const setDados = (patch: Partial<DadosCheckout>) =>
    setDadosState((prev) => ({ ...prev, ...patch }));

  function add(item: ItemCarrinho) {
    rastrear("AddToCart", {
      content_ids: [item.produtoId],
      content_name: item.nome,
      content_type: "product",
      contents: [{ id: item.produtoId, quantity: item.qtd }],
      value: reais(item.precoLinha),
      currency: "BRL",
    });
    registrar({
      tipo: "add",
      produto: item.produtoId,
      origem: item.origem,
      valor: reais(item.precoLinha),
      qtd: item.qtd,
      dados: item.combinaDe ? { de: item.combinaDe } : undefined,
    });
    setItens((prev) => {
      const i = prev.findIndex((x) => x.key === item.key);
      if (i === -1) return [...prev, item];
      // mesmo produto+peso -> soma quantidade e preço da linha
      const copia = [...prev];
      copia[i] = {
        ...copia[i],
        qtd: copia[i].qtd + item.qtd,
        precoLinha: copia[i].precoLinha + item.precoLinha,
      };
      return copia;
    });
  }

  // Muda a quantidade escalando o preço da linha (unitário = precoLinha/qtd).
  function alterarQtd(key: string, delta: number) {
    setItens((prev) =>
      prev.map((x) => {
        if (x.key !== key) return x;
        const novaQtd = Math.max(1, x.qtd + delta);
        const unit = x.precoLinha / x.qtd;
        return { ...x, qtd: novaQtd, precoLinha: unit * novaQtd };
      })
    );
  }

  const remover = (key: string) => {
    const item = itens.find((x) => x.key === key);
    if (item) registrar({ tipo: "tira", produto: item.produtoId, valor: reais(item.precoLinha) });
    setItens((prev) => prev.filter((x) => x.key !== key));
  };
  // Preço novo por linha (chave do item → preço da linha). Só mexe no que mudou.
  const acertarPrecos = useCallback((precos: Record<string, number>) => {
    setItens((prev) => {
      let mudou = false;
      const nova = prev.map((x) => {
        const novo = precos[x.key];
        if (novo === undefined || Math.abs(novo - x.precoLinha) <= 0.009) return x;
        mudou = true;
        return { ...x, precoLinha: novo };
      });
      return mudou ? nova : prev;
    });
  }, []);
  const limpar = () => setItens([]);
  // Pedido feito: esvazia o carrinho e esquece a forma de pagamento (o próximo
  // pedido escolhe de novo). Grava no aparelho NA HORA, sem esperar a tela
  // redesenhar: se a aba for fechada, recarregada ou for para segundo plano
  // logo depois do pedido, o carrinho não volta com os itens já pedidos.
  const concluirPedido = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "[]");
      const guardados = JSON.parse(localStorage.getItem(DADOS_KEY) || "{}") as DadosCheckout;
      delete guardados.pagamento;
      delete guardados.trocoPara;
      localStorage.setItem(DADOS_KEY, JSON.stringify(guardados));
    } catch {}
    setItens([]);
    setDadosState((prev) => ({ ...prev, pagamento: undefined, trocoPara: undefined }));
  };

  const total = itens.reduce((s, x) => s + x.precoLinha, 0);
  const qtdItens = itens.reduce((s, x) => s + x.qtd, 0);

  return (
    <Ctx.Provider
      value={{
        itens,
        add,
        alterarQtd,
        remover,
        acertarPrecos,
        concluirPedido,
        limpar,
        total,
        qtdItens,
        dados,
        setDados,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart precisa estar dentro de <CartProvider>");
  return c;
}
