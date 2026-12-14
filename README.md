# Voiceover Knowledge Base (Git-Based CRUD + AI Endpoints)

Web aplikasi Knowledge Base berbasis Markdown (`.md`) untuk menyimpan referensi perancangan voiceover yang terhubung langsung ke repositori GitHub **`Kajaxssss/afiliatejayasentosamakmur`** (branch `main`).

## Fitur Utama
- **Login TOTP 6 Digit:** Autentikasi tanpa username/password menggunakan Google Authenticator / Authy (`otplib`) + sesi `HttpOnly` cookie berlaku 7 hari.
- **GitHub-Backed CRUD:** Semua file disimpan di `md/<kategori>/<slug>.md` langsung via GitHub REST API di sisi server.
- **Split View Editor & Live Preview:** Editor Markdown di kiri dan Live Preview di kanan (responsif di HP).
- **Auto-Sync `llms.txt`:** Setiap aksi Create, Update, atau Delete otomatis memperbarui dan men-commit `llms.txt` di root repo.
- **Endpoint Publik AI (Tanpa Login):**
  - `GET /llms.txt` (`text/plain; charset=utf-8`)
  - `GET /raw/[...path]` (`text/markdown; charset=utf-8`, contoh: `/raw/md/hooks/hook-3-detik.md`)
- **Productivity Dashboard:** Dark mode, tombol **Copy URL `llms.txt`**, tombol **Copy Raw** di tiap file, serta **Copy Bundle** (gabungkan beberapa file pilihan ke clipboard).

---

## 1. Setup Lokal & Mengisi `.env`

1. Salin template environment variables:
   ```bash
   cp .env.example .env
   ```
2. **Buat `TOTP_SECRET` & QR Code:**
   ```bash
   npm run generate-totp
   ```
   Scan QR Code yang muncul di terminal menggunakan **Google Authenticator** atau **Authy**, lalu salin nilai `TOTP_SECRET=...` ke file `.env`.

3. **Buat `GITHUB_TOKEN` (Fine-grained Personal Access Token):**
   - Buka GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
   - Pada **Repository access**, pilih **Only select repositories** → `Kajaxssss/afiliatejayasentosamakmur`.
   - Pada **Permissions → Repository permissions**, aktifkan **Contents: Read and write**.
   - Salin token ke `.env` pada `GITHUB_TOKEN=...`.

4. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`, lalu masukkan 6 digit kode dari Authenticator.

---

## 2. Deploy ke Vercel (Gratis)

1. Push proyek aplikasi ini ke repositori GitHub baru (terpisah dari repo data `afiliatejayasentosamakmur`, atau sesuai kebutuhan Anda). *Pastikan `.env` tidak pernah di-commit.*
2. Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repo aplikasi ini.
3. Pada bagian **Environment Variables**, masukkan:
   - `GITHUB_TOKEN` = token GitHub Anda
   - `GITHUB_OWNER` = `Kajaxssss`
   - `GITHUB_REPO` = `afiliatejayasentosamakmur`
   - `GITHUB_BRANCH` = `main`
   - `TOTP_SECRET` = secret yang sama dari hasil `npm run generate-totp`
   - *(Opsional)* `SITE_URL` = domain Vercel Anda (misal `https://voiceover-kb.vercel.app`) agar link di `llms.txt` selalu mengarah ke domain produksi.
4. Klik **Deploy**. Setelah live, AI dapat langsung membaca `https://<domain-anda>.vercel.app/llms.txt` dan `https://<domain-anda>.vercel.app/raw/md/...`.
