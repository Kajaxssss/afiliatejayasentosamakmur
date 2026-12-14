import { redirect } from "next/navigation";
import DashboardClient from "@/components/DashboardClient";
import { isAuthenticatedSession } from "@/lib/auth";
import { getGitHubRepoMeta } from "@/lib/env";
import { listMarkdownFiles, type MarkdownFileEntry } from "@/lib/github";
import { DEFAULT_CATEGORIES } from "@/lib/slug";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authed = await isAuthenticatedSession();
  if (!authed) {
    redirect("/login");
  }

  const repoMeta = getGitHubRepoMeta();
  let initialFiles: MarkdownFileEntry[] = [];
  let initialCategories: string[] = [...DEFAULT_CATEGORIES];
  let initialError: string | null = null;

  try {
    const data = await listMarkdownFiles();
    initialFiles = data.files;
    initialCategories = data.categories;
  } catch (err) {
    initialError =
      err instanceof Error
        ? err.message
        : "Gagal terhubung ke GitHub. Periksa GITHUB_TOKEN di .env.";
  }

  return (
    <DashboardClient
      repoOwner={repoMeta.owner}
      repoName={repoMeta.repo}
      repoBranch={repoMeta.branch}
      initialFiles={initialFiles}
      initialCategories={initialCategories}
      initialError={initialError}
    />
  );
}
