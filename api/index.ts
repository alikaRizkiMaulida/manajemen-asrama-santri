import crypto from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import express, { type NextFunction, type Request, type Response } from 'express';

type SqlClient = NeonQueryFunction<false, false>;

type UserRole = 'admin' | 'musyrif' | 'kepsek' | 'ortu';
type KategoriKamar = 'putra' | 'putri';
type StatusKamar = 'aktif' | 'perbaikan';
type JenisIzin = 'keluar_sebentar' | 'pulang_menginap' | 'berobat';
type StatusIzin = 'menunggu' | 'disetujui' | 'selesai' | 'terlambat' | 'ditolak';
type JenisLog = 'kebersihan' | 'pelanggaran' | 'prestasi_kamar';

interface DbUser {
  id: number;
  username: string;
  password_hash: string;
  nama_lengkap: string;
  role: UserRole;
  created_at: string;
}

interface JadwalPiketItem {
  hari: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Ahad';
  tugas: string;
  petugas: string;
}

interface AuthedRequest extends Request {
  user?: DbUser;
  tokenHash?: string;
}

const VALID_ROLES = new Set<UserRole>(['admin', 'musyrif', 'kepsek', 'ortu']);
const VALID_KATEGORI = new Set<KategoriKamar>(['putra', 'putri']);
const VALID_STATUS_KAMAR = new Set<StatusKamar>(['aktif', 'perbaikan']);
const VALID_JENIS_IZIN = new Set<JenisIzin>(['keluar_sebentar', 'pulang_menginap', 'berobat']);
const VALID_STATUS_IZIN = new Set<StatusIzin>(['menunggu', 'disetujui', 'selesai', 'terlambat', 'ditolak']);
const VALID_JENIS_LOG = new Set<JenisLog>(['kebersihan', 'pelanggaran', 'prestasi_kamar']);
const ALLOWED_DAYS = new Set(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Ahad']);

function getSql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    return null;
  }
  return neon(url);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':') || storedHash.startsWith('UNCLAIMED:')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isAdminHashClaimed(hash: string): boolean {
  if (process.env.ADMIN_INITIAL_PASSWORD) return true;
  if (!hash) return false;
  if (hash.startsWith('REPLACE_WITH_') || hash.startsWith('UNCLAIMED:')) return false;
  return hash.includes(':');
}

