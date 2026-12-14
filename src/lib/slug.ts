export const DEFAULT_CATEGORIES = ["hooks", "style", "scripts"] as const;

export function slugifySegment(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildMarkdownPath(
  categoryInput: string,
  filenameInput: string
): string {
  const categoryParts = categoryInput
    .split("/")
    .map((part) => slugifySegment(part))
    .filter(Boolean);

  if (categoryParts.length === 0) {
    throw new Error("Nama kategori tidak valid.");
  }

  const rawName = filenameInput.replace(/\.md$/i, "");
  const fileSlug = slugifySegment(rawName);
  if (!fileSlug) {
    throw new Error("Nama file tidak valid.");
  }

  return `md/${categoryParts.join("/")}/${fileSlug}.md`;
}

export function validateMdPath(rawPath: string): string {
  const cleaned = rawPath.replace(/\\/g, "/").replace(/^\/+/, "").trim();

  if (!cleaned || cleaned.includes("..") || cleaned.includes("//")) {
    throw new Error("Path file tidak valid.");
  }

  const normalized = cleaned.startsWith("md/") ? cleaned : `md/${cleaned}`;
  if (!normalized.toLowerCase().endsWith(".md")) {
    throw new Error("Hanya file berformat .md yang diizinkan.");
  }

  const segments = normalized.split("/");
  if (segments.length < 2) {
    throw new Error("Path file harus berada di dalam folder md/.");
  }

  for (const seg of segments) {
    if (!seg || seg.startsWith(".") || !/^[a-zA-Z0-9._-]+$/.test(seg)) {
      throw new Error(`Segmen path tidak valid: ${seg}`);
    }
  }

  return normalized;
}

export function getCategoryFromPath(filePath: string): string {
  const clean = filePath.replace(/^md\//, "");
  const parts = clean.split("/");
  if (parts.length <= 1) {
    return "umum";
  }
  return parts.slice(0, -1).join("/");
}

export function getFileNameFromPath(filePath: string): string {
  const parts = filePath.split("/");
  return parts[parts.length - 1] || filePath;
}

export function humanizeFileName(filePath: string): string {
  const name = getFileNameFromPath(filePath).replace(/\.md$/i, "");
  return name
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function extractMarkdownTitle(
  content: string,
  fallbackPath: string
): string {
  const match = content.match(/^#\s+(.+)$/m);
  if (match && match[1]) {
    return match[1].replace(/[*_`~]/g, "").trim();
  }
  return humanizeFileName(fallbackPath);
}
