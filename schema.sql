-- ============================================================================
-- Sistem Manajemen Asrama Santri TPQ / Pesantren Ulul Albab
-- Yayasan Adrikma Ulul Albab, Cileungsi - Bogor
-- Target Database: Neon Database (Serverless PostgreSQL)
-- ============================================================================

-- Aktifkan ekstensi jika diperlukan
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabel users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(64) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  nama_lengkap VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'musyrif', 'kepsek', 'ortu')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel kamar_asrama
CREATE TABLE IF NOT EXISTS kamar_asrama (
  id SERIAL PRIMARY KEY,
  nama_gedung VARCHAR(100) NOT NULL,
  nomor_kamar VARCHAR(32) NOT NULL,
  kategori VARCHAR(10) NOT NULL CHECK (kategori IN ('putra', 'putri')),
  kapasitas INTEGER NOT NULL CHECK (kapasitas > 0),
  musyrif_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  skor_kebersihan_terakhir INTEGER NOT NULL DEFAULT 80 CHECK (skor_kebersihan_terakhir BETWEEN 0 AND 100),
  status_kamar VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status_kamar IN ('aktif', 'perbaikan')),
  jadwal_piket JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (nama_gedung, nomor_kamar)
);

-- Tabel sesi autentikasi lintas instance serverless
CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel santri
CREATE TABLE IF NOT EXISTS santri (
  id SERIAL PRIMARY KEY,
  nis VARCHAR(32) UNIQUE NOT NULL,
  nama_lengkap VARCHAR(120) NOT NULL,
  kamar_id INTEGER REFERENCES kamar_asrama(id) ON DELETE SET NULL,
  nama_wali VARCHAR(120) NOT NULL,
  no_wa_wali VARCHAR(24) NOT NULL,
  wali_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status_keberadaan VARCHAR(20) NOT NULL DEFAULT 'di_asrama'
    CHECK (status_keberadaan IN ('di_asrama', 'izin_keluar', 'pulang')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE santri ADD COLUMN IF NOT EXISTS kamar_id INTEGER REFERENCES kamar_asrama(id) ON DELETE SET NULL;
ALTER TABLE santri ADD COLUMN IF NOT EXISTS status_keberadaan VARCHAR(20) NOT NULL DEFAULT 'di_asrama';

-- 4. Tabel perizinan_asrama
CREATE TABLE IF NOT EXISTS perizinan_asrama (
  id SERIAL PRIMARY KEY,
  santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE CASCADE,
  jenis_izin VARCHAR(24) NOT NULL
    CHECK (jenis_izin IN ('keluar_sebentar', 'pulang_menginap', 'berobat')),
  alasan TEXT NOT NULL,
  tanggal_keluar TIMESTAMPTZ NOT NULL,
  batas_kembali TIMESTAMPTZ NOT NULL,
  tanggal_kembali_aktual TIMESTAMPTZ NULL,
  status_izin VARCHAR(20) NOT NULL DEFAULT 'menunggu'
    CHECK (status_izin IN ('menunggu', 'disetujui', 'selesai', 'terlambat', 'ditolak')),
  disetujui_oleh INTEGER REFERENCES users(id) ON DELETE SET NULL,
  catatan TEXT NULL
);

-- 5. Tabel log_kebersihan_disiplin
CREATE TABLE IF NOT EXISTS log_kebersihan_disiplin (
  id SERIAL PRIMARY KEY,
  kamar_id INTEGER NOT NULL REFERENCES kamar_asrama(id) ON DELETE CASCADE,
  santri_id INTEGER NULL REFERENCES santri(id) ON DELETE SET NULL,
  jenis VARCHAR(24) NOT NULL
    CHECK (jenis IN ('kebersihan', 'pelanggaran', 'prestasi_kamar')),
  deskripsi TEXT NOT NULL,
  poin INTEGER NOT NULL DEFAULT 0,
  dicatat_oleh INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Indeks untuk optimasi query dashboard & filter operasional
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_kamar_kategori ON kamar_asrama(kategori);
CREATE INDEX IF NOT EXISTS idx_kamar_musyrif ON kamar_asrama(musyrif_id);
CREATE INDEX IF NOT EXISTS idx_kamar_skor ON kamar_asrama(skor_kebersihan_terakhir DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON user_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_santri_kamar ON santri(kamar_id);
CREATE INDEX IF NOT EXISTS idx_santri_wali_user ON santri(wali_user_id);
CREATE INDEX IF NOT EXISTS idx_santri_status ON santri(status_keberadaan);

CREATE INDEX IF NOT EXISTS idx_izin_santri ON perizinan_asrama(santri_id);
CREATE INDEX IF NOT EXISTS idx_izin_status ON perizinan_asrama(status_izin);
CREATE INDEX IF NOT EXISTS idx_izin_batas_kembali ON perizinan_asrama(batas_kembali);

CREATE INDEX IF NOT EXISTS idx_log_kamar ON log_kebersihan_disiplin(kamar_id);
CREATE INDEX IF NOT EXISTS idx_log_santri ON log_kebersihan_disiplin(santri_id);
CREATE INDEX IF NOT EXISTS idx_log_jenis_tanggal ON log_kebersihan_disiplin(jenis, tanggal DESC);