function cleanText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function isValidWaNumber(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${trimmed.replace(/"/g, '""')}"`;
}

function sanitizeUser(u: DbUser) {
  return {
    id: Number(u.id),
    username: u.username,
    nama_lengkap: u.nama_lengkap,
    role: u.role,
    created_at: u.created_at,
  };
}

function defaultPiket(names: string[]): JadwalPiketItem[] {
  const p = (i: number) => names[i % Math.max(names.length, 1)] || 'Regu Kamar';
  return [
    { hari: 'Senin', tugas: 'Sapu & pel lantai, rapikan rak mushaf', petugas: p(0) },
    { hari: 'Selasa', tugas: 'Bersihkan kaca jendela & teras depan', petugas: p(1) },
    { hari: 'Rabu', tugas: 'Kuras bak & rapikan area wudhu', petugas: p(2) },
    { hari: 'Kamis', tugas: 'Sapu & pel, jemur bantal/selimut', petugas: p(0) },
    { hari: 'Jumat', tugas: 'Kerja bakti Jumat bersih seluruh kamar', petugas: 'Seluruh Penghuni' },
    { hari: 'Sabtu', tugas: 'Tata lemari pakaian & rak sandal', petugas: p(1) },
    { hari: 'Ahad', tugas: 'Bersihkan kipas, sudut plafon & halaman', petugas: p(2) },
  ];
}

function computeEffectiveStatusIzin(status: string, batasKembali: string, kembaliAktual: string | null): StatusIzin {
  if (
    status === 'disetujui' &&
    !kembaliAktual &&
    new Date(batasKembali).getTime() < Date.now()
  ) {
    return 'terlambat';
  }
  return (VALID_STATUS_IZIN.has(status as StatusIzin) ? status : 'menunggu') as StatusIzin;
}

let dbReadyPromise: Promise<void> | null = null;

async function ensureDbReady(sql: SqlClient): Promise<void> {
  if (!dbReadyPromise) {
    dbReadyPromise = (async () => {
      // Ensure core tables exist (idempotent)
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username VARCHAR(64) UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          nama_lengkap VARCHAR(120) NOT NULL,
          role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'musyrif', 'kepsek', 'ortu')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS user_sessions (
          token_hash VARCHAR(64) PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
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
        )
      `;
      await sql`
        ALTER TABLE kamar_asrama
        ADD COLUMN IF NOT EXISTS jadwal_piket JSONB NOT NULL DEFAULT '[]'::jsonb
      `;
      await sql`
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
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS perizinan_asrama (
          id SERIAL PRIMARY KEY,
          santri_id INTEGER NOT NULL REFERENCES santri(id) ON DELETE CASCADE,
          jenis_izin VARCHAR(24) NOT NULL
            CHECK (jenis_izin IN ('keluar_sebentar', 'pulang_menginap', 'berobat')),
          alasan TEXT NOT NULL,
          tanggal_keluar TIMESTAMP NOT NULL,
          batas_kembali TIMESTAMP NOT NULL,
          tanggal_kembali_aktual TIMESTAMP NULL,
          status_izin VARCHAR(20) NOT NULL DEFAULT 'menunggu'
            CHECK (status_izin IN ('menunggu', 'disetujui', 'selesai', 'terlambat', 'ditolak')),
          disetujui_oleh INTEGER REFERENCES users(id) ON DELETE SET NULL,
          catatan TEXT NULL
        )
      `;
      await sql`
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
        )
      `;

      // Seed initial realistic data ONLY if users table is empty
      const userCountRows = await sql`SELECT COUNT(*)::int AS total FROM users`;
      const totalUsers = Number(userCountRows[0]?.total ?? 0);

      if (totalUsers === 0) {
        const unclaimedHash = () => `UNCLAIMED:${hashPassword(crypto.randomBytes(24).toString('hex'))}`;
        const adminHash = process.env.ADMIN_INITIAL_PASSWORD
          ? hashPassword(process.env.ADMIN_INITIAL_PASSWORD)
          : unclaimedHash();

        await sql`
          INSERT INTO users (username, password_hash, nama_lengkap, role) VALUES
            ('admin',   ${adminHash},        'Ust. Ahmad Fauzi',        'admin'),
            ('musyrif', ${unclaimedHash()},  'Ust. Muhammad Rizky',     'musyrif'),
            ('kepsek',  ${unclaimedHash()},  'KH. Abdul Malik, S.Pd.I', 'kepsek'),
            ('ortu',    ${unclaimedHash()},  'Bpk. Hendra Gunawan',     'ortu')
          ON CONFLICT (username) DO NOTHING
        `;

        await sql`
          INSERT INTO kamar_asrama (nama_gedung, nomor_kamar, kategori, kapasitas, musyrif_id, skor_kebersihan_terakhir, status_kamar, jadwal_piket)
          VALUES
            ('Gedung Al-Farabi', 'A-01', 'putra', 4, (SELECT id FROM users WHERE username = 'musyrif'), 94, 'aktif', ${JSON.stringify(defaultPiket(['Zayd Al-Faruq', 'Rafi Pratama Putra', 'Farhan Maulana']))}::jsonb),
            ('Gedung Al-Farabi', 'A-02', 'putra', 3, (SELECT id FROM users WHERE username = 'musyrif'), 86, 'aktif', ${JSON.stringify(defaultPiket(['Ibrahim Hakim', 'Naufal Azka']))}::jsonb),
            ('Gedung Khadijah',  'B-01', 'putri', 4, (SELECT id FROM users WHERE username = 'musyrif'), 96, 'aktif', ${JSON.stringify(defaultPiket(['Aisyah Humaira', 'Zahra Kamila']))}::jsonb),
            ('Gedung Khadijah',  'B-02', 'putri', 2, (SELECT id FROM users WHERE username = 'musyrif'), 78, 'aktif', ${JSON.stringify(defaultPiket(['Hafshah Salma']))}::jsonb)
          ON CONFLICT (nama_gedung, nomor_kamar) DO NOTHING
        `;

        await sql`
          INSERT INTO santri (nis, nama_lengkap, kamar_id, nama_wali, no_wa_wali, wali_user_id, status_keberadaan)
          VALUES
            ('UA-2026-001', 'Zayd Al-Faruq',      (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), 'Bpk. Hendra Gunawan', '6281234567801', (SELECT id FROM users WHERE username = 'ortu'), 'di_asrama'),
            ('UA-2026-002', 'Rafi Pratama Putra', (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), 'Bpk. Agus Salim',     '6281234567802', NULL,                                           'izin_keluar'),
            ('UA-2026-003', 'Farhan Maulana',     (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), 'Ibu Siti Aminah',     '6281234567803', NULL,                                           'di_asrama'),
            ('UA-2026-004', 'Ibrahim Hakim',      (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02' LIMIT 1), 'Bpk. Dedi Kurniawan', '6281234567804', NULL,                                           'pulang'),
            ('UA-2026-005', 'Naufal Azka',        (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02' LIMIT 1), 'Ibu Rahmawati',       '6281234567805', NULL,                                           'di_asrama'),
            ('UA-2026-006', 'Aisyah Humaira',     (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01' LIMIT 1), 'Bpk. Suryadi',        '6281234567806', NULL,                                           'di_asrama'),
            ('UA-2026-007', 'Zahra Kamila',       (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01' LIMIT 1), 'Ibu Nurhasanah',      '6281234567807', NULL,                                           'izin_keluar'),
            ('UA-2026-008', 'Hafshah Salma',      (SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-02' LIMIT 1), 'Bpk. Ridwan Hakim',   '6281234567808', NULL,                                           'di_asrama')
          ON CONFLICT (nis) DO NOTHING
        `;

        const izinCountRows = await sql`SELECT COUNT(*)::int AS total FROM perizinan_asrama`;
        if (Number(izinCountRows[0]?.total ?? 0) === 0) {
          await sql`
            INSERT INTO perizinan_asrama (santri_id, jenis_izin, alasan, tanggal_keluar, batas_kembali, tanggal_kembali_aktual, status_izin, disetujui_oleh, catatan)
            VALUES
              ((SELECT id FROM santri WHERE nis = 'UA-2026-001'), 'pulang_menginap', 'Menghadiri acara tasyakuran keluarga di Depok', NOW() + INTERVAL '2 days', NOW() + INTERVAL '4 days', NULL, 'menunggu', NULL, 'Diajukan secara online oleh wali santri'),
              ((SELECT id FROM santri WHERE nis = 'UA-2026-002'), 'keluar_sebentar', 'Membeli perlengkapan kitab & alat tulis di Cileungsi', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '2 hours', NULL, 'disetujui', (SELECT id FROM users WHERE username = 'musyrif'), 'Wajib kembali sebelum Maghrib'),
              ((SELECT id FROM santri WHERE nis = 'UA-2026-004'), 'pulang_menginap', 'Menjenguk nenek yang sedang dirawat', NOW() - INTERVAL '2 days', NOW() - INTERVAL '4 hours', NULL, 'terlambat', (SELECT id FROM users WHERE username = 'musyrif'), 'Belum lapor gerbang, wali sudah dihubungi'),
              ((SELECT id FROM santri WHERE nis = 'UA-2026-006'), 'berobat', 'Kontrol gigi rutin di Klinik Adrikma', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '3 hours', NOW() - INTERVAL '3 days' + INTERVAL '2 hours', 'selesai', (SELECT id FROM users WHERE username = 'musyrif'), 'Sudah kembali tepat waktu'),
              ((SELECT id FROM santri WHERE nis = 'UA-2026-007'), 'berobat', 'Pemeriksaan demam ringan di puskesmas terdekat', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '3 hours', NULL, 'disetujui', (SELECT id FROM users WHERE username = 'musyrif'), 'Didampingi ustadzah pembina')
          `;
        }

        const logCountRows = await sql`SELECT COUNT(*)::int AS total FROM log_kebersihan_disiplin`;
        if (Number(logCountRows[0]?.total ?? 0) === 0) {
          await sql`
            INSERT INTO log_kebersihan_disiplin (kamar_id, santri_id, jenis, deskripsi, poin, dicatat_oleh, tanggal)
            VALUES
              ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-01' LIMIT 1), NULL, 'prestasi_kamar', 'Kamar terbersih dan paling rapi pekan ini, lemari dan rak mushaf tertata sempurna', 20, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE),
              ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), NULL, 'kebersihan', 'Sidak pagi: lantai bersih, kasur rapi, sandal tersusun di rak depan', 15, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE),
              ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-02' LIMIT 1), (SELECT id FROM santri WHERE nis = 'UA-2026-005'), 'pelanggaran', 'Terlambat mengikuti piket sapu teras ba''da Subuh', -5, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE - 1),
              ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'A-01' LIMIT 1), (SELECT id FROM santri WHERE nis = 'UA-2026-001'), 'kebersihan', 'Inisiatif membersihkan tempat wudhu dan merapikan mushola asrama', 10, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE - 1),
              ((SELECT id FROM kamar_asrama WHERE nomor_kamar = 'B-02' LIMIT 1), NULL, 'kebersihan', 'Perlu perapian tambahan pada area jemuran dan rak sepatu bawah', 5, (SELECT id FROM users WHERE username = 'musyrif'), CURRENT_DATE - 2)
          `;
        }
      }
    })().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  await dbReadyPromise;
}

async function createDbSession(sql: SqlClient, userId: number): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + 12 * 3_600_000).toISOString();
  await sql`
    INSERT INTO user_sessions (token_hash, user_id, expires_at)
    VALUES (${tokenHash}, ${userId}, ${expiresAt})
  `;
  return rawToken;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Ensure database connection & schema exist on every API request
