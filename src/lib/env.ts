export interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

export function getGitHubConfig(): GitHubConfig {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    throw new Error(
      "GITHUB_TOKEN belum dikonfigurasi di environment variables."
    );
  }

  return {
    token,
    owner: process.env.GITHUB_OWNER?.trim() || "Kajaxssss",
    repo: process.env.GITHUB_REPO?.trim() || "afiliatejayasentosamakmur",
    branch: process.env.GITHUB_BRANCH?.trim() || "main",
  };
}

export function getGitHubRepoMeta(): Omit<GitHubConfig, "token"> {
  return {
    owner: process.env.GITHUB_OWNER?.trim() || "Kajaxssss",
    repo: process.env.GITHUB_REPO?.trim() || "afiliatejayasentosamakmur",
    branch: process.env.GITHUB_BRANCH?.trim() || "main",
  };
}

export function getTotpSecret(): string {
  const secret = process.env.TOTP_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "TOTP_SECRET belum dikonfigurasi. Jalankan `npm run generate-totp` terlebih dahulu."
    );
  }
  return secret;
}

export async function getSessionKeyBytes(): Promise<Uint8Array | null> {
  const raw =
    process.env.SESSION_SECRET?.trim() || process.env.TOTP_SECRET?.trim();
  if (!raw) {
    return null;
  }

  const data = new TextEncoder().encode(`vo-kb-session-v1:${raw}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(digest);
}

export function resolvePublicBaseUrl(req?: Request): string {
  const explicit =
    process.env.SITE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  if (req) {
    const forwardedHost = req.headers.get("x-forwarded-host");
    const host = forwardedHost || req.headers.get("host");
    if (host) {
      const forwardedProto = req.headers.get("x-forwarded-proto");
      const proto =
        forwardedProto ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  return "http://localhost:3000";
}
