import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/lib/cart";
import { OrigemAnuncio } from "@/components/OrigemAnuncio";
import { MetaPixel } from "@/components/MetaPixel";
import { Jornada } from "@/components/Jornada";
import { OfertaCombina } from "@/components/OfertaCombina";

// É o que aparece quando alguém compartilha um link da loja (WhatsApp,
// Instagram): nome, descrição e foto.
export const metadata: Metadata = {
  metadataBase: new URL("https://armazemdoqueijo.com"),
  title: { default: "Armazém do Queijo", template: "%s · Armazém do Queijo" },
  description:
    "Queijos artesanais e iguarias selecionadas em Itabuna (BA). Peça pelo site e receba em casa ou retire na loja.",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Armazém do Queijo",
    images: [{ url: "/marca/capa.jpg", width: 1200, height: 630 }],
  },
  icons: { icon: "/marca/icone.svg" },
};

// Fonte dos ícones: com a lista do build pede só os ícones usados; sem ela
// (varredura falhou), pede a fonte inteira, como era antes.
const ICONES = process.env.NEXT_PUBLIC_ICONES ?? "";
const FONTE_ICONES = ICONES
  ? `https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=${ICONES}&display=block`
  : "https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,300..600,0..1,0&display=block";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <head>
        {/* Tipografia e ícones do design system "Armazém Moderno":
            DM Sans (interface), Fraunces (nomes dos produtos), Playfair Display
            (marca) e Material Symbols Rounded. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400..700&family=Fraunces:opsz,wght@9..144,500..700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap"
        />
        {/* Ícones: só os que o site usa (lista do next.config.ts) e num peso só —
            ~20 KB em vez de 3 MB. display=block: enquanto carrega, o ícone fica
            em branco em vez de aparecer como palavra. */}
        <link rel="stylesheet" href={FONTE_ICONES} />
        {/* O navegador não oferece "traduzir esta página" (a tradução trocaria os ícones por palavras). */}
        <meta name="google" content="notranslate" />
      </head>
      <body className="min-h-full bg-background text-on-surface selection:bg-primary-fixed selection:text-on-primary-fixed">
        <OrigemAnuncio />
        <MetaPixel />
        <Jornada />
        <CartProvider>
          {children}
          <OfertaCombina />
        </CartProvider>
      </body>
    </html>
  );
}
