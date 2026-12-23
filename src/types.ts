export type UserRole = 'admin' | 'musyrif' | 'kepsek' | 'ortu';
export type KategoriKamar = 'putra' | 'putri';
export type StatusKamar = 'aktif' | 'perbaikan';
export type StatusKeberadaan = 'di_asrama' | 'izin_keluar' | 'pulang';
export type JenisIzin = 'keluar_sebentar' | 'pulang_menginap' | 'berobat';
export type StatusIzin = 'menunggu' | 'disetujui' | 'selesai' | 'terlambat' | 'ditolak';
export type JenisLog = 'kebersihan' | 'pelanggaran' | 'prestasi_kamar';

export interface AuthUser {
  id: number;
  username: string;
  nama_lengkap: string;
  role: UserRole;
  created_at: string;
}

export interface JadwalPiketItem {
  hari: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | 'Ahad';
  tugas: string;
  petugas: string;
}

export interface KamarAsrama {
  id: number;
  nama_gedung: string;
  nomor_kamar: string;
  kategori: KategoriKamar;
  kapasitas: number;
  musyrif_id: number | null;
  skor_kebersihan_terakhir: number;
  status_kamar: StatusKamar;
  nama_musyrif?: string;
  jumlah_penghuni: number;
  sisa_kapasitas: number;
  persen_hunian: number;
  jadwal_piket?: JadwalPiketItem[];
}

export interface Santri {
  id: number;
  nis: string;
  nama_lengkap: string;
  kamar_id: number | null;
  nama_wali: string;
  no_wa_wali: string;
  wali_user_id: number | null;
  status_keberadaan: StatusKeberadaan;
  created_at: string;
  nomor_kamar?: string | null;
  nama_gedung?: string | null;
  kategori_kamar?: KategoriKamar | null;
  nama_musyrif?: string | null;
}

export interface PerizinanAsrama {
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
  nama_santri?: string;
  nis_santri?: string;
  no_wa_wali?: string;
  nama_wali?: string;
  nomor_kamar?: string | null;
  nama_gedung?: string | null;
  nama_penyetuju?: string | null;
}

export interface LogKebersihanDisiplin {
  id: number;
  kamar_id: number;
  santri_id: number | null;
  jenis: JenisLog;
  deskripsi: string;
  poin: number;
  dicatat_oleh: number;
  tanggal: string;
  created_at: string;
  nomor_kamar?: string;
  nama_gedung?: string;
  nama_santri?: string | null;
  nama_pencatat?: string;
}

export interface GedungStat {
  nama_gedung: string;
  kategori: KategoriKamar;
  total_kamar: number;
  total_kapasitas: number;
  total_terisi: number;
  persen_hunian: number;
  rata_skor_kebersihan: number;
}

export interface DashboardStats {
  total_kapasitas: number;
  total_terisi: number;
  total_kamar: number;
  kamar_aktif: number;
  total_santri: number;
  santri_di_asrama: number;
  santri_izin_keluar: number;
  santri_pulang: number;
  izin_menunggu: number;
  izin_disetujui: number;
  izin_terlambat: number;
  rata_kebersihan: number;
  gedung_breakdown: GedungStat[];
  leaderboard_kebersihan: Array<{
    id: number;
    nama_gedung: string;
    nomor_kamar: string;
    kategori: KategoriKamar;
    skor_kebersihan_terakhir: number;
    jumlah_penghuni: number;
    kapasitas: number;
  }>;
}
