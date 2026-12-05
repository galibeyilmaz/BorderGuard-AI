import { NextResponse } from "next/server";
import { llmEnabled, llmModel } from "@/lib/llm";
import { repo } from "@/lib/db";
export function GET() {
  return NextResponse.json({
    llm: llmEnabled(), model: llmEnabled() ? llmModel() : null,
    tts: !!process.env.ELEVENLABS_API_KEY,
    simli: !!(process.env.SIMLI_API_KEY && process.env.SIMLI_FACE_ID),
    db: repo().kind,
  });
}