app.use(async (_req, res, next) => {
  const sql = getSql();
  if (!sql) {
    res.status(503).json({
      error: 'DATABASE_URL belum diatur pada Environment Variables Vercel. Silakan tambahkan DATABASE_URL Neon lalu Redeploy.',
    });
    return;
  }
  try {
    await ensureDbReady(sql);
    next();
  } catch (err) {
    console.error('Database init error:', err);
    res.status(500).json({
      error: 'Gagal terhubung ke database Neon. Periksa nilai DATABASE_URL (pastikan menggunakan ?sslmode=require) lalu Redeploy.',
    });
  }
});

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
    return;
  }
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken || rawToken.length < 20) {
    res.status(401).json({ error: 'Token sesi tidak valid.' });
    return;
  }
  const sql = getSql();
  if (!sql) {
    res.status(503).json({ error: 'Database belum terkonfigurasi.' });
    return;
  }
  try {
    const tokenHash = hashSessionToken(rawToken);
    const rows = await sql`
      SELECT u.id, u.username, u.password_hash, u.nama_lengkap, u.role, u.created_at
      FROM user_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW()
      LIMIT 1
    `;
    const user = rows[0] as DbUser | undefined;
    if (!user) {
      res.status(401).json({ error: 'Sesi telah berakhir. Silakan masuk kembali.' });
      return;
    }
    req.user = user;
    req.tokenHash = tokenHash;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi sesi.' });
  }
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

// ==================== HEALTH & AUTH ====================
app.get('/api/health', async (_req, res) => {
  const sql = getSql()!;
  await sql`SELECT 1`;
  res.json({ ok: true });
});

app.get('/api/auth/status', async (_req, res) => {
  try {
    const sql = getSql()!;
    const rows = await sql`SELECT username, nama_lengkap, role, password_hash FROM users ORDER BY id ASC`;
    const adminRow = rows.find((r) => r.role === 'admin');
    const claimed = adminRow ? isAdminHashClaimed(String(adminRow.password_hash || '')) : false;
    res.json({
      adminPasswordClaimed: claimed,
      demoSwitchEnabled: process.env.DISABLE_DEMO_LOGIN !== 'true',
      accounts: rows.map((u) => ({
        username: u.username,
        nama_lengkap: u.nama_lengkap,
        role: u.role,
      })),
    });
  } catch (err) {
    console.error('GET /api/auth/status error:', err);
    res.status(500).json({ error: 'Gagal memuat status akun.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const sql = getSql()!;
    const username = cleanText(req.body?.username, 64).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }
    const rows = await sql`
      SELECT id, username, password_hash, nama_lengkap, role, created_at
      FROM users WHERE LOWER(username) = ${username} LIMIT 1
    `;
    const user = rows[0] as DbUser | undefined;
    if (!user) {
      res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
      return;
    }

    let valid = false;
    if (user.role === 'admin' && process.env.ADMIN_INITIAL_PASSWORD) {
      const envBuf = Buffer.from(process.env.ADMIN_INITIAL_PASSWORD);
      const pwBuf = Buffer.from(password);
      valid = envBuf.length === pwBuf.length && crypto.timingSafeEqual(envBuf, pwBuf);
    } else {
      valid = verifyPassword(password, user.password_hash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
      return;
    }

    const token = await createDbSession(sql, Number(user.id));
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    res.status(500).json({ error: 'Gagal memproses login.' });
  }
});

app.post('/api/auth/setup-admin', async (req, res) => {
  try {
    const sql = getSql()!;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      return;
    }
    const rows = await sql`
      SELECT id, username, password_hash, nama_lengkap, role, created_at
      FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1
    `;
    const admin = rows[0] as DbUser | undefined;
    if (!admin) {
      res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
      return;
    }
    if (isAdminHashClaimed(admin.password_hash)) {
      res.status(409).json({ error: 'Kata sandi admin sudah ditetapkan.' });
      return;
    }
    const newHash = hashPassword(password);
    await sql`UPDATE users SET password_hash = ${newHash} WHERE id = ${admin.id}`;
    const token = await createDbSession(sql, Number(admin.id));
    res.json({ token, user: sanitizeUser(admin) });
  } catch (err) {
    console.error('POST /api/auth/setup-admin error:', err);
    res.status(500).json({ error: 'Gagal menyimpan kata sandi admin.' });
  }
});

app.post('/api/auth/demo-session', async (req, res) => {
  if (process.env.DISABLE_DEMO_LOGIN === 'true') {
    res.status(403).json({ error: 'Mode pratinjau peran dinonaktifkan.' });
    return;
  }
  try {
    const sql = getSql()!;
    const role = cleanText(req.body?.role, 20) as UserRole;
    if (!VALID_ROLES.has(role)) {
      res.status(400).json({ error: 'Peran tidak valid.' });
      return;
    }
    const rows = await sql`
      SELECT id, username, password_hash, nama_lengkap, role, created_at
      FROM users WHERE role = ${role} ORDER BY id ASC LIMIT 1
    `;
    const user = rows[0] as DbUser | undefined;
    if (!user) {
      res.status(404).json({ error: 'Akun untuk peran ini tidak ditemukan.' });
      return;
    }
    const token = await createDbSession(sql, Number(user.id));
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('POST /api/auth/demo-session error:', err);
    res.status(500).json({ error: 'Gagal membuat sesi peran.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: sanitizeUser(req.user!) });
});

app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    if (req.tokenHash) {
      await sql`DELETE FROM user_sessions WHERE token_hash = ${req.tokenHash}`;
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

// ==================== KAMAR ASRAMA ====================
app.get('/api/kamar', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const user = req.user!;
    const rows =
      user.role === 'ortu'
        ? await sql`
            SELECT
              k.id, k.nama_gedung, k.nomor_kamar, k.kategori, k.kapasitas,
              k.musyrif_id, k.skor_kebersihan_terakhir, k.status_kamar, k.jadwal_piket,
              u.nama_lengkap AS nama_musyrif,
              COUNT(s.id)::int AS jumlah_penghuni
            FROM kamar_asrama k
            LEFT JOIN users u ON u.id = k.musyrif_id
            LEFT JOIN santri s ON s.kamar_id = k.id
            WHERE k.id IN (SELECT kamar_id FROM santri WHERE wali_user_id = ${user.id} AND kamar_id IS NOT NULL)
            GROUP BY k.id, u.nama_lengkap
            ORDER BY k.nama_gedung ASC, k.nomor_kamar ASC
          `
        : await sql`
            SELECT
              k.id, k.nama_gedung, k.nomor_kamar, k.kategori, k.kapasitas,
              k.musyrif_id, k.skor_kebersihan_terakhir, k.status_kamar, k.jadwal_piket,
              u.nama_lengkap AS nama_musyrif,
              COUNT(s.id)::int AS jumlah_penghuni
            FROM kamar_asrama k
            LEFT JOIN users u ON u.id = k.musyrif_id
            LEFT JOIN santri s ON s.kamar_id = k.id
            GROUP BY k.id, u.nama_lengkap
            ORDER BY k.nama_gedung ASC, k.nomor_kamar ASC
          `;

    const enriched = rows.map((k) => {
      const cap = Number(k.kapasitas);
      const terisi = Number(k.jumlah_penghuni);
      const piket = Array.isArray(k.jadwal_piket) && k.jadwal_piket.length > 0
        ? k.jadwal_piket
        : defaultPiket(['Regu A', 'Regu B', 'Regu C']);
      return {
        ...k,
        id: Number(k.id),
        kapasitas: cap,
        musyrif_id: k.musyrif_id ? Number(k.musyrif_id) : null,
        skor_kebersihan_terakhir: Number(k.skor_kebersihan_terakhir),
        nama_musyrif: k.nama_musyrif ?? 'Belum ditugaskan',
        jumlah_penghuni: terisi,
        sisa_kapasitas: Math.max(0, cap - terisi),
        persen_hunian: cap > 0 ? Math.min(100, Math.round((terisi / cap) * 100)) : 0,
        jadwal_piket: piket,
      };
    });
    res.json(enriched);
  } catch (err) {
    console.error('GET /api/kamar error:', err);
    res.status(500).json({ error: 'Gagal memuat data kamar.' });
  }
});

app.post('/api/kamar', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const nama_gedung = cleanText(req.body?.nama_gedung, 100);
    const nomor_kamar = cleanText(req.body?.nomor_kamar, 32).toUpperCase();
    const kategori = cleanText(req.body?.kategori, 10) as KategoriKamar;
    const kapasitas = parsePositiveInt(req.body?.kapasitas);
    const musyrif_id = req.body?.musyrif_id ? parsePositiveInt(req.body.musyrif_id) : null;
    const status_kamar = (cleanText(req.body?.status_kamar, 20) || 'aktif') as StatusKamar;

    if (!nama_gedung || !nomor_kamar || !VALID_KATEGORI.has(kategori) || !kapasitas || !VALID_STATUS_KAMAR.has(status_kamar)) {
      res.status(400).json({ error: 'Data kamar tidak lengkap atau tidak valid.' });
      return;
    }
    if (kapasitas > 50) {
      res.status(400).json({ error: 'Kapasitas kamar maksimal 50 santri.' });
      return;
    }
    const existing = await sql`
      SELECT id FROM kamar_asrama
      WHERE LOWER(nama_gedung) = ${nama_gedung.toLowerCase()} AND LOWER(nomor_kamar) = ${nomor_kamar.toLowerCase()}
      LIMIT 1
    `;
    if (existing.length > 0) {
      res.status(409).json({ error: 'Nomor kamar tersebut sudah terdaftar di gedung yang sama.' });
      return;
    }

    const piketJson = JSON.stringify(defaultPiket(['Regu A', 'Regu B', 'Regu C']));
    const [created] = await sql`
      INSERT INTO kamar_asrama (nama_gedung, nomor_kamar, kategori, kapasitas, musyrif_id, skor_kebersihan_terakhir, status_kamar, jadwal_piket)
      VALUES (${nama_gedung}, ${nomor_kamar}, ${kategori}, ${kapasitas}, ${musyrif_id}, 85, ${status_kamar}, ${piketJson}::jsonb)
      RETURNING *
    `;
    res.status(201).json({
      ...created,
      jumlah_penghuni: 0,
      sisa_kapasitas: kapasitas,
      persen_hunian: 0,
    });
  } catch (err) {
    console.error('POST /api/kamar error:', err);
    res.status(500).json({ error: 'Gagal menambahkan kamar.' });
  }
});

app.patch('/api/kamar/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID kamar tidak valid.' });
      return;
    }
    const [current] = await sql`
      SELECT k.*, COUNT(s.id)::int AS terisi
      FROM kamar_asrama k
      LEFT JOIN santri s ON s.kamar_id = k.id
      WHERE k.id = ${id}
      GROUP BY k.id
    `;
    if (!current) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }

    const terisi = Number(current.terisi);
    const kapasitas = req.body?.kapasitas !== undefined ? parsePositiveInt(req.body.kapasitas) : Number(current.kapasitas);
    if (!kapasitas || kapasitas < terisi) {
      res.status(400).json({ error: `Kapasitas tidak boleh kurang dari penghuni aktif (${terisi} santri).` });
      return;
    }

    const nama_gedung = req.body?.nama_gedung ? cleanText(req.body.nama_gedung, 100) : String(current.nama_gedung);
    const nomor_kamar = req.body?.nomor_kamar ? cleanText(req.body.nomor_kamar, 32).toUpperCase() : String(current.nomor_kamar);
    const kategori = req.body?.kategori && VALID_KATEGORI.has(req.body.kategori) ? req.body.kategori : current.kategori;
    const status_kamar = req.body?.status_kamar && VALID_STATUS_KAMAR.has(req.body.status_kamar) ? req.body.status_kamar : current.status_kamar;
    const musyrif_id = req.body?.musyrif_id !== undefined
      ? (req.body.musyrif_id ? parsePositiveInt(req.body.musyrif_id) : null)
      : (current.musyrif_id ? Number(current.musyrif_id) : null);

    const [updated] = await sql`
      UPDATE kamar_asrama
      SET nama_gedung = ${nama_gedung}, nomor_kamar = ${nomor_kamar}, kategori = ${kategori},
          kapasitas = ${kapasitas}, musyrif_id = ${musyrif_id}, status_kamar = ${status_kamar}
      WHERE id = ${id}
      RETURNING *
    `;
    res.json({
      ...updated,
      jumlah_penghuni: terisi,
      sisa_kapasitas: Math.max(0, kapasitas - terisi),
      persen_hunian: Math.min(100, Math.round((terisi / kapasitas) * 100)),
    });
  } catch (err) {
    console.error('PATCH /api/kamar/:id error:', err);
    res.status(500).json({ error: 'Gagal memperbarui kamar.' });
  }
});

