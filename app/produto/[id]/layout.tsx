import type { Metadata } from "next";
import { cache } from "react";
import { avisarBancoLento, bancoForaDoAr, getSupabaseAdmin } from "@/lib/supabase-admin";
import { nomeExibicao, type Produto, type ProdutoCfg } from "@/lib/catalogo";
import { ProdutoInicialProvider, type ProdutoInicial } from "@/components/ProdutoInicial";
import reserva from "@/public/dados/catalogo-ola.json";

// Este arquivo roda no servidor e faz duas coisas pelo link do produto:
// 1) Prévia do link (WhatsApp, Instagram, Google): nome, preço e foto do
//    próprio produto — sem isso, todo link mostrava só o nome do site.
// 2) Entrega o produto já pronto junto com a página, para quem chega por um
//    anúncio ou pela bio ver o produto na hora (antes, a primeira visita
//    mostrava "Produto não encontrado" até o catálogo inteiro carregar).

type ProdutoBasico = {
  id: string;
  nome?: string;
  descricao?: string;
  img?: string;
  tipo?: string;
  preco?: number;
  categoria?: string;
};

// Quanto a página espera pelo banco antes de usar a cópia do catálogo.
const ESPERA_BANCO_MS = 1500;
const prazo = <T,>(ms: number) =>
  new Promise<T | "demorou">((ok) => setTimeout(() => ok("demorou"), ms));

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Foto usada na prévia do link. As fotos do catálogo são WebP (leves), mas nem
// todo aplicativo mostra WebP em prévia de link; por isso cada uma tem uma
// cópia em JPEG só para esse uso.
function imagemDaPrevia(p: ProdutoBasico): string | null {
  if (!p.img) return null;
  const m = p.img.match(/^\/produtos\/ola\/([a-z0-9-]+)\.webp$/);
  return m ? `/produtos/ola/og/${m[1]}.jpg` : p.img;
}

// Uma consulta só por visita (a prévia do link e a página usam o mesmo resultado).
const buscar = cache(async (id: string): Promise<ProdutoInicial> => {
  // 1) Banco (o cadastro atual do lojista). Se ele demorar, a página não
  //    espera: segue com a cópia, e a consulta termina sozinha por trás.
  const db = getSupabaseAdmin();
  if (db && !bancoForaDoAr()) {
    try {
      const consulta = (async () => {
        const { data, error } = await db
          .from("produtos")
          .select("dados, cfg")
          .eq("app_id", id)
          .maybeSingle();
        if (error) return "falhou" as const;
        if (data?.dados)
          return {
            produto: data.dados as Produto,
            cfg: (data.cfg as ProdutoCfg | null) ?? undefined,
          };
        // O banco respondeu e não tem este produto. Só vale a cópia do catálogo
        // se o banco ainda estiver vazio (recém-criado, antes da importação);
        // com produtos no banco, quem não está lá foi removido pelo lojista.
        const { data: algum, error: e2 } = await db
          .from("produtos")
          .select("app_id")
          .limit(1);
        if (e2) return "falhou" as const;
        return algum && algum.length > 0 ? ("removido" as const) : ("vazio" as const);
      })().catch(() => "falhou" as const);

      const r = await Promise.race([consulta, prazo<never>(ESPERA_BANCO_MS)]);
      if (r === "removido") return null;
      if (typeof r === "object") return r;
      if (r === "demorou") avisarBancoLento();
    } catch {
      // banco fora: usa a cópia do catálogo
    }
  }
  // 2) Cópia do catálogo publicada com o site.
  // (o arquivo é um JSON: o tipo que o TypeScript deduz dele não é o do catálogo)
  const item = (reserva.itens as unknown as { produto: Produto; cfg?: ProdutoCfg }[]).find(
    (i) => i.produto.id === id
  );
  return item ? { produto: item.produto, cfg: item.cfg } : null;
});

function idDoLink(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p: ProdutoBasico | undefined = (await buscar(idDoLink(id)))?.produto;
  if (!p?.nome) return { title: "Produto" };
  const nome = nomeExibicao(p.nome);

  const preco =
    p.tipo === "unidade" && typeof p.preco === "number" && p.preco > 0
      ? brl(p.preco)
      : "";
  const resumo = (p.descricao ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  const descricao = [preco, resumo || p.categoria].filter(Boolean).join(" · ");

  return {
    title: nome,
    description: descricao || undefined,
    openGraph: {
      title: preco ? `${nome} — ${preco}` : nome,
      description: resumo || "Peça pelo site do Armazém do Queijo.",
      images: imagemDaPrevia(p) ? [{ url: imagemDaPrevia(p) as string, width: 600, height: 600 }] : undefined,
    },
  };
}

export default async function ProdutoLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const inicial = await buscar(idDoLink(id));
  return <ProdutoInicialProvider valor={inicial}>{children}</ProdutoInicialProvider>;
}
