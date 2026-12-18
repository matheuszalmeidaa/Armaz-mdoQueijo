import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin } from "@/lib/guarda";

export const dynamic = "force-dynamic";

const BUCKET = "produtos";

// Só vídeo. A extensão vem do tipo conferido aqui, nunca do nome do arquivo.
const EXTENSAO: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov", // vídeo do iPhone
  "video/webm": "webm",
};
const MAX_BYTES = 50 * 1024 * 1024; // limite por arquivo do Storage no plano grátis

// POST /api/upload/video { tipo, tamanho } — o painel pede um endereço para
// subir UM vídeo direto para o Storage. O arquivo não passa por aqui: a Vercel
// só aceita uns 4,5MB por requisição, e vídeo de celular é maior que isso.
// Devolve { uploadUrl, path, url }: o painel envia o arquivo para uploadUrl
// (PUT) e guarda url no produto.
export async function POST(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const b = await request.json().catch(() => null);
  const tipo = String(b?.tipo ?? "").toLowerCase();
  const tamanho = Number(b?.tamanho);
  if (!EXTENSAO[tipo])
    return NextResponse.json({ error: "envie um vídeo MP4, MOV ou WebM" }, { status: 400 });
  if (!Number.isFinite(tamanho) || tamanho <= 0)
    return NextResponse.json({ error: "vídeo vazio" }, { status: 400 });
  if (tamanho > MAX_BYTES)
    return NextResponse.json(
      { error: "vídeo acima de 50MB — grave em 1080p, com uns 30 a 40 segundos" },
      { status: 400 }
    );

  // Bucket público (o mesmo das fotos): as URLs abrem sem login.
  await db.storage.createBucket(BUCKET, { public: true }).catch(() => {});
  await db.storage.updateBucket(BUCKET, { public: true }).catch(() => {});

  const path = `${crypto.randomUUID()}.${EXTENSAO[tipo]}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data?.signedUrl)
    return NextResponse.json({ error: error?.message ?? "não deu para preparar o envio" }, { status: 500 });

  const { data: pub } = db.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ uploadUrl: data.signedUrl, path, url: pub.publicUrl });
}