app.patch('/api/kamar/:id/piket', requireAuth, requireRoles('admin', 'musyrif'), async (req, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id || !Array.isArray(req.body?.jadwal_piket)) {
      res.status(400).json({ error: 'Data jadwal piket tidak valid.' });
      return;
    }
    const sanitized = req.body.jadwal_piket
      .filter((item: JadwalPiketItem) => item && ALLOWED_DAYS.has(item.hari))
      .map((item: JadwalPiketItem) => ({
        hari: item.hari,
        tugas: cleanText(item.tugas, 160),
        petugas: cleanText(item.petugas, 120),
      }));
    const [updated] = await sql`
      UPDATE kamar_asrama SET jadwal_piket = ${JSON.stringify(sanitized)}::jsonb
      WHERE id = ${id} RETURNING *
    `;
    if (!updated) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/kamar/:id/piket error:', err);
    res.status(500).json({ error: 'Gagal menyimpan jadwal piket.' });
  }
});

app.delete('/api/kamar/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID kamar tidak valid.' });
      return;
    }
    const [{ terisi }] = await sql`SELECT COUNT(*)::int AS terisi FROM santri WHERE kamar_id = ${id}`;
    if (Number(terisi) > 0) {
      res.status(409).json({ error: `Kamar masih dihuni ${terisi} santri. Pindahkan santri terlebih dahulu.` });
      return;
    }
    const deleted = await sql`DELETE FROM kamar_asrama WHERE id = ${id} RETURNING id`;
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/kamar/:id error:', err);
    res.status(500).json({ error: 'Gagal menghapus kamar.' });
  }
});

