// Vídeo do produto: aceita o link de um Reels/post do Instagram, um vídeo do
// YouTube ou um arquivo de vídeo (.mp4). Instagram e YouTube só carregam quando
// o cliente toca em "Ver vídeo" — antes disso nada de fora é aberto.

export type VideoProduto =
  | { tipo: "instagram"; embed: string }
  | { tipo: "youtube"; embed: string }
  | { tipo: "arquivo"; src: string };

export function videoDe(url?: string | null): VideoProduto | null {
  const bruto = (url ?? "").trim();
  if (!bruto) return null;
  let u: URL;
  try {
    u = new URL(bruto.startsWith("http") ? bruto : `https://${bruto}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");

  if (host === "instagram.com" || host === "instagr.am") {
    const m = u.pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,})/);
    if (!m) return null;
    const tipo = m[1] === "reels" ? "reel" : m[1];
    return { tipo: "instagram", embed: `https://www.instagram.com/${tipo}/${m[2]}/embed` };
  }

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const id =
      host === "youtu.be"
        ? u.pathname.slice(1).split("/")[0]
        : u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ?? "";
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
    return { tipo: "youtube", embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0` };
  }

  return { tipo: "arquivo", src: u.toString() };
}
