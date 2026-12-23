import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import neonApiApp, { detectDatabaseEnv } from './api/index.ts';

type UserRole = 'admin' | 'musyrif' | 'kepsek' | 'ortu';
type KategoriKamar = 'putra' | 'putri';
type StatusKamar = 'aktif' | 'perbaikan';
type StatusKeberadaan = 'di_asrama' | 'izin_keluar' | 'pulang';
type JenisIzin = 'keluar_sebentar' | 'pulang_menginap' | 'berobat';
type StatusIzin = 'menunggu' | 'disetujui' | 'selesai' | 'terlambat' | 'ditolak';
type JenisLog = 'kebersihan' | 'pelanggaran' | 'prestasi_kamar';

interface StoredUser {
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

interface StoredKamar {
  id: number;
  nama_gedung: string;
  nomor_kamar: string;
  kategori: KategoriKamar;
  kapasitas: number;
  musyrif_id: number | null;
  skor_kebersihan_terakhir: number;
  status_kamar: StatusKamar;
  jadwal_piket: JadwalPiketItem[];
}

interface StoredSantri {
  id: number;
  nis: string;
  nama_lengkap: string;
  kamar_id: number | null;
  nama_wali: string;
  no_wa_wali: string;
  wali_user_id: number | null;
  status_keberadaan: StatusKeberadaan;
  created_at: string;
}

interface StoredIzin {
  id: number;
  santri_id: number;
  jenis_izin: JenisIzin;
  alasan: string;
  tanggal_keluar: string;
  batas_kembali: string;
  tanggal_kembali_aktual: string | null;
  status_izin: StatusIzin;
  disetujui_oleh: number | null;
  catatan: string | null;
}

interface StoredLog {
  id: number;
  kamar_id: number;
  santri_id: number | null;
  jenis: JenisLog;
  deskripsi: string;
  poin: number;
  dicatat_oleh: number;
  tanggal: string;
  created_at: string;
}

interface StoreState {
  adminPasswordClaimed: boolean;
  seq: {
    users: number;
    kamar: number;
    santri: number;
    izin: number;
    logs: number;
  };
  users: StoredUser[];
  kamar_asrama: StoredKamar[];
  santri: StoredSantri[];
  perizinan_asrama: StoredIzin[];
  log_kebersihan_disiplin: StoredLog[];
}

interface TokenPayload {
  sub: number;
  username: string;
  role: UserRole;
  nama_lengkap: string;
  exp: number;
}

interface AuthedRequest extends Request {
  user?: StoredUser;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'asrama-store.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const VALID_ROLES = new Set<UserRole>(['admin', 'musyrif', 'kepsek', 'ortu']);
const VALID_KATEGORI = new Set<KategoriKamar>(['putra', 'putri']);
const VALID_STATUS_KAMAR = new Set<StatusKamar>(['aktif', 'perbaikan']);
const VALID_JENIS_IZIN = new Set<JenisIzin>(['keluar_sebentar', 'pulang_menginap', 'berobat']);
const VALID_STATUS_IZIN = new Set<StatusIzin>(['menunggu', 'disetujui', 'selesai', 'terlambat', 'ditolak']);
const VALID_JENIS_LOG = new Set<JenisLog>(['kebersihan', 'pelanggaran', 'prestasi_kamar']);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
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

function signToken(payload: TokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${signature}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'number' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function defaultPiketPutra(names: string[]): JadwalPiketItem[] {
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

function createInitialSeed(): StoreState {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const dateOnly = (offsetDays: number) =>
    new Date(now + offsetDays * 86_400_000).toISOString().slice(0, 10);

  // Unreachable random password hashes until claimed or overridden via env var,
  // while preview sandbox supports role switcher via /api/auth/demo-session.
  const unclaimedHash = () => hashPassword(crypto.randomBytes(24).toString('hex'));

  return {
    adminPasswordClaimed: Boolean(process.env.ADMIN_INITIAL_PASSWORD),
    seq: {
      users: 4,
      kamar: 4,
      santri: 8,
      izin: 5,
      logs: 5,
    },
    users: [
      {
        id: 1,
        username: 'admin',
        password_hash: process.env.ADMIN_INITIAL_PASSWORD
          ? hashPassword(process.env.ADMIN_INITIAL_PASSWORD)
          : unclaimedHash(),
        nama_lengkap: 'Ust. Ahmad Fauzi',
        role: 'admin',
        created_at: iso(-90 * 86_400_000),
      },
      {
        id: 2,
        username: 'musyrif',
        password_hash: unclaimedHash(),
        nama_lengkap: 'Ust. Muhammad Rizky',
        role: 'musyrif',
        created_at: iso(-80 * 86_400_000),
      },
      {
        id: 3,
        username: 'kepsek',
        password_hash: unclaimedHash(),
        nama_lengkap: 'KH. Abdul Malik, S.Pd.I',
        role: 'kepsek',
        created_at: iso(-120 * 86_400_000),
      },
      {
        id: 4,
        username: 'ortu',
        password_hash: unclaimedHash(),
        nama_lengkap: 'Bpk. Hendra Gunawan',
        role: 'ortu',
        created_at: iso(-60 * 86_400_000),
      },
    ],
    kamar_asrama: [
      {
        id: 1,
        nama_gedung: 'Gedung Al-Farabi',
        nomor_kamar: 'A-01',
        kategori: 'putra',
        kapasitas: 4,
        musyrif_id: 2,
        skor_kebersihan_terakhir: 94,
        status_kamar: 'aktif',
        jadwal_piket: defaultPiketPutra(['Zayd Al-Faruq', 'Rafi Pratama Putra', 'Farhan Maulana']),
      },
      {
        id: 2,
        nama_gedung: 'Gedung Al-Farabi',
        nomor_kamar: 'A-02',
        kategori: 'putra',
        kapasitas: 3,
        musyrif_id: 2,
        skor_kebersihan_terakhir: 86,
        status_kamar: 'aktif',
        jadwal_piket: defaultPiketPutra(['Ibrahim Hakim', 'Naufal Azka']),
      },
      {
        id: 3,
        nama_gedung: 'Gedung Khadijah',
        nomor_kamar: 'B-01',
        kategori: 'putri',
        kapasitas: 4,
        musyrif_id: 2,
        skor_kebersihan_terakhir: 96,
        status_kamar: 'aktif',
        jadwal_piket: defaultPiketPutra(['Aisyah Humaira', 'Zahra Kamila']),
      },
      {
        id: 4,
        nama_gedung: 'Gedung Khadijah',
        nomor_kamar: 'B-02',
        kategori: 'putri',
        kapasitas: 2,
        musyrif_id: 2,
        skor_kebersihan_terakhir: 78,
        status_kamar: 'aktif',
        jadwal_piket: defaultPiketPutra(['Hafshah Salma']),
      },
    ],
    santri: [
      {
        id: 1,
        nis: 'UA-2026-001',
        nama_lengkap: 'Zayd Al-Faruq',
        kamar_id: 1,
        nama_wali: 'Bpk. Hendra Gunawan',
        no_wa_wali: '6281234567801',
        wali_user_id: 4,
        status_keberadaan: 'di_asrama',
        created_at: iso(-60 * 86_400_000),
      },
      {
        id: 2,
        nis: 'UA-2026-002',
        nama_lengkap: 'Rafi Pratama Putra',
        kamar_id: 1,
        nama_wali: 'Bpk. Agus Salim',
        no_wa_wali: '6281234567802',
        wali_user_id: null,
        status_keberadaan: 'izin_keluar',
        created_at: iso(-58 * 86_400_000),
      },
      {
        id: 3,
        nis: 'UA-2026-003',
        nama_lengkap: 'Farhan Maulana',
        kamar_id: 1,
        nama_wali: 'Ibu Siti Aminah',
        no_wa_wali: '6281234567803',
        wali_user_id: null,
        status_keberadaan: 'di_asrama',
        created_at: iso(-55 * 86_400_000),
      },
      {
        id: 4,
        nis: 'UA-2026-004',
        nama_lengkap: 'Ibrahim Hakim',
        kamar_id: 2,
        nama_wali: 'Bpk. Dedi Kurniawan',
        no_wa_wali: '6281234567804',
        wali_user_id: null,
        status_keberadaan: 'pulang',
        created_at: iso(-52 * 86_400_000),
      },
      {
        id: 5,
        nis: 'UA-2026-005',
        nama_lengkap: 'Naufal Azka',
        kamar_id: 2,
        nama_wali: 'Ibu Rahmawati',
        no_wa_wali: '6281234567805',
        wali_user_id: null,
        status_keberadaan: 'di_asrama',
        created_at: iso(-49 * 86_400_000),
      },
      {
        id: 6,
        nis: 'UA-2026-006',
        nama_lengkap: 'Aisyah Humaira',
        kamar_id: 3,
        nama_wali: 'Bpk. Suryadi',
        no_wa_wali: '6281234567806',
        wali_user_id: null,
        status_keberadaan: 'di_asrama',
        created_at: iso(-46 * 86_400_000),
      },
      {
        id: 7,
        nis: 'UA-2026-007',
        nama_lengkap: 'Zahra Kamila',
        kamar_id: 3,
        nama_wali: 'Ibu Nurhasanah',
        no_wa_wali: '6281234567807',
        wali_user_id: null,
        status_keberadaan: 'izin_keluar',
        created_at: iso(-44 * 86_400_000),
      },
      {
        id: 8,
        nis: 'UA-2026-008',
        nama_lengkap: 'Hafshah Salma',
        kamar_id: 4,
        nama_wali: 'Bpk. Ridwan Hakim',
        no_wa_wali: '6281234567808',
        wali_user_id: null,
        status_keberadaan: 'di_asrama',
        created_at: iso(-40 * 86_400_000),
      },
    ],
    perizinan_asrama: [
      {
        id: 1,
        santri_id: 1,
        jenis_izin: 'pulang_menginap',
        alasan: 'Menghadiri acara tasyakuran keluarga di Depok',
        tanggal_keluar: iso(2 * 86_400_000),
        batas_kembali: iso(4 * 86_400_000),
        tanggal_kembali_aktual: null,
        status_izin: 'menunggu',
        disetujui_oleh: null,
        catatan: 'Diajukan oleh wali santri secara online',
      },
      {
        id: 2,
        santri_id: 2,
        jenis_izin: 'keluar_sebentar',
        alasan: 'Membeli perlengkapan kitab dan alat tulis di Cileungsi',
        tanggal_keluar: iso(-2 * 3_600_000),
        batas_kembali: iso(2 * 3_600_000),
        tanggal_kembali_aktual: null,
        status_izin: 'disetujui',
        disetujui_oleh: 2,
        catatan: 'Wajib kembali sebelum waktu Maghrib',
      },
      {
        id: 3,
        santri_id: 4,
        jenis_izin: 'pulang_menginap',
        alasan: 'Menjenguk nenek yang sedang dirawat di rumah',
        tanggal_keluar: iso(-2 * 86_400_000),
        batas_kembali: iso(-4 * 3_600_000),
        tanggal_kembali_aktual: null,
        status_izin: 'terlambat',
        disetujui_oleh: 2,
        catatan: 'Belum lapor gerbang, wali sudah dihubungi via WhatsApp',
      },
      {
        id: 4,
        santri_id: 6,
        jenis_izin: 'berobat',
        alasan: 'Kontrol gigi rutin di Klinik Adrikma',
        tanggal_keluar: iso(-3 * 86_400_000),
        batas_kembali: iso(-3 * 86_400_000 + 3 * 3_600_000),
        tanggal_kembali_aktual: iso(-3 * 86_400_000 + 2 * 3_600_000),
        status_izin: 'selesai',
        disetujui_oleh: 2,
        catatan: 'Sudah kembali ke asrama tepat waktu',
      },
      {
        id: 5,
        santri_id: 7,
        jenis_izin: 'berobat',
        alasan: 'Pemeriksaan demam ringan di puskesmas terdekat',
        tanggal_keluar: iso(-1 * 3_600_000),
        batas_kembali: iso(3 * 3_600_000),
        tanggal_kembali_aktual: null,
        status_izin: 'disetujui',
        disetujui_oleh: 2,
        catatan: 'Didampingi ustadzah pembina asrama',
      },
    ],
    log_kebersihan_disiplin: [
      {
        id: 1,
        kamar_id: 3,
        santri_id: null,
        jenis: 'prestasi_kamar',
        deskripsi: 'Kamar terbersih dan paling rapi pekan ini, rak mushaf tertata sempurna',
        poin: 20,
        dicatat_oleh: 2,
        tanggal: dateOnly(0),
        created_at: iso(-2 * 3_600_000),
      },
      {
        id: 2,
        kamar_id: 1,
        santri_id: null,
        jenis: 'kebersihan',
        deskripsi: 'Sidak pagi: lantai bersih, kasur rapi, sandal tersusun di rak depan',
        poin: 15,
        dicatat_oleh: 2,
        tanggal: dateOnly(0),
        created_at: iso(-5 * 3_600_000),
      },
      {
        id: 3,
        kamar_id: 2,
        santri_id: 5,
        jenis: 'pelanggaran',
        deskripsi: 'Terlambat mengikuti piket sapu teras ba’da Subuh',
        poin: -5,
        dicatat_oleh: 2,
        tanggal: dateOnly(-1),
        created_at: iso(-1 * 86_400_000),
      },
      {
        id: 4,
        kamar_id: 1,
        santri_id: 1,
        jenis: 'kebersihan',
        deskripsi: 'Berinisiatif membersihkan tempat wudhu dan merapikan mushola asrama',
        poin: 10,
        dicatat_oleh: 2,
        tanggal: dateOnly(-1),
        created_at: iso(-1.2 * 86_400_000),
      },
      {
        id: 5,
        kamar_id: 4,
        santri_id: null,
        jenis: 'kebersihan',
        deskripsi: 'Perlu perapian tambahan pada area jemuran dan rak sepatu bawah',
        poin: 5,
        dicatat_oleh: 2,
        tanggal: dateOnly(-2),
        created_at: iso(-2 * 86_400_000),
      },
    ],
  };
}

function loadStore(): StoreState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      return JSON.parse(raw) as StoreState;
    }
  } catch (err) {
    console.error('Gagal membaca data store, membuat seed awal baru:', err);
  }
  const initial = createInitialSeed();
  saveStore(initial);
  return initial;
}

function saveStore(state: StoreState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Gagal menyimpan data store:', err);
  }
}