// ==================== SANTRI ====================
app.get('/api/santri', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const user = req.user!;
    const rows =
      user.role === 'ortu'
        ? await sql`
            SELECT
              s.*,
              k.nomor_kamar, k.nama_gedung, k.kategori AS kategori_kamar,
              u.nama_lengkap AS nama_musyrif
            FROM santri s
            LEFT JOIN kamar_asrama k ON k.id = s.kamar_id
            LEFT JOIN users u ON u.id = k.musyrif_id
            WHERE s.wali_user_id = ${user.id}
            ORDER BY s.nama_lengkap ASC
          `
        : await sql`
            SELECT
              s.*,
              k.nomor_kamar, k.nama_gedung, k.kategori AS kategori_kamar,
              u.nama_lengkap AS nama_musyrif
            FROM santri s
            LEFT JOIN kamar_asrama k ON k.id = s.kamar_id
            LEFT JOIN users u ON u.id = k.musyrif_id
            ORDER BY s.nama_lengkap ASC
          `;

    let result = rows;
    if (user.role !== 'ortu') {
      const kamarIdParam = req.query.kamar_id ? parsePositiveInt(req.query.kamar_id) : null;
      const statusParam = cleanText(req.query.status, 24);
      const q = cleanText(req.query.q, 100).toLowerCase();
      if (kamarIdParam) result = result.filter((s) => Number(s.kamar_id) === kamarIdParam);
      if (statusParam) result = result.filter((s) => s.status_keberadaan === statusParam);
      if (q) {
        result = result.filter(
          (s) =>
            String(s.nama_lengkap).toLowerCase().includes(q) ||
            String(s.nis).toLowerCase().includes(q) ||
            String(s.nama_wali).toLowerCase().includes(q)
        );
      }
    }
    res.json(result.map((s) => ({ ...s, id: Number(s.id), kamar_id: s.kamar_id ? Number(s.kamar_id) : null })));
  } catch (err) {
    console.error('GET /api/santri error:', err);
    res.status(500).json({ error: 'Gagal memuat data santri.' });
  }
});

app.post('/api/santri', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const nis = cleanText(req.body?.nis, 32).toUpperCase();
    const nama_lengkap = cleanText(req.body?.nama_lengkap, 120);
    const nama_wali = cleanText(req.body?.nama_wali, 120);
    const no_wa_wali = cleanText(req.body?.no_wa_wali, 24).replace(/\D/g, '');
    const kamar_id = req.body?.kamar_id ? parsePositiveInt(req.body.kamar_id) : null;

    if (!nis || !nama_lengkap || !nama_wali || !isValidWaNumber(no_wa_wali)) {
      res.status(400).json({ error: 'NIS, nama santri, nama wali, dan nomor WA wali wajib valid.' });
      return;
    }

    const dup = await sql`SELECT id FROM santri WHERE LOWER(nis) = ${nis.toLowerCase()} LIMIT 1`;
    if (dup.length > 0) {
      res.status(409).json({ error: 'NIS tersebut sudah terdaftar.' });
      return;
    }

    if (kamar_id) {
      const [kamar] = await sql`
        SELECT k.nomor_kamar, k.kapasitas, k.status_kamar, COUNT(s.id)::int AS terisi
        FROM kamar_asrama k
        LEFT JOIN santri s ON s.kamar_id = k.id
        WHERE k.id = ${kamar_id}
        GROUP BY k.id
      `;
      if (!kamar) {
        res.status(404).json({ error: 'Kamar tujuan tidak ditemukan.' });
        return;
      }
      if (kamar.status_kamar !== 'aktif') {
        res.status(409).json({ error: 'Kamar tujuan sedang dalam perbaikan.' });
        return;
      }
      if (Number(kamar.terisi) >= Number(kamar.kapasitas)) {
        res.status(409).json({ error: `Kamar ${kamar.nomor_kamar} sudah penuh.` });
        return;
      }
    }

    const [created] = await sql`
      INSERT INTO santri (nis, nama_lengkap, kamar_id, nama_wali, no_wa_wali, wali_user_id, status_keberadaan)
      VALUES (${nis}, ${nama_lengkap}, ${kamar_id}, ${nama_wali}, ${no_wa_wali}, NULL, 'di_asrama')
      RETURNING *
    `;
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/santri error:', err);
    res.status(500).json({ error: 'Gagal menambahkan santri.' });
  }
});

app.patch('/api/santri/:id/pindah-kamar', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const santriId = parsePositiveInt(req.params.id);
    if (!santriId) {
      res.status(400).json({ error: 'ID santri tidak valid.' });
      return;
    }
    const kamarBaruId =
      req.body?.kamar_id === null || req.body?.kamar_id === ''
        ? null
        : parsePositiveInt(req.body?.kamar_id);

    if (kamarBaruId !== null) {
      const [target] = await sql`
        SELECT k.nomor_kamar, k.nama_gedung, k.kapasitas, k.status_kamar, COUNT(s.id)::int AS terisi
        FROM kamar_asrama k
        LEFT JOIN santri s ON s.kamar_id = k.id AND s.id <> ${santriId}
        WHERE k.id = ${kamarBaruId}
        GROUP BY k.id
      `;
      if (!target) {
        res.status(404).json({ error: 'Kamar tujuan tidak ditemukan.' });
        return;
      }
      if (target.status_kamar !== 'aktif') {
        res.status(409).json({ error: `Kamar ${target.nomor_kamar} sedang dalam status perbaikan.` });
        return;
      }
      if (Number(target.terisi) >= Number(target.kapasitas)) {
        res.status(409).json({
          error: `Mutasi gagal: Kamar ${target.nomor_kamar} sudah penuh (${target.terisi}/${target.kapasitas}).`,
        });
        return;
      }
    }

    const [updated] = await sql`
      UPDATE santri SET kamar_id = ${kamarBaruId} WHERE id = ${santriId} RETURNING *
    `;
    if (!updated) {
      res.status(404).json({ error: 'Santri tidak ditemukan.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    console.error('PATCH /api/santri/:id/pindah-kamar error:', err);
    res.status(500).json({ error: 'Gagal memindahkan kamar santri.' });
  }
});

app.delete('/api/santri/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID santri tidak valid.' });
      return;
    }
    const deleted = await sql`DELETE FROM santri WHERE id = ${id} RETURNING id`;
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Santri tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/santri/:id error:', err);
    res.status(500).json({ error: 'Gagal menghapus santri.' });
  }
});

