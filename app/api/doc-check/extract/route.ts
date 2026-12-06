import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { DOC_TYPE_LIST, type DocType, type ExtractedDoc } from "@/lib/doc-check";
import { extractDocFromUpload, MAX_UPLOAD_FILES } from "@/lib/doc-extract";
import { bad } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("doc-extract:" + u.id, 30, 10 * 60e3)) return bad("Çok hızlı belge yükleniyor, biraz bekleyin.", 429);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad("Geçersiz form verisi.");
  }

  const rawHint = form.get("hintType");
  const hintType = typeof rawHint === "string" && DOC_TYPE_LIST.includes(rawHint as DocType) ? (rawHint as DocType) : undefined;
  const entries = [...form.getAll("files"), ...form.getAll("file")].filter((x): x is File => x instanceof File);
  if (!entries.length) return bad("En az bir fotoğraf (JPG/PNG/WebP) veya PDF seçin.");
  if (entries.length > MAX_UPLOAD_FILES) return bad(`Tek seferde en fazla ${MAX_UPLOAD_FILES} belge yüklenebilir.`);

  const docs: ExtractedDoc[] = [];
  const notes: string[] = [];
  const errors: string[] = [];

  for (const file of entries) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const out = await extractDocFromUpload({ filename: file.name, bytes, hintType });
    if (!out.ok) {
      errors.push(`${file.name}: ${out.error}`);
      continue;
    }
    docs.push(out.doc);
    if (out.note && !notes.includes(out.note)) notes.push(out.note);
  }

  if (!docs.length) return bad(errors[0] || "Belgeler okunamadı.");
  return NextResponse.json({ docs, notes, errors });
}
