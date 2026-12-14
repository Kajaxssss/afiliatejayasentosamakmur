import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedSession } from "@/lib/auth";
import { resolvePublicBaseUrl } from "@/lib/env";
import {
  getRawFileFromRepo,
  listMarkdownFiles,
  putFileToRepo,
  syncLlmsTxt,
} from "@/lib/github";
import {
  buildMarkdownPath,
  extractMarkdownTitle,
  getCategoryFromPath,
  getFileNameFromPath,
} from "@/lib/slug";

export async function GET() {
  if (!(await isAuthenticatedSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await listMarkdownFiles();
    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat daftar file.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticatedSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      category?: unknown;
      filename?: unknown;
      content?: unknown;
    };

    const category = typeof body.category === "string" ? body.category : "";
    const filename = typeof body.filename === "string" ? body.filename : "";
    const content = typeof body.content === "string" ? body.content : "";

    const targetPath = buildMarkdownPath(category, filename);

    // Cek apakah file sudah ada agar tidak menimpa tanpa sengaja
    const existing = await getRawFileFromRepo(targetPath);
    if (existing) {
      return NextResponse.json(
        { error: `File ${targetPath} sudah ada. Pilih nama lain atau edit file yang ada.` },
        { status: 409 }
      );
    }

    const finalContent =
      content.trim().length > 0
        ? content
        : `# ${filename.replace(/\.md$/i, "").trim()}\n\nTulis referensi voiceover di sini...\n`;

    const saved = await putFileToRepo({
      path: targetPath,
      content: finalContent,
      message: `feat(kb): create ${targetPath}`,
    });

    // Auto-update llms.txt di root repo
    const baseUrl = resolvePublicBaseUrl(req);
    await syncLlmsTxt(baseUrl, {
      upsert: {
        path: saved.path,
        content: finalContent,
        sha: saved.sha,
      },
    });

    return NextResponse.json(
      {
        file: {
          path: saved.path,
          name: getFileNameFromPath(saved.path),
          category: getCategoryFromPath(saved.path),
          title: extractMarkdownTitle(finalContent, saved.path),
          sha: saved.sha,
          size: Buffer.byteLength(finalContent, "utf-8"),
          content: finalContent,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membuat file baru.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