// ==================== PERIZINAN ASRAMA ====================
app.get('/api/izin', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const user = req.user!;
    const rows =
      user.role === 'ortu'
        ? await sql`
            SELECT
              p.*,
              s.nama_lengkap AS nama_santri, s.nis AS nis_santri,
              s.no_wa_wali, s.nama_wali,
              k.nomor_kamar, k.nama_gedung,
              u.nama_lengkap AS nama_penyetuju
            FROM perizinan_asrama p
            JOIN santri s ON s.id = p.santri_id
            LEFT JOIN kamar_asrama k ON k.id = s.kamar_id
            LEFT JOIN users u ON u.id = p.disetujui_oleh
            WHERE s.wali_user_id = ${user.id}
            ORDER BY p.tanggal_keluar DESC
          `
        : await sql`
            SELECT
              p.*,
              s.nama_lengkap AS nama_santri, s.nis AS nis_santri,
              s.no_wa_wali, s.nama_wali,
              k.nomor_kamar, k.nama_gedung,
              u.nama_lengkap AS nama_penyetuju
            FROM perizinan_asrama p
            JOIN santri s ON s.id = p.santri_id
            LEFT JOIN kamar_asrama k ON k.id = s.kamar_id
            LEFT JOIN users u ON u.id = p.disetujui_oleh
            ORDER BY p.tanggal_keluar DESC
          `;

    let result = rows.map((row) => ({
      ...row,
      id: Number(row.id),
      santri_id: Number(row.santri_id),
      status_izin: computeEffectiveStatusIzin(
        String(row.status_izin),
        String(row.batas_kembali),
        row.tanggal_kembali_aktual ? String(row.tanggal_kembali_aktual) : null
      ),
    }));

    const santriIdParam = user.role !== 'ortu' && req.query.santri_id ? parsePositiveInt(req.query.santri_id) : null;
    const statusParam = cleanText(req.query.status, 24);
    if (santriIdParam) result = result.filter((i) => i.santri_id === santriIdParam);
    if (statusParam) result = result.filter((i) => i.status_izin === statusParam);

    res.json(result);
  } catch (err) {
    console.error('GET /api/izin error:', err);
    res.status(500).json({ error: 'Gagal memuat data perizinan.' });
  }
});

app.post('/api/izin', requireAuth, requireRoles('admin', 'musyrif', 'ortu'), async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const user = req.user!;
    const santriId = parsePositiveInt(req.body?.santri_id);
    const jenis_izin = cleanText(req.body?.jenis_izin, 24) as JenisIzin;
    const alasan = cleanText(req.body?.alasan, 400);
    const tanggal_keluar = cleanText(req.body?.tanggal_keluar, 64);
    const batas_kembali = cleanText(req.body?.batas_kembali, 64);
    const catatan = cleanText(req.body?.catatan, 300) || null;

    if (!santriId || !VALID_JENIS_IZIN.has(jenis_izin) || !alasan || !tanggal_keluar || !batas_kembali) {
      res.status(400).json({ error: 'Lengkapi seluruh data perizinan dengan benar.' });
      return;
    }
    const tKeluar = new Date(tanggal_keluar);
    const tKembali = new Date(batas_kembali);
    if (Number.isNaN(tKeluar.getTime()) || Number.isNaN(tKembali.getTime()) || tKembali <= tKeluar) {
      res.status(400).json({ error: 'Batas kembali harus lebih akhir dari waktu keluar.' });
      return;
    }

    const [santri] = await sql`SELECT id, wali_user_id FROM santri WHERE id = ${santriId} LIMIT 1`;
    if (!santri) {
      res.status(404).json({ error: 'Data santri tidak ditemukan.' });
      return;
    }
    if (user.role === 'ortu' && Number(santri.wali_user_id) !== Number(user.id)) {
      res.status(403).json({ error: 'Wali santri hanya dapat mengajukan izin untuk anaknya sendiri.' });
      return;
    }

    const [created] = await sql`
      INSERT INTO perizinan_asrama (santri_id, jenis_izin, alasan, tanggal_keluar, batas_kembali, status_izin, catatan)
      VALUES (${santriId}, ${jenis_izin}, ${alasan}, ${tKeluar.toISOString()}, ${tKembali.toISOString()}, 'menunggu', ${catatan ?? (user.role === 'ortu' ? 'Diajukan secara online oleh Orang Tua / Wali' : null)})
      RETURNING *
    `;
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/izin error:', err);
    res.status(500).json({ error: 'Gagal mengajukan perizinan.' });
  }
});

app.patch('/api/izin/:id/status', requireAuth, requireRoles('admin', 'musyrif'), async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    const statusBaru = cleanText(req.body?.status_izin, 24) as StatusIzin;
    if (!id || !VALID_STATUS_IZIN.has(statusBaru)) {
      res.status(400).json({ error: 'Status perizinan tidak valid.' });
      return;
    }
    const catatanBaru = req.body?.catatan !== undefined ? cleanText(req.body.catatan, 300) || null : null;

    const [izin] = await sql`
      UPDATE perizinan_asrama
      SET
        status_izin = ${statusBaru},
        disetujui_oleh = ${req.user!.id},
        catatan = COALESCE(${catatanBaru}, catatan),
        tanggal_kembali_aktual = CASE WHEN ${statusBaru} = 'selesai' THEN NOW() ELSE tanggal_kembali_aktual END
      WHERE id = ${id}
      RETURNING *
    `;
    if (!izin) {
      res.status(404).json({ error: 'Data perizinan tidak ditemukan.' });
      return;
    }

    if (statusBaru === 'disetujui' || statusBaru === 'terlambat') {
      const nextPresence = izin.jenis_izin === 'pulang_menginap' ? 'pulang' : 'izin_keluar';
      await sql`UPDATE santri SET status_keberadaan = ${nextPresence} WHERE id = ${izin.santri_id}`;
    } else if (statusBaru === 'selesai') {
      await sql`UPDATE santri SET status_keberadaan = 'di_asrama' WHERE id = ${izin.santri_id}`;
    } else if (statusBaru === 'ditolak') {
      const otherActive = await sql`
        SELECT id FROM perizinan_asrama
        WHERE santri_id = ${izin.santri_id} AND id <> ${izin.id} AND status_izin IN ('disetujui', 'terlambat')
        LIMIT 1
      `;
      if (otherActive.length === 0) {
        await sql`UPDATE santri SET status_keberadaan = 'di_asrama' WHERE id = ${izin.santri_id}`;
      }
    }

    res.json(izin);
  } catch (err) {
    console.error('PATCH /api/izin/:id/status error:', err);
    res.status(500).json({ error: 'Gagal memperbarui status izin.' });
  }
});

app.delete('/api/izin/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID izin tidak valid.' });
      return;
    }
    const deleted = await sql`DELETE FROM perizinan_asrama WHERE id = ${id} RETURNING id`;
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Data izin tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/izin/:id error:', err);
    res.status(500).json({ error: 'Gagal menghapus data izin.' });
  }
});

