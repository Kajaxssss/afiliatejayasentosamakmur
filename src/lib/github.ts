import { getGitHubConfig } from "./env";
import {
  DEFAULT_CATEGORIES,
  extractMarkdownTitle,
  getCategoryFromPath,
  getFileNameFromPath,
  humanizeFileName,
} from "./slug";

export interface MarkdownFileEntry {
  path: string;
  name: string;
  category: string;
  title: string;
  sha: string;
  size: number;
}

export interface MarkdownFileDetail extends MarkdownFileEntry {
  content: string;
  htmlUrl?: string;
}

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}

interface GitHubContentResponse {
  name: string;
  path: string;
  sha: string;
  size: number;
  content: string;
  encoding: string;
  html_url?: string;
}

function encodeGitHubPath(filePath: string): string {
  return filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\n/g, "");
  return Buffer.from(cleaned, "base64").toString("utf-8");
}

function encodeUtf8Base64(text: string): string {
  return Buffer.from(text, "utf-8").toString("base64");
}

async function githubFetch(
  endpoint: string,
  init: RequestInit = {}
): Promise<Response> {
  const { token, owner, repo } = getGitHubConfig();
  const url = `https://api.github.com/repos/${owner}/${repo}${endpoint}`;

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/vnd.github+json");
  headers.set("X-GitHub-Api-Version", "2022-11-28");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });
}

async function parseGitHubError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    if (data?.message) {
      return `${fallback}: ${data.message}`;
    }
  } catch {
    // Abaikan error parsing JSON
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function listMarkdownFiles(): Promise<{
  files: MarkdownFileEntry[];
  categories: string[];
}> {
  const { branch } = getGitHubConfig();
  const res = await githubFetch(
    `/git/trees/${encodeURIComponent(branch)}?recursive=1`
  );

  // Repo kosong atau branch belum ada commit
  if (res.status === 404 || res.status === 409) {
    return {
      files: [],
      categories: [...DEFAULT_CATEGORIES],
    };
  }

  if (!res.ok) {
    throw new Error(await parseGitHubError(res, "Gagal membaca tree GitHub"));
  }

  const data = (await res.json()) as { tree?: GitHubTreeItem[] };
  const tree = data.tree || [];

  const files: MarkdownFileEntry[] = [];
  const categorySet = new Set<string>(DEFAULT_CATEGORIES);

  for (const item of tree) {
    if (
      item.type === "blob" &&
      item.path.startsWith("md/") &&
      item.path.toLowerCase().endsWith(".md")
    ) {
      const category = getCategoryFromPath(item.path);
      categorySet.add(category);
      files.push({
        path: item.path,
        name: getFileNameFromPath(item.path),
        category,
        title: humanizeFileName(item.path),
        sha: item.sha,
        size: item.size || 0,
      });
    } else if (
      item.type === "tree" &&
      item.path.startsWith("md/") &&
      item.path !== "md"
    ) {
      const cat = item.path.replace(/^md\//, "");
      if (cat) categorySet.add(cat);
    }
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b));

  return { files, categories };
}

export async function getRawFileFromRepo(
  filePath: string
): Promise<MarkdownFileDetail | null> {
  const { branch } = getGitHubConfig();
  const res = await githubFetch(
    `/contents/${encodeGitHubPath(filePath)}?ref=${encodeURIComponent(branch)}`
  );

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new Error(
      await parseGitHubError(res, `Gagal mengambil file ${filePath}`)
    );
  }

  const data = (await res.json()) as GitHubContentResponse;
  const content = decodeBase64Utf8(data.content || "");

  return {
    path: data.path,
    name: getFileNameFromPath(data.path),
    category: filePath.startsWith("md/")
      ? getCategoryFromPath(data.path)
      : "root",
    title: extractMarkdownTitle(content, data.path),
    sha: data.sha,
    size: data.size,
    content,
    htmlUrl: data.html_url,
  };
}

async function getBlobTextBySha(sha: string): Promise<string | null> {
  const res = await githubFetch(`/git/blobs/${encodeURIComponent(sha)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { content?: string; encoding?: string };
  if (!data.content) return "";
  if (data.encoding === "base64") {
    return decodeBase64Utf8(data.content);
  }
  return data.content;
}

export async function putFileToRepo(params: {
  path: string;
  content: string;
  message: string;
  sha?: string;
}): Promise<{ sha: string; path: string }> {
  const { branch } = getGitHubConfig();
  let targetSha = params.sha;

  // Jika sha tidak diberikan (misal saat update llms.txt), cek dulu apakah file sudah ada
  if (!targetSha) {
    const existing = await getRawFileFromRepo(params.path);
    if (existing) {
      targetSha = existing.sha;
    }
  }

  const body: Record<string, string> = {
    message: params.message,
    content: encodeUtf8Base64(params.content),
    branch,
  };
  if (targetSha) {
    body.sha = targetSha;
  }

  const res = await githubFetch(`/contents/${encodeGitHubPath(params.path)}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(
      await parseGitHubError(res, `Gagal menyimpan file ${params.path}`)
    );
  }

  const data = (await res.json()) as {
    content: { sha: string; path: string };
  };
  return {
    sha: data.content.sha,
    path: data.content.path,
  };
}

