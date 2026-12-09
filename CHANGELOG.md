# Changelog — Adm SPP Yayasan Trubus Iman

Format mengikuti standar [Conventional Commits](https://www.conventionalcommits.org/).

## [1.2.0] - 2026-12-09

### Fitur Baru (feat)
- feat: portal pencarian SPP publik berbasis nomor BSIVA, nama santri, NIS, dan nomor kwitansi
- feat: sinkronisasi dua arah Google Sheets (ID: `1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA`) via Service Account
- feat: generator kwitansi PDF resmi berstempel Yayasan Trubus Iman serta ekspor/impor Excel (`.xlsx`)
- feat: dasbor admin terproteksi dengan manajemen aset visual, tabel `app_versions`, dan monitoring error Sentry + Telegram

### Keamanan (security)
- security: larangan hardcoded password, autentikasi `ADMIN_PASSWORD_HASH` berbasis scrypt + sesi bearer in-memory, serta integrasi Firebase Auth
