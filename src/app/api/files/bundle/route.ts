import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedSession } from "@/lib/auth";
import { getRawFileFromRepo } from "@/lib/github";
import { validateMdPath } from "@/lib/slug";

export async function POST(req: NextRequest) {
  if (!(await isAuthenticatedSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { paths?: unknown };
    if (!Array.isArray(body.paths) || body.paths.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 file untuk digabungkan." },
        { status: 400 }
      );
    }

    const validatedPaths = body.paths
      .filter((p): p is string => typeof p === "string")
      .map((p) => validateMdPath(p));

    const uniquePaths = Array.from(new Set(validatedPaths)).slice(0, 50);

    const results = await Promise.all(
      uniquePaths.map(async (filePath) => {
        const file = await getRawFileFromRepo(filePath);
        return file;
      })
    );

    const foundFiles = results.filter(
      (f): f is NonNullable<typeof f> => f !== null
    );

    if (foundFiles.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada file valid yang ditemukan." },
        { status: 404 }
      );
    }

    const bundleText = foundFiles
      .map(
        (file) =>
          `<!-- === FILE: ${file.path} | KATEGORI: ${file.category} === -->\n${file.content.trimEnd()}`
      )
      .join("\n\n---\n\n");

    return NextResponse.json({
      count: foundFiles.length,
      bundle: `${bundleText}\n`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membuat bundle Markdown.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
