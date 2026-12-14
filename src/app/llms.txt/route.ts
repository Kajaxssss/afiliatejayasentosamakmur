import { NextRequest, NextResponse } from "next/server";
import { resolvePublicBaseUrl } from "@/lib/env";
import { generateLlmsTxtContent, getRawFileFromRepo } from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const existing = await getRawFileFromRepo("llms.txt");
    const content = existing
      ? existing.content
      : await generateLlmsTxtContent(resolvePublicBaseUrl(req));

    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat llms.txt";
    return new NextResponse(`# Error\n\n${message}\n`, {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
