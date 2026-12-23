import type {
  JenisIzin,
  JenisLog,
  StatusIzin,
  StatusKamar,
  StatusKeberadaan,
  UserRole,
} from '../types';

export const HERO_BANNER_PATH = '/src/assets/images/hero_asrama_ulul_albab_1797992790734.jpg';

export function formatTanggal(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTanggalWaktu(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toLocalDateTimeInput(offsetHours = 0): string {
  const d = new Date(Date.now() + offsetHours * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function labelRole(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Admin Asrama';
    case 'musyrif':
      return 'Musyrif / Pembina';
    case 'kepsek':
      return 'Kepala Sekolah / Pengasuh';
    case 'ortu':
      return 'Orang Tua / Wali';
  }
}

export function labelKeberadaan(status: StatusKeberadaan): { text: string; colorClass: string } {
  switch (status) {
    case 'di_asrama':
      return { text: 'Di Asrama', colorClass: 'text-[#16A34A]' };
    case 'izin_keluar':
      return { text: 'Izin Keluar', colorClass: 'text-[#D97706]' };
    case 'pulang':
      return { text: 'Pulang', colorClass: 'text-[#D97706]' };
  }
}

export function labelJenisIzin(jenis: JenisIzin): string {
  switch (jenis) {
    case 'keluar_sebentar':
      return 'Keluar Sebentar';
    case 'pulang_menginap':
      return 'Pulang Menginap';
    case 'berobat':
      return 'Berobat';
  }
}

export function labelStatusIzin(status: StatusIzin): { text: string; colorClass: string } {
  switch (status) {
    case 'menunggu':
      return { text: 'Menunggu ACC', colorClass: 'text-[#D97706]' };
    case 'disetujui':
      return { text: 'Sedang Izin / Disetujui', colorClass: 'text-[#16A34A]' };
    case 'selesai':
      return { text: 'Selesai (Sudah Kembali)', colorClass: 'text-[#2F5D7C] dark:text-[#7EB2D4]' };
    case 'terlambat':
      return { text: 'Terlambat Kembali', colorClass: 'text-[#DC2626]' };
    case 'ditolak':
      return { text: 'Ditolak', colorClass: 'text-[#DC2626]' };
  }
}

export function labelJenisLog(jenis: JenisLog): { text: string; colorClass: string } {
  switch (jenis) {
    case 'kebersihan':
      return { text: 'Kebersihan', colorClass: 'text-[#16A34A]' };
    case 'prestasi_kamar':
      return { text: 'Prestasi Kamar', colorClass: 'text-[#C9A24B]' };
    case 'pelanggaran':
      return { text: 'Pelanggaran', colorClass: 'text-[#DC2626]' };
  }
}

export function getKapasitasStatus(terisi: number, kapasitas: number, status: StatusKamar) {
  if (status === 'perbaikan') {
    return {
      label: 'Perbaikan',
      textClass: 'text-[#D97706]',
      barColor: '#D97706',
    };
  }
  const ratio = kapasitas > 0 ? terisi / kapasitas : 0;
  if (terisi >= kapasitas) {
    return {
      label: 'Penuh',
      textClass: 'text-[#DC2626]',
      barColor: '#DC2626',
    };
  }
  if (ratio >= 0.7) {
    return {
      label: 'Hampir Penuh',
      textClass: 'text-[#D97706]',
      barColor: '#D97706',
    };
  }
  return {
    label: 'Tersedia',
    textClass: 'text-[#16A34A]',
    barColor: '#16A34A',
  };
}

export function getSkorColor(skor: number): { label: string; colorClass: string; hex: string } {
  if (skor >= 90) return { label: 'Sangat Bersih', colorClass: 'text-[#16A34A]', hex: '#16A34A' };
  if (skor >= 75) return { label: 'Bersih', colorClass: 'text-[#16A34A]', hex: '#16A34A' };
  if (skor >= 60) return { label: 'Cukup', colorClass: 'text-[#D97706]', hex: '#D97706' };
  return { label: 'Perlu Perhatian', colorClass: 'text-[#DC2626]', hex: '#DC2626' };
}

export function buildWaUrl(rawPhone: string | undefined, message: string): string | null {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits || digits.length < 9) return null;
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
