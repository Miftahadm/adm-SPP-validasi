# Panduan Deployment — Adm SPP Yayasan Trubus Iman

## 1. Persiapan Environment Variables (Lapisan 4)
Salin `.env.example` menjadi `.env` atau isi pada dashboard Secrets / Vercel Environment Variables:
- `GOOGLE_SERVICE_ACCOUNT_JSON`: JSON kredensial Service Account Google Cloud yang telah diberi akses Editor pada Google Sheet `1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA`.
- `ADMIN_PASSWORD_HASH`: Hash `scrypt` dari sandi admin (format `salt:hash`). Jika dikosongkan pada deployment awal, antarmuka akan menampilkan formulir aktivasi sandi satu kali.
- `SENTRY_DSN`: DSN proyek Sentry untuk pelacakan error produksi.
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`: Token bot Telegram dan ID grup admin untuk notifikasi error kritis dan status deployment.

## 2. Database PostgreSQL
- Di lingkungan AI Studio, skema database dikelola otomatis menggunakan Drizzle ORM (`src/db/schema.ts`) pada Cloud SQL PostgreSQL.
- Untuk deployment mandiri ke Supabase, jalankan skrip SQL di `supabase/schema.sql` melalui Supabase SQL Editor.

## 3. Deploy Satu Klik ke Vercel & CI/CD GitHub Actions
1. Hubungkan repositori ke proyek Vercel atau konfigurasikan GitHub Secrets (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).
2. Setiap push ke cabang `main` akan menjalankan `.github/workflows/ci-cd.yml` (verifikasi `.env.example`, `npm run lint`, `npm test`, `npm run build`, dan deploy otomatis ke Vercel dengan SSL custom domain).
3. Untuk memperbarui `CHANGELOG.md` secara otomatis dari riwayat commit, jalankan `npm run changelog`.
