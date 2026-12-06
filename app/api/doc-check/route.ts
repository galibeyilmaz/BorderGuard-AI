import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { checkDocuments, normalizeExtractedDoc, type ExtractedDoc } from "@/lib/doc-check";
import { buildCheckSummary } from "@/lib/doc-extract";
import { bad, body } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  const rows = await repo().listDocChecks(u.companyId, u.role === "manager" ? { limit: 50 } : { userId: u.id, limit: 20 });
  return NextResponse.json({ checks: rows });
}

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("doc-check:" + u.id, 30, 10 * 60e3)) return bad("Çok fazla kontrol isteği, biraz bekleyin.", 429);

  const b = await body(req);
  const rawDocs = Array.isArray(b.docs) ? b.docs.slice(0, 12) : [];
  const docs = rawDocs
    .map((d, i) => normalizeExtractedDoc(d, i))
    .filter((d): d is ExtractedDoc => d !== null);
  if (!docs.length) return bad("Kontrol için en az bir belge gerekli.");

  const report = checkDocuments(docs);
  const summary = await buildCheckSummary(docs, report);
  const saved = await repo().insertDocCheck({
    companyId: u.companyId,
    userId: u.id,
    status: report.status,
    docCount: docs.length,
    errorCount: report.errorCount,
    warnCount: report.warnCount,
    docs,
    findings: report.findings,
    summary,
  });

  return NextResponse.json({
    id: saved.id,
    status: report.status,
    docCount: saved.docCount,
    errorCount: report.errorCount,
    warnCount: report.warnCount,
    okCount: report.okCount,
    docs,
    findings: report.findings,
    comparisons: report.comparisons,
    summary,
    createdAt: saved.createdAt,
  });
}
