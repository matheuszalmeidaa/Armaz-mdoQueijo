import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Fixa a raiz do Turbopack neste projeto. Sem isso, o OneDrive faz o Next
  // detectar o package-lock.json em C:\Users\mathe como raiz e bagunçar os
  // caminhos dos assets no dev (CSS/JS chegando quebrados no navegador).
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Não bloquear o build por erro de tipo (nesta versão do Next o build já não
  // roda o lint).
  typescript: { ignoreBuildErrors: true },
  // Não anuncia a tecnologia do servidor.
  poweredByHeader: false,
  // Cabeçalhos de segurança em todas as respostas.
  async headers() {
    const base = [
      // O navegador não "adivinha" tipo de arquivo (evita executar o que não é script).
      { key: "X-Content-Type-Options", value: "nosniff" },
      // O site não abre dentro de página de terceiros (evita clique enganado).
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      // Ao sair para outro site, não leva o endereço completo da página.
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      // Só a localização é usada (endereço de entrega); câmera, microfone etc. ficam desligados.
      {
        key: "Permissions-Policy",
        value: "geolocation=(self), camera=(), microphone=(), payment=(), usb=()",
      },
    ];
    // Telas internas e com dado do cliente: fora dos buscadores e sem cache.
    const privado = [
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "no-store" },
    ];
    // Painel e PDV: além disso, a câmera pode ser usada (ler código de barras).
    // No resto do site ela continua desligada.
    const interno = [
      ...privado,
      {
        key: "Permissions-Policy",
        value: "geolocation=(self), camera=(self), microphone=(), payment=(), usb=()",
      },
    ];
    return [
      { source: "/:path*", headers: base },
      { source: "/admin", headers: interno },
      { source: "/admin/:path*", headers: interno },
      { source: "/pdv", headers: interno },
      { source: "/pdv/:path*", headers: interno },
      { source: "/entrar", headers: privado },
      { source: "/checkout/:path*", headers: privado },
      { source: "/pedido", headers: privado },
      { source: "/pedido/:path*", headers: privado },
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  // A antiga página de campanha /reino saiu: quem chega por ela (anúncio ou
  // link antigo) vai direto para o Queijo do Reino no catálogo. O que vier na
  // URL (?a=código do anúncio) segue junto.
  async redirects() {
    return [
      // armazemdoqueijo.com abre direto no catálogo (mantém ?a=... dos anúncios).
      { source: "/", destination: "/loja", permanent: false },
      { source: "/reino", destination: "/produto/queijo-reino-cuia", permanent: false },
      { source: "/reino.html", destination: "/produto/queijo-reino-cuia", permanent: false },
    ];
  },
  // URL limpa /bio para a página da bio (arquivo em public/bio.html).
  async rewrites() {
    return [{ source: "/bio", destination: "/bio.html" }];
  },
};

export default nextConfig;
