import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Fixa a raiz do Turbopack neste projeto. Sem isso, o OneDrive faz o Next
  // detectar o package-lock.json em C:\Users\mathe como raiz e bagunçar os
  // caminhos dos assets no dev (CSS/JS chegando quebrados no navegador).
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Deploy de demonstração: não bloquear o build por lint/TS.
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  // URL limpa /reino para a página de campanha (arquivo em public/reino.html).
  async rewrites() {
    return [
      { source: "/reino", destination: "/reino.html" },
      { source: "/bio", destination: "/bio.html" },
    ];
  },
};

export default nextConfig;