export async function deleteFileFromRepo(params: {
  path: string;
  sha?: string;
  message: string;
}): Promise<void> {
  const { branch } = getGitHubConfig();
  let targetSha = params.sha;

  if (!targetSha) {
    const existing = await getRawFileFromRepo(params.path);
    if (!existing) {
      throw new Error(`File ${params.path} tidak ditemukan di repository.`);
    }
    targetSha = existing.sha;
  }

  const res = await githubFetch(`/contents/${encodeGitHubPath(params.path)}`, {
    method: "DELETE",
    body: JSON.stringify({
      message: params.message,
      sha: targetSha,
      branch,
    }),
  });

  if (!res.ok) {
    throw new Error(
      await parseGitHubError(res, `Gagal menghapus file ${params.path}`)
    );
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function next(): Promise<void> {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current]);
    }
  }

  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    () => next()
  );
  await Promise.all(runners);
  return results;
}

export async function generateLlmsTxtContent(
  baseUrl: string,
  overrides?: {
    upsert?: { path: string; content: string; sha?: string };
    deletedPath?: string;
  }
): Promise<string> {
  const { owner, repo, branch } = getGitHubConfig();
  const { files } = await listMarkdownFiles();

  const fileMap = new Map<string, MarkdownFileEntry>();
  for (const f of files) {
    fileMap.set(f.path, f);
  }

  if (overrides?.deletedPath) {
    fileMap.delete(overrides.deletedPath);
  }

  if (overrides?.upsert) {
    const { path, content, sha } = overrides.upsert;
    fileMap.set(path, {
      path,
      name: getFileNameFromPath(path),
      category: getCategoryFromPath(path),
      title: extractMarkdownTitle(content, path),
      sha: sha || "",
      size: Buffer.byteLength(content, "utf-8"),
    });
  }

  const entries = Array.from(fileMap.values()).sort((a, b) =>
    a.path.localeCompare(b.path)
  );

  // Ambil judul H1 dari tiap file Markdown agar llms.txt akurat
  const resolvedEntries = await mapWithConcurrency(entries, 8, async (entry) => {
    if (overrides?.upsert && entry.path === overrides.upsert.path) {
      return entry;
    }
    if (!entry.sha) return entry;

    try {
      const raw = await getBlobTextBySha(entry.sha);
      if (raw !== null) {
        return {
          ...entry,
          title: extractMarkdownTitle(raw, entry.path),
        };
      }
    } catch {
      // Fallback ke humanizeFileName
    }
    return entry;
  });

  const grouped = new Map<string, MarkdownFileEntry[]>();
  for (const item of resolvedEntries) {
    const list = grouped.get(item.category) || [];
    list.push(item);
    grouped.set(item.category, list);
  }

  const cleanBase = baseUrl.replace(/\/+$/, "");
  const lines: string[] = [
    "# Voiceover Referensi — AI Knowledge Base",
    "",
    `> Kumpulan referensi perancangan voiceover dalam format Markdown dari repository \`${owner}/${repo}\` (branch \`${branch}\`).`,
    "",
    `Total dokumen: ${resolvedEntries.length}`,
    "",
  ];

  if (resolvedEntries.length === 0) {
    lines.push(
      "## Dokumen",
      "",
      "_Belum ada file referensi `.md` di dalam folder `md/`._",
      ""
    );
  } else {
    const sortedCategories = Array.from(grouped.keys()).sort((a, b) =>
      a.localeCompare(b)
    );
    for (const category of sortedCategories) {
      lines.push(`## ${category}`, "");
      const catFiles = grouped.get(category) || [];
      for (const file of catFiles) {
        const rawUrl = `${cleanBase}/raw/${file.path}`;
        lines.push(`- [${file.title}](${rawUrl}): Kategori \`${category}\` (\`${file.path}\`)`);
      }
      lines.push("");
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

export async function syncLlmsTxt(
  baseUrl: string,
  overrides?: {
    upsert?: { path: string; content: string; sha?: string };
    deletedPath?: string;
  }
): Promise<string> {
  const llmsContent = await generateLlmsTxtContent(baseUrl, overrides);
  await putFileToRepo({
    path: "llms.txt",
    content: llmsContent,
    message: "chore: auto-update llms.txt",
  });
  return llmsContent;
}
