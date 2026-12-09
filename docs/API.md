# Dokumentasi API — Adm SPP Yayasan Trubus Iman

Semua endpoint berjalan di `/api/*` melalui `server.ts`. Endpoint admin dilindungi oleh header `Authorization: Bearer <token>` (mendukung token sesi Admin atau Firebase ID Token).

## Endpoint Publik
| Metode | Jalur | Keterangan |
| --- | --- | --- |
| `GET` | `/api/health` | Pemeriksaan status server |
| `GET` | `/api/config` | Konfigurasi lembaga, URL logo/thumbnail, dan ID Google Sheets |
| `GET` | `/api/spp/search?q=&status=` | Pencarian transaksi berdasarkan BSIVA, Nama, NIS, atau No. Kwitansi |
| `GET` | `/api/versions` | Riwayat versi dari tabel `app_versions` |
| `POST` | `/api/monitoring/report` | Pelaporan error client-side ke PostgreSQL, Sentry, dan Telegram |

## Endpoint Autentikasi
| Metode | Jalur | Keterangan |
| --- | --- | --- |
| `GET` | `/api/auth/admin-status` | Status konfigurasi sandi admin (`env` / `claimed` / `unclaimed`) |
| `POST` | `/api/auth/admin-claim` | Aktivasi satu kali sandi admin awal jika `ADMIN_PASSWORD_HASH` kosong |
| `POST` | `/api/auth/admin-login` | Verifikasi sandi admin dengan `scrypt` & `timingSafeEqual` |
| `POST` | `/api/auth/firebase-session` | Verifikasi ID Token Google Sign-In via Firebase Admin |

## Endpoint Admin Terproteksi (`Authorization: Bearer`)
| Metode | Jalur | Keterangan |
| --- | --- | --- |
| `PUT` | `/api/admin/config` | Memperbarui identitas yayasan, URL logo/thumbnail, dan ID Google Sheets |
| `GET` | `/api/admin/transactions` | Mengambil seluruh data transaksi SPP |
| `POST` | `/api/admin/transactions` | Menambah transaksi SPP baru |
| `PUT` | `/api/admin/transactions/:id` | Memperbarui status atau rincian transaksi |
| `DELETE` | `/api/admin/transactions/:id` | Menghapus transaksi |
| `POST` | `/api/admin/transactions/import` | Impor massal transaksi dari Excel (`.xlsx`) |
| `POST` | `/api/admin/sheets/sync` | Sinkronisasi dua arah Read/Write dengan Google Sheets |
| `POST` | `/api/admin/versions` | Mencatat rilis baru ke tabel `app_versions` + notifikasi Telegram |
| `GET` | `/api/admin/monitoring` | Mengambil daftar `error_logs` dan status koneksi Sentry/Telegram |
| `POST` | `/api/admin/monitoring/test-telegram` | Mengirim pesan uji coba real-time ke Telegram Bot Admin |
| `PATCH` | `/api/admin/monitoring/:id/resolve` | Menandai log error telah diselesaikan |
