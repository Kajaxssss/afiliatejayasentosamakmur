import { authenticator } from "otplib";
import { getTotpSecret } from "./env";

// Izinkan selisih waktu ±1 langkah (30 detik) untuk toleransi jam perangkat
authenticator.options = {
  window: 1,
};

export function verifyTotpCode(code: string): boolean {
  const cleanCode = code.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return false;
  }

  const secret = getTotpSecret();
  return authenticator.verify({
    token: cleanCode,
    secret,
  });
}

// Rate limiter sederhana di memori per IP untuk mencegah brute-force 6 digit TOTP
interface AttemptRecord {
  count: number;
  resetAt: number;
}

const attemptStore = new Map<string, AttemptRecord>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 5 * 60 * 1000;

export function checkLoginRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const current = attemptStore.get(ip);

  if (!current || now > current.resetAt) {
    return { allowed: true };
  }

  if (current.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000),
    };
  }

  return { allowed: true };
}

export function recordFailedLoginAttempt(ip: string): void {
  const now = Date.now();
  const current = attemptStore.get(ip);

  if (!current || now > current.resetAt) {
    attemptStore.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }

  current.count += 1;
  attemptStore.set(ip, current);
}

export function clearLoginAttempts(ip: string): void {
  attemptStore.delete(ip);
}
