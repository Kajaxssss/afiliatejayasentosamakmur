"use client";

import {
  BookOpen,
  Check,
  Columns2,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { MarkdownFileDetail, MarkdownFileEntry } from "@/lib/github";
import { buildMarkdownPath } from "@/lib/slug";

interface DashboardClientProps {
  repoOwner: string;
  repoName: string;
  repoBranch: string;
  initialFiles: MarkdownFileEntry[];
  initialCategories: string[];
  initialError: string | null;
}

type ViewMode = "split" | "edit" | "preview";

const STARTER_TEMPLATES: Record<string, (title: string) => string> = {
  blank: (title) => `# ${title}\n\n`,
  hook: (title) => `# ${title}

## Tujuan Hook
- Target audiens: ...
- Durasi ideal: 0–3 detik pertama
- Emosi utama: Penasaran / Relate / Kaget

## Variasi Kalimat Pembuka
1. "..."
2. "..."
3. "..."

## Catatan Intonasi & Tempo
- Tekankan kata kunci di detik pertama.
- Jeda singkat 0.3 detik sebelum masuk ke isi utama.
`,
  script: (title) => `# ${title}

## Struktur Voiceover
- **Hook (0–3s):** ...
- **Problem / Agitasi (3–10s):** ...
- **Solusi / Produk (10–22s):** ...
- **CTA (22–30s):** ...

## Naskah Lengkap
> Tulis naskah siap baca di sini...

## Arahan Suara
- Nada: Ramah, meyakinkan, tidak terlalu cepat
- Kecepatan: ~140 kata/menit
`,
  style: (title) => `# ${title}

## Karakter Vokal
- **Tone:** ...
- **Pace:** ...
- **Artikulasi:** ...

## Kata yang Dihindari & Pengganti
| Hindari | Gunakan |
| --- | --- |
| ... | ... |

## Contoh Penerapan
- ...
`,
};

export default function DashboardClient({
  repoOwner,
  repoName,
  repoBranch,
  initialFiles,
  initialCategories,
  initialError,
}: DashboardClientProps) {
  const router = useRouter();

  const [files, setFiles] = useState<MarkdownFileEntry[]>(initialFiles);
  const [categories, setCategories] = useState<string[]>(initialCategories);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const [selectedFile, setSelectedFile] = useState<MarkdownFileDetail | null>(
    null
  );
  const [editorContent, setEditorContent] = useState("");
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Copy states
  const [copiedLlmsUrl, setCopiedLlmsUrl] = useState(false);
  const [copiedRawPath, setCopiedRawPath] = useState<string | null>(null);
  const [bundleSelection, setBundleSelection] = useState<Set<string>>(
    new Set()
  );
  const [copyingBundle, setCopyingBundle] = useState(false);

  // Modals & toast
  const [createOpen, setCreateOpen] = useState(false);
  const [newCategoryMode, setNewCategoryMode] = useState<"existing" | "new">(
    "existing"
  );
  const [newCategory, setNewCategory] = useState(
    initialCategories[0] || "hooks"
  );
  const [customCategory, setCustomCategory] = useState("");
  const [newFilename, setNewFilename] = useState("");
  const [newTemplate, setNewTemplate] = useState<string>("hook");
  const [creating, setCreating] = useState(false);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = useCallback(
    (type: "success" | "error", message: string) => {
      setToast({ type, message });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (initialError) {
      showToast("error", initialError);
    }
  }, [initialError, showToast]);

  const isDirty = useMemo(() => {
    if (!selectedFile) return false;
    return editorContent !== selectedFile.content;
  }, [selectedFile, editorContent]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      const matchCat =
        activeCategory === "all" || file.category === activeCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        file.title.toLowerCase().includes(q) ||
        file.name.toLowerCase().includes(q) ||
        file.path.toLowerCase().includes(q) ||
        file.category.toLowerCase().includes(q)
      );
    });
  }, [files, activeCategory, searchQuery]);

  const previewNewPath = useMemo(() => {
    const cat = newCategoryMode === "new" ? customCategory : newCategory;
    if (!cat.trim() || !newFilename.trim()) return null;
    try {
      return buildMarkdownPath(cat, newFilename);
    } catch {
      return null;
    }
  }, [newCategoryMode, customCategory, newCategory, newFilename]);

  const refreshList = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/files", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        files?: MarkdownFileEntry[];
        categories?: string[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar file.");
      }
      setFiles(data.files || []);
      setCategories(data.categories || ["hooks", "style", "scripts"]);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal menyegarkan data."
      );
    } finally {
      setRefreshing(false);
    }
  }, [router, showToast]);

  const openFile = useCallback(
    async (filePath: string) => {
      if (
        isDirty &&
        !window.confirm(
          "Perubahan belum disimpan. Tetap buka file lain dan buang perubahan?"
        )
      ) {
        return;
      }

      setLoadingFilePath(filePath);
      try {
        const res = await fetch(
          `/api/files/item?path=${encodeURIComponent(filePath)}`,
          { cache: "no-store" }
        );
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = (await res.json()) as {
          file?: MarkdownFileDetail;
          error?: string;
        };
        if (!res.ok || !data.file) {
          throw new Error(data.error || "Gagal membaca file.");
        }
        setSelectedFile(data.file);
        setEditorContent(data.file.content);
        setMobileSidebarOpen(false);
      } catch (err) {
        showToast(
          "error",
          err instanceof Error ? err.message : "Gagal membuka file."
        );
      } finally {
        setLoadingFilePath(null);
      }
    },
    [isDirty, router, showToast]
  );

  const handleSave = useCallback(async () => {
    if (!selectedFile || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/files/item", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: selectedFile.path,
          content: editorContent,
          sha: selectedFile.sha,
        }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        file?: MarkdownFileDetail;
        error?: string;
      };
      if (!res.ok || !data.file) {
        throw new Error(data.error || "Gagal menyimpan file.");
      }

      setSelectedFile(data.file);
      setEditorContent(data.file.content);
      setFiles((prev) =>
        prev.map((item) =>
          item.path === data.file!.path
            ? {
                ...item,
                sha: data.file!.sha,
                title: data.file!.title,
                size: data.file!.size,
              }
            : item
        )
      );
      showToast("success", "Disimpan ke GitHub & llms.txt diperbarui.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal menyimpan perubahan."
      );
    } finally {
      setSaving(false);
    }
  }, [selectedFile, saving, editorContent, router, showToast]);

  // Shortcut Ctrl+S / Cmd+S untuk menyimpan
  useEffect(() => {
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        if (selectedFile) {
          e.preventDefault();
          void handleSave();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedFile, handleSave]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (creating) return;

    const chosenCategory =
      newCategoryMode === "new" ? customCategory.trim() : newCategory.trim();
    if (!chosenCategory || !newFilename.trim()) {
      showToast("error", "Kategori dan nama file wajib diisi.");
      return;
    }

    setCreating(true);
    try {
      const displayTitle = newFilename.replace(/\.md$/i, "").trim();
      const templateFn = STARTER_TEMPLATES[newTemplate] || STARTER_TEMPLATES.blank;
      const initialContent = templateFn(displayTitle);

      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: chosenCategory,
          filename: newFilename,
          content: initialContent,
        }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        file?: MarkdownFileDetail;
        error?: string;
      };
      if (!res.ok || !data.file) {
        throw new Error(data.error || "Gagal membuat file.");
      }

      const created = data.file;
      setFiles((prev) =>
        [...prev, created].sort((a, b) => a.path.localeCompare(b.path))
      );
      setCategories((prev) =>
        Array.from(new Set([...prev, created.category])).sort((a, b) =>
          a.localeCompare(b)
        )
      );
      setSelectedFile(created);
      setEditorContent(created.content);
      setActiveCategory(created.category);
      setCreateOpen(false);
      setNewFilename("");
      setCustomCategory("");
      setNewCategoryMode("existing");
      setNewCategory(created.category);
      showToast("success", `File ${created.path} dibuat & llms.txt diperbarui.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal membuat file."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!selectedFile || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/files/item", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: selectedFile.path,
          sha: selectedFile.sha,
        }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus file.");
      }

      const deletedPath = selectedFile.path;
      setFiles((prev) => prev.filter((item) => item.path !== deletedPath));
      setBundleSelection((prev) => {
        const next = new Set(prev);
        next.delete(deletedPath);
        return next;
      });
      setSelectedFile(null);
      setEditorContent("");
      setDeleteConfirmOpen(false);
      showToast("success", `File ${deletedPath} dihapus & llms.txt diperbarui.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal menghapus file."
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleCopyLlmsUrl() {
    const url = `${window.location.origin}/llms.txt`;
    await navigator.clipboard.writeText(url);
    setCopiedLlmsUrl(true);
    showToast("success", "URL llms.txt disalin ke clipboard.");
    setTimeout(() => setCopiedLlmsUrl(false), 2000);
  }

  async function handleCopyRaw(filePath: string) {
    try {
      let textToCopy = "";
      if (selectedFile && selectedFile.path === filePath) {
        textToCopy = editorContent;
      } else {
        const res = await fetch(
          `/api/files/item?path=${encodeURIComponent(filePath)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          file?: MarkdownFileDetail;
          error?: string;
        };
        if (!res.ok || !data.file) {
          throw new Error(data.error || "Gagal menyalin file.");
        }
        textToCopy = data.file.content;
      }

      await navigator.clipboard.writeText(textToCopy);
      setCopiedRawPath(filePath);
      showToast("success", `Isi mentah ${filePath} disalin.`);
      setTimeout(() => {
        setCopiedRawPath((curr) => (curr === filePath ? null : curr));
      }, 2000);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal menyalin konten raw."
      );
    }
  }

  function toggleBundleItem(filePath: string) {
    setBundleSelection((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  }

  function toggleSelectAllFiltered() {
    if (filteredFiles.length === 0) return;
    const allSelected = filteredFiles.every((f) =>
      bundleSelection.has(f.path)
    );
    setBundleSelection((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filteredFiles.forEach((f) => next.delete(f.path));
      } else {
        filteredFiles.forEach((f) => next.add(f.path));
      }
      return next;
    });
  }

  async function handleCopyBundle() {
    if (bundleSelection.size === 0 || copyingBundle) return;
    setCopyingBundle(true);
    try {
      const res = await fetch("/api/files/bundle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: Array.from(bundleSelection) }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        count?: number;
        bundle?: string;
        error?: string;
      };
      if (!res.ok || !data.bundle) {
        throw new Error(data.error || "Gagal menggabungkan file.");
      }
      await navigator.clipboard.writeText(data.bundle);
      showToast(
        "success",
        `${data.count} file berhasil digabung & disalin ke clipboard!`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Gagal Copy Bundle."
      );
    } finally {
      setCopyingBundle(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  function handleTextareaKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated =
        editorContent.substring(0, start) +
        "  " +
        editorContent.substring(end);
      setEditorContent(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  }

  const allFilteredChecked =
    filteredFiles.length > 0 &&
    filteredFiles.every((f) => bundleSelection.has(f.path));

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#090B0F] text-slate-100">
      {/* Top Navbar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#232A36] bg-[#11151C] px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#232A36] bg-[#181E28] text-slate-300 hover:text-white lg:hidden"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/25">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold tracking-tight text-slate-100">
                  Voiceover KB
                </span>
                <span className="hidden rounded-md border border-[#232A36] bg-[#090B0F] px-2 py-0.5 font-mono text-[11px] text-slate-400 sm:inline-block">
                  {repoOwner}/{repoName} · {repoBranch}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLlmsUrl}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#232A36] bg-[#181E28] px-2.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:text-white sm:px-3"
            title="Salin URL publik llms.txt untuk AI"
          >
            {copiedLlmsUrl ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-sky-400" />
            )}
            <span className="hidden sm:inline">
              {copiedLlmsUrl ? "URL Tersalin" : "Copy URL llms.txt"}
            </span>
            <span className="sm:hidden">llms.txt</span>
          </button>

          <a
            href="/llms.txt"
            target="_blank"
            rel="noreferrer"
            className="hidden h-9 w-9 items-center justify-center rounded-lg border border-[#232A36] bg-[#181E28] text-slate-400 transition hover:text-slate-100 sm:inline-flex"
            title="Buka /llms.txt"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Buat Baru</span>
          </button>

          <button
            type="button"
            onClick={refreshList}
            disabled={refreshing}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#232A36] bg-[#181E28] text-slate-300 transition hover:text-white disabled:opacity-50"
            title="Sinkronkan ulang dari GitHub"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#232A36] bg-[#181E28] text-slate-400 transition hover:border-rose-500/40 hover:text-rose-400"
            title="Keluar"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Mobile backdrop */}
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 z-20 bg-black/60 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-14 left-0 z-30 flex w-80 max-w-[85vw] flex-col border-r border-[#232A36] bg-[#11151C] transition-transform duration-200 lg:static lg:inset-auto lg:translate-x-0 ${
            mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* Search & Category Filter */}
          <div className="space-y-3 border-b border-[#232A36] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari referensi atau kategori..."
                className="h-9 w-full rounded-lg border border-[#232A36] bg-[#090B0F] pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500/60"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  activeCategory === "all"
                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                    : "bg-[#181E28] text-slate-400 border border-[#232A36] hover:text-slate-200"
                }`}
              >
                Semua ({files.length})
              </button>
              {categories.map((cat) => {
                const count = files.filter((f) => f.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                      activeCategory === cat
                        ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                        : "bg-[#181E28] text-slate-400 border border-[#232A36] hover:text-slate-200"
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bundle selection bar header */}
          <div className="flex items-center justify-between border-b border-[#232A36] px-3.5 py-2 text-[11px] text-slate-400">
            <label className="flex cursor-pointer items-center gap-2 select-none hover:text-slate-200">
              <input
                type="checkbox"
                checked={allFilteredChecked}
                onChange={toggleSelectAllFiltered}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-[#090B0F] accent-sky-500"
              />
              <span>Pilih semua ({filteredFiles.length})</span>
            </label>
            {bundleSelection.size > 0 && (
              <button
                type="button"
                onClick={() => setBundleSelection(new Set())}
                className="text-slate-400 hover:text-slate-200"
              >
                Reset ({bundleSelection.size})
              </button>
            )}
          </div>

          {/* File List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredFiles.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <FolderOpen className="mx-auto mb-2 h-7 w-7 text-slate-600" />
                <p className="text-xs text-slate-400">
                  {files.length === 0
                    ? "Belum ada file .md di folder md/."
                    : "Tidak ada file yang cocok dengan pencarian."}
                </p>
              </div>
            ) : (
              filteredFiles.map((file) => {
                const isSelected = selectedFile?.path === file.path;
                const isChecked = bundleSelection.has(file.path);
                const isCopyingThis = copiedRawPath === file.path;
                const isLoadingThis = loadingFilePath === file.path;

                return (
                  <div
                    key={file.path}
                    className={`group flex items-start gap-2 rounded-xl border p-2.5 transition ${
                      isSelected
                        ? "border-sky-500/40 bg-sky-500/10"
                        : "border-transparent bg-transparent hover:border-[#232A36] hover:bg-[#181E28]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleBundleItem(file.path)}
                      aria-label={`Pilih ${file.name} untuk bundle`}
                      className="mt-1 h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-slate-600 bg-[#090B0F] accent-sky-500"
                    />

                    <button
                      type="button"
                      onClick={() => void openFile(file.path)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium text-slate-100">
                          {file.title}
                        </span>
                        {isLoadingThis && (
                          <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-400" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="rounded bg-[#090B0F] px-1.5 py-0.5 font-mono text-[10px] text-sky-400/90">
                          {file.category}
                        </span>
                        <span className="truncate font-mono text-[10px] text-slate-500">
                          {file.name}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyRaw(file.path)}
                      title="Copy Raw Markdown"
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#232A36] bg-[#090B0F] px-2 text-[10px] font-medium text-slate-300 transition hover:border-sky-500/50 hover:text-white"
                    >
                      {isCopyingThis ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span className="text-emerald-400">Raw</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy Raw</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Copy Bundle Footer Bar */}
          {bundleSelection.size > 0 && (
            <div className="border-t border-[#232A36] bg-[#0D1017] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {bundleSelection.size} file dipilih
                </span>
                <button
                  type="button"
                  onClick={handleCopyBundle}
                  disabled={copyingBundle}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {copyingBundle ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Layers className="h-3.5 w-3.5" />
                  )}
                  Copy Bundle
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* Main Editor & Preview Area */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#090B0F]">
          {!selectedFile ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#232A36] bg-[#11151C] text-sky-400">
                <FileCode2 className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-100">
                Pilih atau buat dokumen referensi voiceover
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Setiap perubahan otomatis di-commit ke GitHub dan memperbarui{" "}
                <code className="rounded bg-[#181E28] px-1.5 py-0.5 font-mono text-sky-300">
                  /llms.txt
                </code>{" "}
                agar dapat langsung dibaca oleh ChatGPT, Claude, atau Gemini.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-sky-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Buat Catatan Baru
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#232A36] bg-[#11151C] px-4 text-xs font-medium text-slate-200 lg:hidden"
                >
                  <FolderOpen className="h-4 w-4" />
                  Lihat Daftar File ({files.length})
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Editor Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232A36] bg-[#11151C] px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-mono text-xs text-slate-300">
                    {selectedFile.path}
                  </span>
                  {isDirty && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300 border border-amber-500/30">
                      Belum disimpan
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* View Mode Switcher */}
                  <div className="inline-flex rounded-lg border border-[#232A36] bg-[#090B0F] p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("edit")}
                      className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
                        viewMode === "edit"
                          ? "bg-[#181E28] text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Pencil className="h-3 w-3" />
                      <span className="hidden sm:inline">Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("split")}
                      className={`hidden h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition md:inline-flex ${
                        viewMode === "split"
                          ? "bg-[#181E28] text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Columns2 className="h-3 w-3" />
                      <span>Split</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("preview")}
                      className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
                        viewMode === "preview"
                          ? "bg-[#181E28] text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      <span className="hidden sm:inline">Preview</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyRaw(selectedFile.path)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#232A36] bg-[#181E28] px-2.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50"
                  >
                    {copiedRawPath === selectedFile.path ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">Copy Raw</span>
                  </button>

                  <a
                    href={`/raw/${selectedFile.path}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#232A36] bg-[#181E28] text-slate-400 transition hover:text-slate-100"
                    title="Buka endpoint publik /raw"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>

                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || !isDirty}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>{saving ? "Menyimpan..." : "Simpan"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 transition hover:bg-rose-500/20"
                    title="Hapus file"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Split View Body */}
              <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2">
                {viewMode !== "preview" && (
                  <div
                    className={`flex min-h-0 flex-col border-b border-[#232A36] bg-[#0D1017] md:border-r md:border-b-0 ${
                      viewMode === "edit" ? "md:col-span-2" : ""
                    }`}
                  >
                    <div className="border-b border-[#232A36]/70 px-4 py-1.5 text-[11px] font-medium text-slate-500">
                      Editor Markdown
                    </div>
                    <textarea
                      value={editorContent}
                      onChange={(e) => setEditorContent(e.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      spellCheck={false}
                      placeholder="Tulis markdown di sini..."
                      className="min-h-0 flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-slate-200 outline-none sm:p-5"
                    />
                  </div>
                )}

                {viewMode !== "edit" && (
                  <div
                    className={`flex min-h-0 flex-col overflow-hidden bg-[#090B0F] ${
                      viewMode === "preview" ? "md:col-span-2" : ""
                    }`}
                  >
                    <div className="border-b border-[#232A36]/70 px-4 py-1.5 text-[11px] font-medium text-slate-500">
                      Live Preview
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                      <article className="md-preview mx-auto max-w-3xl">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {editorContent || "*Dokumen masih kosong.*"}
                        </ReactMarkdown>
                      </article>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#232A36] bg-[#11151C] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">
                Buat File Markdown Baru
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#181E28] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">
                    Kategori (Folder)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewCategoryMode((m) =>
                        m === "existing" ? "new" : "existing"
                      )
                    }
                    className="text-[11px] font-medium text-sky-400 hover:text-sky-300"
                  >
                    {newCategoryMode === "existing"
                      ? "+ Buat kategori baru"
                      : "Pilih kategori ada"}
                  </button>
                </div>

                {newCategoryMode === "existing" ? (
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#232A36] bg-[#090B0F] px-3 text-xs text-slate-100 outline-none focus:border-sky-500"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Contoh: cta-shopee atau produk-skincare"
                    className="h-10 w-full rounded-lg border border-[#232A36] bg-[#090B0F] px-3 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
                    required
                  />
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Nama File / Judul
                </label>
                <input
                  type="text"
                  value={newFilename}
                  onChange={(e) => setNewFilename(e.target.value)}
                  placeholder="Contoh: Hook Viral 3 Detik"
                  className="h-10 w-full rounded-lg border border-[#232A36] bg-[#090B0F] px-3 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
                  required
                />
                {previewNewPath && (
                  <p className="mt-1.5 font-mono text-[11px] text-sky-400">
                    Path: {previewNewPath}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Template Awal
                </label>
                <select
                  value={newTemplate}
                  onChange={(e) => setNewTemplate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#232A36] bg-[#090B0F] px-3 text-xs text-slate-100 outline-none focus:border-sky-500"
                >
                  <option value="hook">Template Hook Voiceover</option>
                  <option value="script">Template Script Voiceover</option>
                  <option value="style">Template Gaya & Intonasi</option>
                  <option value="blank">Kosong (Hanya Judul H1)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-lg border border-[#232A36] bg-[#181E28] px-4 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating || !previewNewPath}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-500 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Buat & Commit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmOpen && selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#232A36] bg-[#11151C] p-5 shadow-2xl">
            <h2 className="text-sm font-semibold text-slate-100">
              Hapus File Markdown?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              File{" "}
              <code className="rounded bg-[#090B0F] px-1.5 py-0.5 font-mono text-rose-300">
                {selectedFile.path}
              </code>{" "}
              akan dihapus dari repository GitHub dan{" "}
              <code className="font-mono text-slate-300">llms.txt</code> akan
              diperbarui otomatis.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={deleting}
                className="h-9 rounded-lg border border-[#232A36] bg-[#181E28] px-4 text-xs font-medium text-slate-300 hover:text-white"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-500 px-4 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.type === "success"
              ? "border-emerald-500/30 bg-[#11151C] text-emerald-300"
              : "border-rose-500/30 bg-[#11151C] text-rose-300"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
