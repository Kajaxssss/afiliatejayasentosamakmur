"use client";

import { KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { ClipboardEvent, FormEvent, KeyboardEvent, useRef, useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  async function submitCode(code: string) {
    if (loading || code.length !== 6) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || "Kode TOTP tidak valid.");
        setDigits(["", "", "", "", "", ""]);
        inputsRef.current[0]?.focus();
        setLoading(false);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Koneksi gagal. Pastikan server berjalan.");
      setLoading(false);
    }
  }

  function handleChange(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Jika user menempel/mengetik lebih dari 1 angka sekaligus
    if (clean.length > 1) {
      const sliced = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      sliced.forEach((char, idx) => {
        next[idx] = char;
      });
      setDigits(next);
      const focusIdx = Math.min(sliced.length, 5);
      inputsRef.current[focusIdx]?.focus();
      if (sliced.length === 6) {
        void submitCode(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    setError(null);

    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }

    const full = next.join("");
    if (full.length === 6) {
      void submitCode(full);
    }
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    pasted.split("").forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    setError(null);
    const focusIdx = Math.min(pasted.length - 1, 5);
    inputsRef.current[Math.max(0, focusIdx)]?.focus();
    if (pasted.length === 6) {
      void submitCode(pasted);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const code = digits.join("");
    if (code.length !== 6) {
      setError("Masukkan 6 digit kode Authenticator.");
      return;
    }
    void submitCode(code);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090B0F] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-[#232A36] bg-[#11151C] p-7 shadow-2xl shadow-black/50">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#232A36] bg-[#181E28] text-sky-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-100">
            Voiceover Knowledge Base
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Masukkan 6 digit kode TOTP dari aplikasi Authenticator Anda.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex justify-between gap-2">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputsRef.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? "one-time-code" : "off"}
                maxLength={6}
                aria-label={`Digit ${idx + 1}`}
                autoFocus={idx === 0}
                disabled={loading}
                value={digit}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                className="h-13 w-11 rounded-xl border border-[#232A36] bg-[#090B0F] text-center font-mono text-xl font-semibold text-slate-100 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20 disabled:opacity-50"
              />
            ))}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || digits.join("").length !== 6}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memverifikasi...
              </>
            ) : (
              "Masuk ke Dashboard"
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Sesi aktif disimpan aman via HttpOnly cookie selama 7 hari.
        </p>
      </div>
    </main>
  );
}
