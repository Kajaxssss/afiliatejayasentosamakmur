import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedSession } from "@/lib/auth";
import { resolvePublicBaseUrl } from "@/lib/env";
import {
  deleteFileFromRepo,
  getRawFileFromRepo,
  putFileToRepo,
  syncLlmsTxt,
} from "@/lib/github";
import {
  extractMarkdownTitle,
  getCategoryFromPath,
  getFileNameFromPath,
  validateMdPath,
} from "@/lib/slug";

export async function GET(req: NextRequest) {
  if (!(await isAuthenticatedSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rawPath = req.nextUrl.searchParams.get("path") || "";
    const filePath = validateMdPath(rawPath);
    const file = await getRawFileFromRepo(filePath);

    if (!file) {
      return NextResponse.json(
        { error: "File tidak ditemukan di GitHub." },
        { status: 404 }
      );
    }

    return NextResponse.json({ file });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membaca file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await isAuthenticatedSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      path?: unknown;
      content?: unknown;
      sha?: unknown;
    };

    const rawPath = typeof body.path === "string" ? body.path : "";
    const content = typeof body.content === "string" ? body.content : "";
    const sha = typeof body.sha === "string" ? body.sha : undefined;

    const filePath = validateMdPath(rawPath);

    const saved = await putFileToRepo({
      path: filePath,
      content,
      sha,
      message: `docs(kb): update ${filePath}`,
    });

    // Auto-update llms.txt di root repo
    const baseUrl = resolvePublicBaseUrl(req);
    await syncLlmsTxt(baseUrl, {
      upsert: {
        path: saved.path,
        content,
        sha: saved.sha,
      },
    });

    return NextResponse.json({
      file: {
        path: saved.path,
        name: getFileNameFromPath(saved.path),
        category: getCategoryFromPath(saved.path),
        title: extractMarkdownTitle(content, saved.path),
        sha: saved.sha,
        size: Buffer.byteLength(content, "utf-8"),
        content,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan perubahan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthenticatedSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      path?: unknown;
      sha?: unknown;
    };

    const rawPath = typeof body.path === "string" ? body.path : "";
    const sha = typeof body.sha === "string" ? body.sha : undefined;
    const filePath = validateMdPath(rawPath);

    await deleteFileFromRepo({
      path: filePath,
      sha,
      message: `chore(kb): delete ${filePath}`,
    });

    // Auto-update llms.txt di root repo
    const baseUrl = resolvePublicBaseUrl(req);
    await syncLlmsTxt(baseUrl, { deletedPath: filePath });

    return NextResponse.json({ ok: true, deletedPath: filePath });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghapus file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
