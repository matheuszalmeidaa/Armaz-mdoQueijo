import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/lib/cart";

export const metadata: Metadata = {
  title: "Armazém do Queijo",
  description:
    "Sistema integrado do Armazém do Queijo — PDV, delivery, estoque e financeiro em uma só plataforma.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <head>
        {/* Tipografia e ícones do design system "Armazém Moderno":
            Inter (interface), Playfair Display (marca) e Material Symbols Rounded. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,300..600,0..1,0&display=swap"
        />
      </head>
      <body className="min-h-full bg-background text-on-surface selection:bg-primary-fixed selection:text-on-primary-fixed">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
