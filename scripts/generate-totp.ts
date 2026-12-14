import { authenticator } from "otplib";
import QRCode from "qrcode";

async function main() {
  const issuer = "Voiceover KB";
  const accountName = "Admin";
  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(accountName, issuer, secret);

  console.log("\n========================================================");
  console.log("  Voiceover AI Knowledge Base — TOTP Secret Generator");
  console.log("========================================================\n");

  const qrAscii = await QRCode.toString(otpauthUrl, {
    type: "terminal",
    small: true,
  });

  console.log("1. Scan QR Code berikut dengan Google Authenticator / Authy:\n");
  console.log(qrAscii);

  console.log("2. Atau masukkan Setup Key manual di aplikasi Authenticator:");
  console.log(`   Account : ${issuer} (${accountName})`);
  console.log(`   Key     : ${secret}\n`);

  console.log("3. Tambahkan baris berikut ke file .env lokal & Vercel Env Vars:");
  console.log(`   TOTP_SECRET=${secret}\n`);
  console.log(`   (URI: ${otpauthUrl})\n`);
}

main().catch((err) => {
  console.error("Gagal membuat TOTP secret:", err);
  process.exit(1);
});