// ==================== KEBERSIHAN & DISIPLIN ====================
app.get('/api/kebersihan', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const user = req.user!;
    const rows =
      user.role === 'ortu'
        ? await sql`
            SELECT
              l.*, k.nomor_kamar, k.nama_gedung,
              s.nama_lengkap AS nama_santri,
              u.nama_lengkap AS nama_pencatat
            FROM log_kebersihan_disiplin l
            JOIN kamar_asrama k ON k.id = l.kamar_id
            LEFT JOIN santri s ON s.id = l.santri_id
            LEFT JOIN users u ON u.id = l.dicatat_oleh
            WHERE (l.santri_id IN (SELECT id FROM santri WHERE wali_user_id = ${user.id}))
               OR (l.santri_id IS NULL AND l.kamar_id IN (SELECT kamar_id FROM santri WHERE wali_user_id = ${user.id} AND kamar_id IS NOT NULL))
            ORDER BY l.created_at DESC
          `
        : await sql`
            SELECT
              l.*, k.nomor_kamar, k.nama_gedung,
              s.nama_lengkap AS nama_santri,
              u.nama_lengkap AS nama_pencatat
            FROM log_kebersihan_disiplin l
            JOIN kamar_asrama k ON k.id = l.kamar_id
            LEFT JOIN santri s ON s.id = l.santri_id
            LEFT JOIN users u ON u.id = l.dicatat_oleh
            ORDER BY l.created_at DESC
          `;
    res.json(
      rows.map((l) => ({
        ...l,
        id: Number(l.id),
        poin: Number(l.poin),
        tanggal: String(l.tanggal).slice(0, 10),
      }))
    );
  } catch (err) {
    console.error('GET /api/kebersihan error:', err);
    res.status(500).json({ error: 'Gagal memuat log kebersihan.' });
  }
});

app.post('/api/kebersihan', requireAuth, requireRoles('admin', 'musyrif'), async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const kamar_id = parsePositiveInt(req.body?.kamar_id);
    const santri_id = req.body?.santri_id ? parsePositiveInt(req.body.santri_id) : null;
    const jenis = cleanText(req.body?.jenis, 24) as JenisLog;
    const deskripsi = cleanText(req.body?.deskripsi, 400);
    const rawPoin = Number(req.body?.poin);
    const tanggal = cleanText(req.body?.tanggal, 16) || new Date().toISOString().slice(0, 10);
    const rawSkor =
      req.body?.skor_kebersihan !== undefined && req.body?.skor_kebersihan !== ''
        ? Number(req.body.skor_kebersihan)
        : null;

    if (!kamar_id || !VALID_JENIS_LOG.has(jenis) || !deskripsi || Number.isNaN(rawPoin)) {
      res.status(400).json({ error: 'Lengkapi data penilaian kebersihan/kedisiplinan dengan benar.' });
      return;
    }
    const poin = jenis === 'pelanggaran' ? -Math.abs(Math.round(rawPoin)) : Math.abs(Math.round(rawPoin));
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(tanggal) ? tanggal : new Date().toISOString().slice(0, 10);

    const [log] = await sql`
      INSERT INTO log_kebersihan_disiplin (kamar_id, santri_id, jenis, deskripsi, poin, dicatat_oleh, tanggal)
      VALUES (${kamar_id}, ${santri_id}, ${jenis}, ${deskripsi}, ${poin}, ${req.user!.id}, ${safeDate})
      RETURNING *
    `;

    if (rawSkor !== null && !Number.isNaN(rawSkor) && rawSkor >= 0 && rawSkor <= 100) {
      await sql`
        UPDATE kamar_asrama SET skor_kebersihan_terakhir = ${Math.round(rawSkor)} WHERE id = ${kamar_id}
      `;
    }

    res.status(201).json({ log });
  } catch (err) {
    console.error('POST /api/kebersihan error:', err);
    res.status(500).json({ error: 'Gagal menyimpan catatan kebersihan.' });
  }
});

app.delete('/api/kebersihan/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID log tidak valid.' });
      return;
    }
    const deleted = await sql`DELETE FROM log_kebersihan_disiplin WHERE id = ${id} RETURNING id`;
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Log tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/kebersihan/:id error:', err);
    res.status(500).json({ error: 'Gagal menghapus log.' });
  }
});

// ==================== USERS (ADMIN ONLY) ====================
app.get('/api/users', requireAuth, requireRoles('admin'), async (_req, res) => {
  try {
    const sql = getSql()!;
    const rows = await sql`SELECT id, username, nama_lengkap, role, created_at FROM users ORDER BY id ASC`;
    res.json(rows.map((u) => ({ ...u, id: Number(u.id) })));
  } catch (err) {
    console.error('GET /api/users error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar akun.' });
  }
});

app.post('/api/users', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const username = cleanText(req.body?.username, 64).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const nama_lengkap = cleanText(req.body?.nama_lengkap, 120);
    const role = cleanText(req.body?.role, 20) as UserRole;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !nama_lengkap || !VALID_ROLES.has(role) || password.length < 6) {
      res.status(400).json({ error: 'Username, nama lengkap, peran, dan kata sandi (min 6 karakter) wajib diisi.' });
      return;
    }
    const dup = await sql`SELECT id FROM users WHERE LOWER(username) = ${username} LIMIT 1`;
    if (dup.length > 0) {
      res.status(409).json({ error: 'Username sudah digunakan.' });
      return;
    }
    const [created] = await sql`
      INSERT INTO users (username, password_hash, nama_lengkap, role)
      VALUES (${username}, ${hashPassword(password)}, ${nama_lengkap}, ${role})
      RETURNING id, username, nama_lengkap, role, created_at
    `;
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/users error:', err);
    res.status(500).json({ error: 'Gagal menambahkan akun.' });
  }
});

app.delete('/api/users/:id', requireAuth, requireRoles('admin'), async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const id = parsePositiveInt(req.params.id);
    if (!id || id === Number(req.user!.id)) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' });
      return;
    }
    const deleted = await sql`DELETE FROM users WHERE id = ${id} RETURNING id`;
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/users/:id error:', err);
    res.status(500).json({ error: 'Gagal menghapus akun.' });
  }
});

