import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  recordFailedLoginAttempt,
  verifyTotpCode,
} from "@/lib/totp";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rateCheck = checkLoginRateLimit(ip);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${rateCheck.retryAfterSeconds} detik.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as { code?: unknown };
    const code = typeof body.code === "string" ? body.code : "";

    const valid = verifyTotpCode(code);
    if (!valid) {
      recordFailedLoginAttempt(ip);
      return NextResponse.json(
        { error: "Kode 6 digit salah atau sudah kedaluwarsa." },
        { status: 401 }
      );
    }

    clearLoginAttempts(ip);
    const token = await createSessionToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan saat verifikasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