const store = loadStore();

function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    username: u.username,
    nama_lengkap: u.nama_lengkap,
    role: u.role,
    created_at: u.created_at,
  };
}

function getEffectiveStatusIzin(item: StoredIzin): StatusIzin {
  if (
    item.status_izin === 'disetujui' &&
    !item.tanggal_kembali_aktual &&
    new Date(item.batas_kembali).getTime() < Date.now()
  ) {
    return 'terlambat';
  }
  return item.status_izin;
}

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${trimmed.replace(/"/g, '""')}"`;
}

function isValidWaNumber(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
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

function enrichKamar(k: StoredKamar) {
  const penghuni = store.santri.filter((s) => s.kamar_id === k.id).length;
  const musyrif = store.users.find((u) => u.id === k.musyrif_id);
  return {
    ...k,
    nama_musyrif: musyrif?.nama_lengkap ?? 'Belum ditugaskan',
    jumlah_penghuni: penghuni,
    sisa_kapasitas: Math.max(0, k.kapasitas - penghuni),
    persen_hunian: k.kapasitas > 0 ? Math.min(100, Math.round((penghuni / k.kapasitas) * 100)) : 0,
  };
}

function enrichSantri(s: StoredSantri) {
  const kamar = s.kamar_id ? store.kamar_asrama.find((k) => k.id === s.kamar_id) : null;
  const musyrif = kamar?.musyrif_id ? store.users.find((u) => u.id === kamar.musyrif_id) : null;
  return {
    ...s,
    nomor_kamar: kamar?.nomor_kamar ?? null,
    nama_gedung: kamar?.nama_gedung ?? null,
    kategori_kamar: kamar?.kategori ?? null,
    nama_musyrif: musyrif?.nama_lengkap ?? null,
  };
}

function enrichIzin(item: StoredIzin) {
  const santri = store.santri.find((s) => s.id === item.santri_id);
  const kamar = santri?.kamar_id ? store.kamar_asrama.find((k) => k.id === santri.kamar_id) : null;
  const approver = item.disetujui_oleh ? store.users.find((u) => u.id === item.disetujui_oleh) : null;
  return {
    ...item,
    status_izin: getEffectiveStatusIzin(item),
    nama_santri: santri?.nama_lengkap ?? 'Santri',
    nis_santri: santri?.nis ?? '-',
    no_wa_wali: santri?.no_wa_wali ?? '',
    nama_wali: santri?.nama_wali ?? '',
    nomor_kamar: kamar?.nomor_kamar ?? null,
    nama_gedung: kamar?.nama_gedung ?? null,
    nama_penyetuju: approver?.nama_lengkap ?? null,
  };
}

function enrichLog(log: StoredLog) {
  const kamar = store.kamar_asrama.find((k) => k.id === log.kamar_id);
  const santri = log.santri_id ? store.santri.find((s) => s.id === log.santri_id) : null;
  const pencatat = store.users.find((u) => u.id === log.dicatat_oleh);
  return {
    ...log,
    nomor_kamar: kamar?.nomor_kamar ?? '-',
    nama_gedung: kamar?.nama_gedung ?? '-',
    nama_santri: santri?.nama_lengkap ?? null,
    nama_pencatat: pencatat?.nama_lengkap ?? 'Petugas',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Basic security headers (no X-Frame-Options so AI Studio iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // If Neon DATABASE_URL is configured locally, route /api/* through the exact Neon serverless handler
  const neonEnv = detectDatabaseEnv();
  if (neonEnv.url) {
    console.log(`[Asrama Ulul Albab] Menggunakan Neon PostgreSQL via ${neonEnv.source}.`);
    app.use((req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        return neonApiApp(req, res, next);
      }
      next();
    });
  } else {
    console.log('[Asrama Ulul Albab] DATABASE_URL tidak ditemukan — menggunakan penyimpanan lokal (data/asrama-store.json).');
  }

  app.use(express.json({ limit: '1mb' }));

  // Auth middleware
  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengakses data asrama.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
      return;
    }
    const user = store.users.find((u) => u.id === payload.sub);
    if (!user) {
      res.status(401).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    req.user = user;
    next();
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

  // ==================== AUTH ROUTES ====================
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      adminPasswordClaimed: store.adminPasswordClaimed || Boolean(process.env.ADMIN_INITIAL_PASSWORD),
      demoSwitchEnabled: process.env.DISABLE_DEMO_LOGIN !== 'true',
      accounts: store.users.map((u) => ({
        username: u.username,
        nama_lengkap: u.nama_lengkap,
        role: u.role,
      })),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = cleanText(req.body?.username, 64).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }
    const user = store.users.find((u) => u.username.toLowerCase() === username);
    if (!user) {
      res.status(401).json({ error: 'Username atau kata sandi tidak sesuai.' });
      return;
    }

    // If ADMIN_INITIAL_PASSWORD is set via env, it overrides stored hash for admin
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

    const token = signToken({
      sub: user.id,
      username: user.username,
      role: user.role,
      nama_lengkap: user.nama_lengkap,
      exp: Date.now() + 12 * 3_600_000,
    });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    if (process.env.ADMIN_INITIAL_PASSWORD || store.adminPasswordClaimed) {
      res.status(409).json({ error: 'Kata sandi admin sudah ditetapkan.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      return;
    }
    const admin = store.users.find((u) => u.role === 'admin');
    if (!admin) {
      res.status(404).json({ error: 'Akun admin belum tersedia.' });
      return;
    }
    admin.password_hash = hashPassword(password);
    store.adminPasswordClaimed = true;
    saveStore(store);

    const token = signToken({
      sub: admin.id,
      username: admin.username,
      role: admin.role,
      nama_lengkap: admin.nama_lengkap,
      exp: Date.now() + 12 * 3_600_000,
    });
    res.json({ token, user: sanitizeUser(admin) });
  });

  app.post('/api/auth/demo-session', (req, res) => {
    if (process.env.DISABLE_DEMO_LOGIN === 'true') {
      res.status(403).json({ error: 'Mode pratinjau peran dinonaktifkan.' });
      return;
    }
    const role = cleanText(req.body?.role, 20) as UserRole;
    if (!VALID_ROLES.has(role)) {
      res.status(400).json({ error: 'Peran tidak valid.' });
      return;
    }
    const user = store.users.find((u) => u.role === role);
    if (!user) {
      res.status(404).json({ error: 'Akun untuk peran ini tidak ditemukan.' });
      return;
    }
    const token = signToken({
      sub: user.id,
      username: user.username,
      role: user.role,
      nama_lengkap: user.nama_lengkap,
      exp: Date.now() + 12 * 3_600_000,
    });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      runtime: 'local-store',
      envConfigured: false,
      dbConnected: true,
      tablesReady: true,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.user!) });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // ==================== KAMAR ASRAMA ====================
  app.get('/api/kamar', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    let list = store.kamar_asrama;
    if (user.role === 'ortu') {
      const childRoomIds = new Set(
        store.santri
          .filter((s) => s.wali_user_id === user.id && s.kamar_id)
          .map((s) => s.kamar_id!)
      );
      list = list.filter((k) => childRoomIds.has(k.id));
    }
    const enriched = list
      .map(enrichKamar)
      .sort((a, b) => a.nama_gedung.localeCompare(b.nama_gedung) || a.nomor_kamar.localeCompare(b.nomor_kamar));
    res.json(enriched);
  });

  app.post('/api/kamar', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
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
    const exists = store.kamar_asrama.some(
      (k) => k.nama_gedung.toLowerCase() === nama_gedung.toLowerCase() && k.nomor_kamar.toLowerCase() === nomor_kamar.toLowerCase()
    );
    if (exists) {
      res.status(409).json({ error: 'Nomor kamar tersebut sudah terdaftar di gedung yang sama.' });
      return;
    }

    store.seq.kamar += 1;
    const created: StoredKamar = {
      id: store.seq.kamar,
      nama_gedung,
      nomor_kamar,
      kategori,
      kapasitas,
      musyrif_id,
      skor_kebersihan_terakhir: 85,
      status_kamar,
      jadwal_piket: defaultPiketPutra(['Regu A', 'Regu B', 'Regu C']),
    };
    store.kamar_asrama.push(created);
    saveStore(store);
    res.status(201).json(enrichKamar(created));
  });

  app.patch('/api/kamar/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const kamar = id ? store.kamar_asrama.find((k) => k.id === id) : undefined;
    if (!kamar) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }

    const penghuni = store.santri.filter((s) => s.kamar_id === kamar.id).length;
    if (req.body?.kapasitas !== undefined) {
      const cap = parsePositiveInt(req.body.kapasitas);
      if (!cap || cap < penghuni) {
        res.status(400).json({
          error: `Kapasitas tidak boleh kurang dari jumlah penghuni aktif (${penghuni} santri).`,
        });
        return;
      }
      kamar.kapasitas = cap;
    }
    if (req.body?.nama_gedung) kamar.nama_gedung = cleanText(req.body.nama_gedung, 100);
    if (req.body?.nomor_kamar) kamar.nomor_kamar = cleanText(req.body.nomor_kamar, 32).toUpperCase();
    if (req.body?.kategori && VALID_KATEGORI.has(req.body.kategori)) kamar.kategori = req.body.kategori;
    if (req.body?.status_kamar && VALID_STATUS_KAMAR.has(req.body.status_kamar)) kamar.status_kamar = req.body.status_kamar;
    if (req.body?.musyrif_id !== undefined) {
      kamar.musyrif_id = req.body.musyrif_id ? parsePositiveInt(req.body.musyrif_id) : null;
    }
    saveStore(store);
    res.json(enrichKamar(kamar));
  });

  app.patch('/api/kamar/:id/piket', requireAuth, requireRoles('admin', 'musyrif'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const kamar = id ? store.kamar_asrama.find((k) => k.id === id) : undefined;
    if (!kamar) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }
    if (!Array.isArray(req.body?.jadwal_piket)) {
      res.status(400).json({ error: 'Format jadwal piket tidak valid.' });
      return;
    }
    const allowedDays = new Set(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Ahad']);
    const sanitized: JadwalPiketItem[] = req.body.jadwal_piket
      .filter((item: JadwalPiketItem) => item && allowedDays.has(item.hari))
      .map((item: JadwalPiketItem) => ({
        hari: item.hari,
        tugas: cleanText(item.tugas, 160),
        petugas: cleanText(item.petugas, 120),
      }));
    kamar.jadwal_piket = sanitized;
    saveStore(store);
    res.json(enrichKamar(kamar));
  });

  app.delete('/api/kamar/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const idx = id ? store.kamar_asrama.findIndex((k) => k.id === id) : -1;
    if (idx === -1) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }
    const penghuni = store.santri.filter((s) => s.kamar_id === id).length;
    if (penghuni > 0) {
      res.status(409).json({
        error: `Kamar masih dihuni ${penghuni} santri. Pindahkan santri terlebih dahulu sebelum menghapus.`,
      });
      return;
    }
    store.kamar_asrama.splice(idx, 1);
    store.log_kebersihan_disiplin = store.log_kebersihan_disiplin.filter((l) => l.kamar_id !== id);
    saveStore(store);
    res.json({ ok: true });
  });

  // ==================== SANTRI ====================
  app.get('/api/santri', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    let list = store.santri;
    if (user.role === 'ortu') {
      list = list.filter((s) => s.wali_user_id === user.id);
    } else {
      const kamarIdParam = req.query.kamar_id ? parsePositiveInt(req.query.kamar_id) : null;
      const statusParam = cleanText(req.query.status, 24);
      const q = cleanText(req.query.q, 100).toLowerCase();
      if (kamarIdParam) list = list.filter((s) => s.kamar_id === kamarIdParam);
      if (statusParam) list = list.filter((s) => s.status_keberadaan === statusParam);
      if (q) {
        list = list.filter(
          (s) =>
            s.nama_lengkap.toLowerCase().includes(q) ||
            s.nis.toLowerCase().includes(q) ||
            s.nama_wali.toLowerCase().includes(q)
        );
      }
    }
    res.json(list.map(enrichSantri));
  });

  app.post('/api/santri', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const nis = cleanText(req.body?.nis, 32).toUpperCase();
    const nama_lengkap = cleanText(req.body?.nama_lengkap, 120);
    const nama_wali = cleanText(req.body?.nama_wali, 120);
    const no_wa_wali = cleanText(req.body?.no_wa_wali, 24).replace(/\D/g, '');
    const kamar_id = req.body?.kamar_id ? parsePositiveInt(req.body.kamar_id) : null;

    if (!nis || !nama_lengkap || !nama_wali || !isValidWaNumber(no_wa_wali)) {
      res.status(400).json({ error: 'NIS, nama santri, nama wali, dan nomor WhatsApp wali yang valid wajib diisi.' });
      return;
    }
    if (store.santri.some((s) => s.nis.toLowerCase() === nis.toLowerCase())) {
      res.status(409).json({ error: 'NIS tersebut sudah terdaftar.' });
      return;
    }
    if (kamar_id) {
      const kamar = store.kamar_asrama.find((k) => k.id === kamar_id);
      if (!kamar) {
        res.status(404).json({ error: 'Kamar tujuan tidak ditemukan.' });
        return;
      }
      if (kamar.status_kamar !== 'aktif') {
        res.status(409).json({ error: 'Kamar tujuan sedang dalam perbaikan.' });
        return;
      }
      const terisi = store.santri.filter((s) => s.kamar_id === kamar_id).length;
      if (terisi >= kamar.kapasitas) {
        res.status(409).json({ error: `Kamar ${kamar.nomor_kamar} sudah penuh (${terisi}/${kamar.kapasitas}).` });
        return;
      }
    }

    store.seq.santri += 1;
    const created: StoredSantri = {
      id: store.seq.santri,
      nis,
      nama_lengkap,
      kamar_id,
      nama_wali,
      no_wa_wali,
      wali_user_id: req.body?.wali_user_id ? parsePositiveInt(req.body.wali_user_id) : null,
      status_keberadaan: 'di_asrama',
      created_at: new Date().toISOString(),
    };
    store.santri.push(created);
    saveStore(store);
    res.status(201).json(enrichSantri(created));
  });

  app.patch('/api/santri/:id/pindah-kamar', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const santri = id ? store.santri.find((s) => s.id === id) : undefined;
    if (!santri) {
      res.status(404).json({ error: 'Data santri tidak ditemukan.' });
      return;
    }
    const kamarBaruId =
      req.body?.kamar_id === null || req.body?.kamar_id === ''
        ? null
        : parsePositiveInt(req.body?.kamar_id);

    if (kamarBaruId !== null) {
      const target = store.kamar_asrama.find((k) => k.id === kamarBaruId);
      if (!target) {
        res.status(404).json({ error: 'Kamar tujuan tidak ditemukan.' });
        return;
      }
      if (target.status_kamar !== 'aktif') {
        res.status(409).json({ error: `Kamar ${target.nomor_kamar} sedang dalam status perbaikan.` });
        return;
      }
      const penghuniTarget = store.santri.filter(
        (s) => s.kamar_id === kamarBaruId && s.id !== santri.id
      ).length;
      if (penghuniTarget >= target.kapasitas) {
        res.status(409).json({
          error: `Mutasi gagal: Kamar ${target.nomor_kamar} (${target.nama_gedung}) sudah penuh (${penghuniTarget}/${target.kapasitas}).`,
        });
        return;
      }
    }

    santri.kamar_id = kamarBaruId;
    saveStore(store);
    res.json(enrichSantri(santri));
  });

  app.delete('/api/santri/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const idx = id ? store.santri.findIndex((s) => s.id === id) : -1;
    if (idx === -1) {
      res.status(404).json({ error: 'Santri tidak ditemukan.' });
      return;
    }
    store.santri.splice(idx, 1);
    store.perizinan_asrama = store.perizinan_asrama.filter((i) => i.santri_id !== id);
    store.log_kebersihan_disiplin = store.log_kebersihan_disiplin.filter((l) => l.santri_id !== id);
    saveStore(store);
    res.json({ ok: true });
  });

  // ==================== PERIZINAN ASRAMA ====================
  app.get('/api/izin', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    let list = store.perizinan_asrama;
    if (user.role === 'ortu') {
      const childIds = new Set(store.santri.filter((s) => s.wali_user_id === user.id).map((s) => s.id));
      list = list.filter((i) => childIds.has(i.santri_id));
    } else {
      const santriIdParam = req.query.santri_id ? parsePositiveInt(req.query.santri_id) : null;
      if (santriIdParam) list = list.filter((i) => i.santri_id === santriIdParam);
    }

    const statusParam = cleanText(req.query.status, 24);
    let enriched = list.map(enrichIzin);
    if (statusParam) {
      enriched = enriched.filter((i) => i.status_izin === statusParam);
    }
    enriched.sort((a, b) => new Date(b.tanggal_keluar).getTime() - new Date(a.tanggal_keluar).getTime());
    res.json(enriched);
  });

  app.post('/api/izin', requireAuth, requireRoles('admin', 'musyrif', 'ortu'), (req: AuthedRequest, res) => {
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

    const santri = store.santri.find((s) => s.id === santriId);
    if (!santri) {
      res.status(404).json({ error: 'Data santri tidak ditemukan.' });
      return;
    }
    if (user.role === 'ortu' && santri.wali_user_id !== user.id) {
      res.status(403).json({ error: 'Wali santri hanya dapat mengajukan izin untuk anaknya sendiri.' });
      return;
    }

    store.seq.izin += 1;
    const created: StoredIzin = {
      id: store.seq.izin,
      santri_id: santriId,
      jenis_izin,
      alasan,
      tanggal_keluar: tKeluar.toISOString(),
      batas_kembali: tKembali.toISOString(),
      tanggal_kembali_aktual: null,
      status_izin: 'menunggu',
      disetujui_oleh: null,
      catatan: catatan ?? (user.role === 'ortu' ? 'Diajukan secara online oleh Orang Tua / Wali' : null),
    };
    store.perizinan_asrama.push(created);
    saveStore(store);
    res.status(201).json(enrichIzin(created));
  });

  app.patch('/api/izin/:id/status', requireAuth, requireRoles('admin', 'musyrif'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const izin = id ? store.perizinan_asrama.find((i) => i.id === id) : undefined;
    if (!izin) {
      res.status(404).json({ error: 'Data perizinan tidak ditemukan.' });
      return;
    }
    const statusBaru = cleanText(req.body?.status_izin, 24) as StatusIzin;
    if (!VALID_STATUS_IZIN.has(statusBaru)) {
      res.status(400).json({ error: 'Status perizinan tidak valid.' });
      return;
    }
    const catatanBaru = req.body?.catatan !== undefined ? cleanText(req.body.catatan, 300) : undefined;

    izin.status_izin = statusBaru;
    izin.disetujui_oleh = req.user!.id;
    if (catatanBaru !== undefined) izin.catatan = catatanBaru || null;

    const santri = store.santri.find((s) => s.id === izin.santri_id);
    if (santri) {
      if (statusBaru === 'disetujui' || statusBaru === 'terlambat') {
        santri.status_keberadaan =
          izin.jenis_izin === 'pulang_menginap' ? 'pulang' : 'izin_keluar';
      } else if (statusBaru === 'selesai') {
        izin.tanggal_kembali_aktual = new Date().toISOString();
        santri.status_keberadaan = 'di_asrama';
      } else if (statusBaru === 'ditolak') {
        const hasOtherActive = store.perizinan_asrama.some(
          (other) =>
            other.id !== izin.id &&
            other.santri_id === santri.id &&
            (other.status_izin === 'disetujui' || other.status_izin === 'terlambat')
        );
        if (!hasOtherActive) {
          santri.status_keberadaan = 'di_asrama';
        }
      }
    }

    saveStore(store);
    res.json(enrichIzin(izin));
  });

  app.delete('/api/izin/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const idx = id ? store.perizinan_asrama.findIndex((i) => i.id === id) : -1;
    if (idx === -1) {
      res.status(404).json({ error: 'Data izin tidak ditemukan.' });
      return;
    }
    store.perizinan_asrama.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // ==================== KEBERSIHAN & DISIPLIN ====================
  app.get('/api/kebersihan', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    let list = store.log_kebersihan_disiplin;
    if (user.role === 'ortu') {
      const children = store.santri.filter((s) => s.wali_user_id === user.id);
      const childIds = new Set(children.map((s) => s.id));
      const roomIds = new Set(children.filter((s) => s.kamar_id).map((s) => s.kamar_id!));
      list = list.filter(
        (l) =>
          (l.santri_id !== null && childIds.has(l.santri_id)) ||
          (l.santri_id === null && roomIds.has(l.kamar_id))
      );
    } else {
      const kamarId = req.query.kamar_id ? parsePositiveInt(req.query.kamar_id) : null;
      const jenis = cleanText(req.query.jenis, 24);
      if (kamarId) list = list.filter((l) => l.kamar_id === kamarId);
      if (jenis) list = list.filter((l) => l.jenis === jenis);
    }
    const enriched = list
      .map(enrichLog)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    res.json(enriched);
  });

  app.post('/api/kebersihan', requireAuth, requireRoles('admin', 'musyrif'), (req: AuthedRequest, res) => {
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

    const kamar = store.kamar_asrama.find((k) => k.id === kamar_id);
    if (!kamar) {
      res.status(404).json({ error: 'Kamar tidak ditemukan.' });
      return;
    }
    if (santri_id && !store.santri.some((s) => s.id === santri_id)) {
      res.status(404).json({ error: 'Santri tidak ditemukan.' });
      return;
    }

    const poin =
      jenis === 'pelanggaran' ? -Math.abs(Math.round(rawPoin)) : Math.abs(Math.round(rawPoin));

    if (rawSkor !== null) {
      if (Number.isNaN(rawSkor) || rawSkor < 0 || rawSkor > 100) {
        res.status(400).json({ error: 'Skor kebersihan kamar harus antara 0 hingga 100.' });
        return;
      }
      kamar.skor_kebersihan_terakhir = Math.round(rawSkor);
    }

    store.seq.logs += 1;
    const created: StoredLog = {
      id: store.seq.logs,
      kamar_id,
      santri_id,
      jenis,
      deskripsi,
      poin,
      dicatat_oleh: req.user!.id,
      tanggal: /^\d{4}-\d{2}-\d{2}$/.test(tanggal) ? tanggal : new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    };
    store.log_kebersihan_disiplin.push(created);
    saveStore(store);
    res.status(201).json({
      log: enrichLog(created),
      kamar: enrichKamar(kamar),
    });
  });

  app.delete('/api/kebersihan/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    const idx = id ? store.log_kebersihan_disiplin.findIndex((l) => l.id === id) : -1;
    if (idx === -1) {
      res.status(404).json({ error: 'Log tidak ditemukan.' });
      return;
    }
    store.log_kebersihan_disiplin.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // ==================== USERS (ADMIN ONLY) ====================
  app.get('/api/users', requireAuth, requireRoles('admin'), (_req, res) => {
    res.json(store.users.map(sanitizeUser));
  });

  app.post('/api/users', requireAuth, requireRoles('admin'), (req, res) => {
    const username = cleanText(req.body?.username, 64).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const nama_lengkap = cleanText(req.body?.nama_lengkap, 120);
    const role = cleanText(req.body?.role, 20) as UserRole;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !nama_lengkap || !VALID_ROLES.has(role) || password.length < 6) {
      res.status(400).json({ error: 'Username, nama lengkap, peran, dan kata sandi (min 6 karakter) wajib diisi.' });
      return;
    }
    if (store.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'Username sudah digunakan.' });
      return;
    }

    store.seq.users += 1;
    const created: StoredUser = {
      id: store.seq.users,
      username,
      password_hash: hashPassword(password),
      nama_lengkap,
      role,
      created_at: new Date().toISOString(),
    };
    store.users.push(created);
    saveStore(store);
    res.status(201).json(sanitizeUser(created));
  });

  app.delete('/api/users/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id || id === req.user!.id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' });
      return;
    }
    const idx = store.users.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    store.users.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // ==================== STATS ====================
  app.get('/api/stats', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (user.role === 'ortu') {
      const children = store.santri.filter((s) => s.wali_user_id === user.id);
      const childIds = new Set(children.map((s) => s.id));
      const izinAnak = store.perizinan_asrama.filter((i) => childIds.has(i.santri_id));
      res.json({
        total_kapasitas: children.length,
        total_terisi: children.length,
        total_kamar: new Set(children.map((c) => c.kamar_id).filter(Boolean)).size,
        kamar_aktif: new Set(children.map((c) => c.kamar_id).filter(Boolean)).size,
        total_santri: children.length,
        santri_di_asrama: children.filter((s) => s.status_keberadaan === 'di_asrama').length,
        santri_izin_keluar: children.filter((s) => s.status_keberadaan === 'izin_keluar').length,
        santri_pulang: children.filter((s) => s.status_keberadaan === 'pulang').length,
        izin_menunggu: izinAnak.filter((i) => getEffectiveStatusIzin(i) === 'menunggu').length,
        izin_disetujui: izinAnak.filter((i) => getEffectiveStatusIzin(i) === 'disetujui').length,
        izin_terlambat: izinAnak.filter((i) => getEffectiveStatusIzin(i) === 'terlambat').length,
        rata_kebersihan: 0,
        gedung_breakdown: [],
        leaderboard_kebersihan: [],
      });
      return;
    }

    const enrichedKamar = store.kamar_asrama.map(enrichKamar);
    const total_kapasitas = enrichedKamar.reduce((sum, k) => sum + k.kapasitas, 0);
    const total_terisi = store.santri.filter((s) => s.kamar_id !== null).length;
    const rata_kebersihan =
      enrichedKamar.length > 0
        ? Math.round(
            enrichedKamar.reduce((sum, k) => sum + k.skor_kebersihan_terakhir, 0) / enrichedKamar.length
          )
        : 0;

    const gedungMap = new Map<
      string,
      {
        nama_gedung: string;
        kategori: KategoriKamar;
        total_kamar: number;
        total_kapasitas: number;
        total_terisi: number;
        skor_sum: number;
      }
    >();

    for (const k of enrichedKamar) {
      const existing = gedungMap.get(k.nama_gedung) ?? {
        nama_gedung: k.nama_gedung,
        kategori: k.kategori,
        total_kamar: 0,
        total_kapasitas: 0,
        total_terisi: 0,
        skor_sum: 0,
      };
      existing.total_kamar += 1;
      existing.total_kapasitas += k.kapasitas;
      existing.total_terisi += k.jumlah_penghuni;
      existing.skor_sum += k.skor_kebersihan_terakhir;
      gedungMap.set(k.nama_gedung, existing);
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

    const leaderboard_kebersihan = [...enrichedKamar]
      .sort((a, b) => b.skor_kebersihan_terakhir - a.skor_kebersihan_terakhir)
      .map((k) => ({
        id: k.id,
        nama_gedung: k.nama_gedung,
        nomor_kamar: k.nomor_kamar,
        kategori: k.kategori,
        skor_kebersihan_terakhir: k.skor_kebersihan_terakhir,
        jumlah_penghuni: k.jumlah_penghuni,
        kapasitas: k.kapasitas,
      }));

    const izinStatuses = store.perizinan_asrama.map(getEffectiveStatusIzin);

    res.json({
      total_kapasitas,
      total_terisi,
      total_kamar: enrichedKamar.length,
      kamar_aktif: enrichedKamar.filter((k) => k.status_kamar === 'aktif').length,
      total_santri: store.santri.length,
      santri_di_asrama: store.santri.filter((s) => s.status_keberadaan === 'di_asrama').length,
      santri_izin_keluar: store.santri.filter((s) => s.status_keberadaan === 'izin_keluar').length,
      santri_pulang: store.santri.filter((s) => s.status_keberadaan === 'pulang').length,
      izin_menunggu: izinStatuses.filter((st) => st === 'menunggu').length,
      izin_disetujui: izinStatuses.filter((st) => st === 'disetujui').length,
      izin_terlambat: izinStatuses.filter((st) => st === 'terlambat').length,
      rata_kebersihan,
      gedung_breakdown,
      leaderboard_kebersihan,
    });
  });

  // ==================== EXPORT CSV (ADMIN ONLY) ====================
  app.get('/api/export/csv', requireAuth, requireRoles('admin'), (req, res) => {
    const type = cleanText(req.query.type, 24) || 'santri';
    let lines: string[] = [];
    if (type === 'izin') {
      lines.push(['NIS', 'Nama Santri', 'Kamar', 'Jenis Izin', 'Alasan', 'Keluar', 'Batas Kembali', 'Status', 'Catatan'].map(csvSafeCell).join(','));
      for (const item of store.perizinan_asrama.map(enrichIzin)) {
        lines.push(
          [
            item.nis_santri,
            item.nama_santri,
            item.nomor_kamar ?? '-',
            item.jenis_izin,
            item.alasan,
            item.tanggal_keluar,
            item.batas_kembali,
            item.status_izin,
            item.catatan ?? '',
          ]
            .map(csvSafeCell)
            .join(',')
        );
      }
    } else if (type === 'kebersihan') {
      lines.push(['Tanggal', 'Gedung', 'Kamar', 'Santri', 'Jenis', 'Deskripsi', 'Poin', 'Dicatat Oleh'].map(csvSafeCell).join(','));
      for (const log of store.log_kebersihan_disiplin.map(enrichLog)) {
        lines.push(
          [
            log.tanggal,
            log.nama_gedung,
            log.nomor_kamar,
            log.nama_santri ?? 'Penilaian Kamar',
            log.jenis,
            log.deskripsi,
            log.poin,
            log.nama_pencatat,
          ]
            .map(csvSafeCell)
            .join(',')
        );
      }
    } else {
      lines.push(['NIS', 'Nama Santri', 'Gedung', 'Kamar', 'Nama Wali', 'No WA Wali', 'Status Keberadaan'].map(csvSafeCell).join(','));
      for (const s of store.santri.map(enrichSantri)) {
        lines.push(
          [s.nis, s.nama_lengkap, s.nama_gedung ?? '-', s.nomor_kamar ?? 'Belum ditempatkan', s.nama_wali, s.no_wa_wali, s.status_keberadaan]
            .map(csvSafeCell)
            .join(',')
        );
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="asrama-ulul-albab-${type}.csv"`);
    res.send(`\uFEFF${lines.join('\n')}`);
  });

  // Unknown API route
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Asrama Ulul Albab berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
