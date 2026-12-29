// Service worker do painel do Armazém do Queijo.
//
// Faz UMA coisa: recebe o aviso de pedido novo e mostra a notificação no
// aparelho, mesmo com o painel fechado. Não guarda páginas, não intercepta
// pedidos de rede e não mexe na loja do cliente. Só é registrado em aparelho da
// equipe que ligou os avisos (Recebimento → "Avisos no celular").
//
// O aviso chega sem dado do cliente: número do pedido, entrega/retirada e total.

const TELA_PADRAO = "/admin/recebimento";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const curto = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

self.addEventListener("push", (event) => {
  let aviso = {};
  try {
    aviso = event.data ? event.data.json() : {};
  } catch {
    aviso = {};
  }
  const titulo = curto(aviso.titulo, 80) || "Armazém do Queijo";
  const url = curto(aviso.url, 200);
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: curto(aviso.corpo, 200),
      icon: "/app/icone-192.png",
      badge: "/app/selo-96.png",
      // Mesmo pedido avisado duas vezes vira um aviso só; pedido diferente toca de novo.
      tag: curto(aviso.tag, 60) || "armazem-aviso",
      renotify: true,
      requireInteraction: true, // fica na tela até alguém ver (onde o aparelho permite)
      vibrate: [300, 120, 300, 120, 500],
      timestamp: Date.now(),
      lang: "pt-BR",
      data: { url: url.startsWith("/") && !url.startsWith("//") ? url : TELA_PADRAO },
    })
  );
});

// Toque no aviso: traz o painel para a frente. Se ele já está aberto (por
// exemplo no PDV, com uma venda em andamento), só mostra a janela — não troca de
// tela. Se está fechado, abre no Recebimento.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL((event.notification.data && event.notification.data.url) || TELA_PADRAO, self.location.origin);
  event.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const doPainel = janelas.filter((j) => {
        const caminho = new URL(j.url).pathname;
        return caminho.startsWith("/admin") || caminho.startsWith("/pdv");
      });
      const jaNoDestino = doPainel.find((j) => new URL(j.url).pathname === destino.pathname);
      const alvo = jaNoDestino || doPainel[0];
      if (alvo && "focus" in alvo) {
        await alvo.focus();
        return;
      }
      await self.clients.openWindow(destino.href);
    })()
  );
});
