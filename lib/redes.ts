// Links de contato da loja (WhatsApp/Instagram/Facebook) a partir da config.
// Usado no aviso de loja fechada e no rodapé da loja.

import type { Redes } from "./config-store";

export type LinkRede = { icone: string; rotulo: string; href: string };

export function linksRedes(redes: Redes, whatsapp: string): LinkRede[] {
  const links: LinkRede[] = [];
  const zap = whatsapp.replace(/\D/g, "");
  if (zap)
    links.push({ icone: "chat", rotulo: "WhatsApp", href: `https://wa.me/55${zap}` });
  if (redes.instagram) {
    const ig = redes.instagram.trim();
    const href = ig.startsWith("http")
      ? ig
      : `https://instagram.com/${ig.replace(/^@/, "")}`;
    links.push({ icone: "photo_camera", rotulo: "Instagram", href });
  }
  if (redes.facebook) {
    const fb = redes.facebook.trim();
    links.push({
      icone: "thumb_up",
      rotulo: "Facebook",
      href: fb.startsWith("http") ? fb : `https://facebook.com/${fb}`,
    });
  }
  return links;
}
