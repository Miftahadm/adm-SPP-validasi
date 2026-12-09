-- ==============================================================================
-- SKEMA DATABASE POSTGRESQL / SUPABASE — ADM SPP YAYASAN TRUBUS IMAN
-- ==============================================================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_config (
  id SERIAL PRIMARY KEY,
  school_name TEXT NOT NULL DEFAULT 'Yayasan Trubus Iman',
  unit_name TEXT NOT NULL DEFAULT 'Pondok Pesantren & Sekolah Terpadu Trubus Iman',
  school_address TEXT NOT NULL DEFAULT 'Jl. H. Syech Abdurrahman, Tanah Grogot, Paser, Kalimantan Timur',
  logo_url TEXT NOT NULL DEFAULT '/src/assets/images/trubus_iman_logo_1796812784013.jpg',
  thumbnail_url TEXT NOT NULL DEFAULT '/src/assets/images/trubus_iman_campus_1796812786547.jpg',
  academic_year TEXT NOT NULL DEFAULT '2025/2026',
  treasurer_name TEXT NOT NULL DEFAULT 'Ust. Ahmad Fauzi, S.E.',
  receipt_footer_note TEXT NOT NULL DEFAULT 'Dokumen sah ini diterbitkan secara elektronik oleh Sistem Adm SPP Yayasan Trubus Iman.',
  google_sheet_id TEXT NOT NULL DEFAULT '1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA',
  google_sheet_tab TEXT NOT NULL DEFAULT 'SPP',
  admin_passcode_hash TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS spp_transactions (
  id SERIAL PRIMARY KEY,
  receipt_number TEXT NOT NULL UNIQUE,
  bsiva TEXT NOT NULL,
  student_name TEXT NOT NULL,
  nis TEXT NOT NULL,
  class_room TEXT NOT NULL,
  month_period TEXT NOT NULL,
  amount INTEGER NOT NULL,
  payment_date TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'BSI Virtual Account',
  status TEXT NOT NULL DEFAULT 'LUNAS',
  notes TEXT DEFAULT '',
  sheet_row_number INTEGER,
  synced_to_sheet BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_user_id INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spp_bsiva ON spp_transactions(bsiva);
CREATE INDEX IF NOT EXISTS idx_spp_student_name ON spp_transactions(student_name);

CREATE TABLE IF NOT EXISTS app_versions (
  id SERIAL PRIMARY KEY,
  version TEXT NOT NULL,
  commit_hash TEXT NOT NULL DEFAULT 'HEAD',
  change_type TEXT NOT NULL DEFAULT 'feat',
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'Tim DevOps Trubus Iman',
  released_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS error_logs (
  id SERIAL PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'server',
  severity TEXT NOT NULL DEFAULT 'error',
  message TEXT NOT NULL,
  stack_trace TEXT DEFAULT '',
  context_json TEXT DEFAULT '{}',
  sentry_event_id TEXT DEFAULT '',
  telegram_notified BOOLEAN NOT NULL DEFAULT FALSE,
  telegram_status TEXT DEFAULT 'not_configured',
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