// ==================== STATS ====================
app.get('/api/stats', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const sql = getSql()!;
    const user = req.user!;

    if (user.role === 'ortu') {
      const children = await sql`
        SELECT id, kamar_id, status_keberadaan FROM santri WHERE wali_user_id = ${user.id}
      `;
      const izinRows = await sql`
        SELECT p.status_izin, p.batas_kembali, p.tanggal_kembali_aktual
        FROM perizinan_asrama p
        JOIN santri s ON s.id = p.santri_id
        WHERE s.wali_user_id = ${user.id}
      `;
      const eff = izinRows.map((i) =>
        computeEffectiveStatusIzin(
          String(i.status_izin),
          String(i.batas_kembali),
          i.tanggal_kembali_aktual ? String(i.tanggal_kembali_aktual) : null
        )
      );
      const roomSet = new Set(children.map((c) => c.kamar_id).filter(Boolean));
      res.json({
        total_kapasitas: children.length,
        total_terisi: children.length,
        total_kamar: roomSet.size,
        kamar_aktif: roomSet.size,
        total_santri: children.length,
        santri_di_asrama: children.filter((s) => s.status_keberadaan === 'di_asrama').length,
        santri_izin_keluar: children.filter((s) => s.status_keberadaan === 'izin_keluar').length,
        santri_pulang: children.filter((s) => s.status_keberadaan === 'pulang').length,
        izin_menunggu: eff.filter((st) => st === 'menunggu').length,
        izin_disetujui: eff.filter((st) => st === 'disetujui').length,
        izin_terlambat: eff.filter((st) => st === 'terlambat').length,
        rata_kebersihan: 0,
        gedung_breakdown: [],
        leaderboard_kebersihan: [],
      });
      return;
    }

    const kamarRows = await sql`
      SELECT
        k.id, k.nama_gedung, k.nomor_kamar, k.kategori, k.kapasitas,
        k.skor_kebersihan_terakhir, k.status_kamar,
        COUNT(s.id)::int AS jumlah_penghuni
      FROM kamar_asrama k
      LEFT JOIN santri s ON s.kamar_id = k.id
      GROUP BY k.id
      ORDER BY k.skor_kebersihan_terakhir DESC
    `;

    const santriRows = await sql`SELECT kamar_id, status_keberadaan FROM santri`;
    const izinRows = await sql`SELECT status_izin, batas_kembali, tanggal_kembali_aktual FROM perizinan_asrama`;

    const total_kapasitas = kamarRows.reduce((sum, k) => sum + Number(k.kapasitas), 0);
    const total_terisi = santriRows.filter((s) => s.kamar_id !== null).length;
    const rata_kebersihan =
      kamarRows.length > 0
        ? Math.round(kamarRows.reduce((sum, k) => sum + Number(k.skor_kebersihan_terakhir), 0) / kamarRows.length)
        : 0;

    const gedungMap = new Map<
      string,
      { nama_gedung: string; kategori: string; total_kamar: number; total_kapasitas: number; total_terisi: number; skor_sum: number }
    >();

    for (const k of kamarRows) {
      const key = String(k.nama_gedung);
      const entry = gedungMap.get(key) ?? {
        nama_gedung: key,
        kategori: String(k.kategori),
        total_kamar: 0,
        total_kapasitas: 0,
        total_terisi: 0,
        skor_sum: 0,
      };
      entry.total_kamar += 1;
      entry.total_kapasitas += Number(k.kapasitas);
      entry.total_terisi += Number(k.jumlah_penghuni);
      entry.skor_sum += Number(k.skor_kebersihan_terakhir);
      gedungMap.set(key, entry);
    }

    const gedung_breakdown = Array.from(gedungMap.values()).map((g) => ({
      nama_gedung: g.nama_gedung,
      kategori: g.kategori,
      total_kamar: g.total_kamar,
      total_kapasitas: g.total_kapasitas,
      total_terisi: g.total_terisi,
      persen_hunian: g.total_kapasitas > 0 ? Math.round((g.total_terisi / g.total_kapasitas) * 100) : 0,
      rata_skor_kebersihan: g.total_kamar > 0 ? Math.round(g.skor_sum / g.total_kamar) : 0,
    }));

    const effStatuses = izinRows.map((i) =>
      computeEffectiveStatusIzin(
        String(i.status_izin),
        String(i.batas_kembali),
        i.tanggal_kembali_aktual ? String(i.tanggal_kembali_aktual) : null
      )
    );

    res.json({
      total_kapasitas,
      total_terisi,
      total_kamar: kamarRows.length,
      kamar_aktif: kamarRows.filter((k) => k.status_kamar === 'aktif').length,
      total_santri: santriRows.length,
      santri_di_asrama: santriRows.filter((s) => s.status_keberadaan === 'di_asrama').length,
      santri_izin_keluar: santriRows.filter((s) => s.status_keberadaan === 'izin_keluar').length,
      santri_pulang: santriRows.filter((s) => s.status_keberadaan === 'pulang').length,
      izin_menunggu: effStatuses.filter((st) => st === 'menunggu').length,
      izin_disetujui: effStatuses.filter((st) => st === 'disetujui').length,
      izin_terlambat: effStatuses.filter((st) => st === 'terlambat').length,
      rata_kebersihan,
      gedung_breakdown,
      leaderboard_kebersihan: kamarRows.map((k) => ({
        id: Number(k.id),
        nama_gedung: k.nama_gedung,
        nomor_kamar: k.nomor_kamar,
        kategori: k.kategori,
        skor_kebersihan_terakhir: Number(k.skor_kebersihan_terakhir),
        jumlah_penghuni: Number(k.jumlah_penghuni),
        kapasitas: Number(k.kapasitas),
      })),
    });
  } catch (err) {
    console.error('GET /api/stats error:', err);
    res.status(500).json({ error: 'Gagal memuat statistik.' });
  }
});

// ==================== EXPORT CSV (ADMIN ONLY) ====================
app.get('/api/export/csv', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const sql = getSql()!;
    const type = cleanText(req.query.type, 24) || 'santri';
    const lines: string[] = [];

    if (type === 'izin') {
      lines.push(['NIS', 'Nama Santri', 'Kamar', 'Jenis Izin', 'Alasan', 'Keluar', 'Batas Kembali', 'Status', 'Catatan'].map(csvSafeCell).join(','));
      const rows = await sql`
        SELECT p.*, s.nis, s.nama_lengkap, k.nomor_kamar
        FROM perizinan_asrama p
        JOIN santri s ON s.id = p.santri_id
        LEFT JOIN kamar_asrama k ON k.id = s.kamar_id
        ORDER BY p.tanggal_keluar DESC
      `;
      for (const r of rows) {
        lines.push([r.nis, r.nama_lengkap, r.nomor_kamar ?? '-', r.jenis_izin, r.alasan, r.tanggal_keluar, r.batas_kembali, r.status_izin, r.catatan ?? ''].map(csvSafeCell).join(','));
      }
    } else if (type === 'kebersihan') {
      lines.push(['Tanggal', 'Gedung', 'Kamar', 'Santri', 'Jenis', 'Deskripsi', 'Poin', 'Dicatat Oleh'].map(csvSafeCell).join(','));
      const rows = await sql`
        SELECT l.*, k.nama_gedung, k.nomor_kamar, s.nama_lengkap AS nama_santri, u.nama_lengkap AS nama_pencatat
        FROM log_kebersihan_disiplin l
        JOIN kamar_asrama k ON k.id = l.kamar_id
        LEFT JOIN santri s ON s.id = l.santri_id
        LEFT JOIN users u ON u.id = l.dicatat_oleh
        ORDER BY l.created_at DESC
      `;
      for (const r of rows) {
        lines.push([String(r.tanggal).slice(0, 10), r.nama_gedung, r.nomor_kamar, r.nama_santri ?? 'Penilaian Kamar', r.jenis, r.deskripsi, r.poin, r.nama_pencatat ?? '-'].map(csvSafeCell).join(','));
      }
    } else {
      lines.push(['NIS', 'Nama Santri', 'Gedung', 'Kamar', 'Nama Wali', 'No WA Wali', 'Status Keberadaan'].map(csvSafeCell).join(','));
      const rows = await sql`
        SELECT s.*, k.nama_gedung, k.nomor_kamar
        FROM santri s
        LEFT JOIN kamar_asrama k ON k.id = s.kamar_id
        ORDER BY s.nama_lengkap ASC
      `;
      for (const r of rows) {
        lines.push([r.nis, r.nama_lengkap, r.nama_gedung ?? '-', r.nomor_kamar ?? 'Belum ditempatkan', r.nama_wali, r.no_wa_wali, r.status_keberadaan].map(csvSafeCell).join(','));
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="asrama-ulul-albab-${type}.csv"`);
    res.send(`\uFEFF${lines.join('\n')}`);
  } catch (err) {
    console.error('GET /api/export/csv error:', err);
    res.status(500).json({ error: 'Gagal mengekspor CSV.' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

export default app;
