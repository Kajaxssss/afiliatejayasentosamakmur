import { NextRequest, NextResponse } from "next/server";
import { getRawFileFromRepo } from "@/lib/github";
import { validateMdPath } from "@/lib/slug";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    const rawPath = segments.map((s) => decodeURIComponent(s)).join("/");
    const validatedPath = validateMdPath(rawPath);

    const file = await getRawFileFromRepo(validatedPath);
    if (!file) {
      return new NextResponse("File markdown tidak ditemukan.", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    return new NextResponse(file.content, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Path file tidak valid.";
    return new NextResponse(message, {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
