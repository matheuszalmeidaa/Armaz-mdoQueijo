import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin } from "@/lib/guarda";

export const dynamic = "force-dynamic";

const BUCKET = "produtos";

// Só imagens. A extensão vem do tipo conferido aqui, nunca do nome do arquivo.
const EXTENSAO: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};
const CAMINHO_OK = /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;

// Confere os primeiros bytes: o arquivo é mesmo a imagem que diz ser?
function tipoReal(b: Uint8Array): string | null {
  const ini = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (ini(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (ini(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (ini(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (ini(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "image/webp";
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "image/avif";
  return null;
}

async function garantirBucket(db: NonNullable<ReturnType<typeof getSupabaseAdmin>>) {
  // Cria o bucket público na primeira vez; se já existir, garante que está
  // público (para as URLs das fotos abrirem sem autenticação).
  await db.storage.createBucket(BUCKET, { public: true }).catch(() => {});
  await db.storage.updateBucket(BUCKET, { public: true }).catch(() => {});
}

// POST /api/upload — o painel sobe uma imagem (FormData: file) → {url, path}.
export async function POST(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return NextResponse.json({ error: "arquivo ausente" }, { status: 400 });
  if (file.size > 6 * 1024 * 1024)
    return NextResponse.json({ error: "imagem acima de 6MB" }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const tipo = tipoReal(bytes);
  if (!tipo)
    return NextResponse.json(
      { error: "envie uma imagem (JPG, PNG, WebP, AVIF ou GIF)" },
      { status: 400 }
    );

  await garantirBucket(db);
  const path = `${crypto.randomUUID()}.${EXTENSAO[tipo]}`;

  const { error } = await db.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: tipo, upsert: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data } = db.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl, path });
}

// DELETE /api/upload — o painel remove a imagem do Storage (body: {path}).
export async function DELETE(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });
  const b = await request.json().catch(() => null);
  if (typeof b?.path !== "string" || !CAMINHO_OK.test(b.path))
    return NextResponse.json({ error: "path inválido" }, { status: 400 });
  await db.storage.from(BUCKET).remove([b.path]);
  return NextResponse.json({ ok: true });
}
