import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  FileText,
  Printer,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  DashboardStats,
  KamarAsrama,
  LogKebersihanDisiplin,
  PerizinanAsrama,
  Santri,
} from '../types';
import {
  HERO_BANNER_PATH,
  formatTanggalWaktu,
  getSkorColor,
  labelJenisIzin,
  labelKeberadaan,
  labelRole,
  labelStatusIzin,
} from '../utils/format';

interface DashboardHomeProps {
  user: AuthUser;
  stats: DashboardStats;
  kamarList: KamarAsrama[];
  santriList: Santri[];
  izinList: PerizinanAsrama[];
  logsList: LogKebersihanDisiplin[];
  onNavigate: (tab: 'dashboard' | 'kamar' | 'perizinan' | 'kebersihan' | 'santri') => void;
  onOpenLaporan: () => void;
  onPrintIzin: (izin: PerizinanAsrama) => void;
}

export function DashboardHome({
  user,
  stats,
  kamarList,
  santriList,
  izinList,
  logsList,
  onNavigate,
  onOpenLaporan,
  onPrintIzin,
}: DashboardHomeProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // ==================== ORANG TUA / WALI PRIVATE VIEW ====================
  if (user.role === 'ortu') {
    const child = santriList[0];
    const childRoom = kamarList.find((k) => k.id === child?.kamar_id);
    const keberadaan = child ? labelKeberadaan(child.status_keberadaan) : null;

    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-2xl bg-[#1E3A52] text-white min-h-[170px] sm:min-h-[190px] flex items-end">
          {!heroImgFailed && (
            <img
              src={HERO_BANNER_PATH}
              alt="Asrama Ulul Albab"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-islamic-pattern opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E3A52]/95 via-[#1E3A52]/65 to-[#2F5D7C]/35" />
          <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <p className="font-arabic text-2xl text-[#C9A24B]" dir="rtl">
                بَيْتِيْ جَنَّتِيْ
              </p>
              <h1 className="text-xl sm:text-3xl font-bold tracking-tight mt-1">
                Assalamu’alaikum, {user.nama_lengkap}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1">
                Portal privasi wali santri — pantau kondisi asrama dan ajukan izin putra/putri Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('perizinan')}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#E89B5B] hover:bg-[#d88948] text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Ajukan Izin Online</span>
            </button>
          </div>
        </div>

        {!child ? (
          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center">
            <p className="text-sm text-[var(--text-muted)]">
              Belum ada data santri yang terhubung ke akun wali ini. Silakan hubungi Admin Asrama.
            </p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[var(--border-color)] pb-4">
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">Profil Santri Anda</p>
                  <h2 className="text-xl font-bold text-[var(--text-main)] mt-1">
                    {child.nama_lengkap}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                    NIS: {child.nis} · Wali: {child.nama_wali}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs text-[var(--text-muted)]">Status Keberadaan Saat Ini</p>
                  <p className={`text-lg font-bold mt-0.5 ${keberadaan?.colorClass}`}>
                    {keberadaan?.text}
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-5">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Gedung Asrama</p>
                  <p className="text-sm font-semibold text-[var(--text-main)] mt-1">
                    {child.nama_gedung ?? 'Belum ditempatkan'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Nomor Kamar</p>
                  <p className="text-sm font-semibold text-[var(--text-main)] mt-1">
                    {child.nomor_kamar ? `Kamar ${child.nomor_kamar}` : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Musyrif Pembina</p>
                  <p className="text-sm font-semibold text-[var(--text-main)] mt-1">
                    {child.nama_musyrif ?? 'Belum ditugaskan'}
                  </p>
                </div>
              </div>

              {childRoom && childRoom.jadwal_piket && childRoom.jadwal_piket.length > 0 && (
                <div className="pt-4 border-t border-[var(--border-color)]">
                  <h3 className="text-sm font-semibold text-[var(--text-main)] mb-3">
                    Jadwal Piket Kebersihan Kamar {childRoom.nomor_kamar}
                  </h3>
                  <div className="divide-y divide-[var(--border-color)]">
                    {childRoom.jadwal_piket.slice(0, 4).map((p) => (
                      <div key={p.hari} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                        <span className="font-semibold text-[var(--text-main)] w-20 shrink-0">{p.hari}</span>
                        <span className="text-[var(--text-muted)] flex-1 truncate">{p.tugas}</span>
                        <span className="text-[var(--text-main)] font-medium shrink-0">{p.petugas}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-main)]">Riwayat Izin Terakhir</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('perizinan')}
                  className="text-xs font-semibold text-[#2F5D7C] dark:text-[#E89B5B] hover:underline whitespace-nowrap"
                >
                  Lihat semua
                </button>
              </div>
              {izinList.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Belum ada riwayat perizinan.</p>
              ) : (
                <div className="divide-y divide-[var(--border-color)]">
                  {izinList.slice(0, 3).map((item) => {
                    const st = labelStatusIzin(item.status_izin);
                    return (
                      <div key={item.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-main)]">
                            {labelJenisIzin(item.jenis_izin)}
                          </span>
                          <span className={`text-xs font-semibold ${st.colorClass}`}>{st.text}</span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2">{item.alasan}</p>
                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {formatTanggalWaktu(item.tanggal_keluar)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-[var(--border-color)]">
                <h3 className="text-sm font-semibold text-[var(--text-main)] mb-2">
                  Catatan Kebersihan &amp; Adab
                </h3>
                {logsList.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Belum ada catatan.</p>
                ) : (
                  <div className="divide-y divide-[var(--border-color)]">
                    {logsList.slice(0, 3).map((log) => (
                      <div key={log.id} className="py-2 text-xs">
                        <p className="text-[var(--text-main)] font-medium line-clamp-2">{log.deskripsi}</p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                          {log.tanggal} · {log.poin >= 0 ? `+${log.poin}` : log.poin} poin
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== ADMIN / MUSYRIF / KEPSEK OVERVIEW ====================
  const occupancyPct =
    stats.total_kapasitas > 0 ? Math.round((stats.total_terisi / stats.total_kapasitas) * 100) : 0;
  const activeOutside = izinList.filter(
    (i) => i.status_izin === 'disetujui' || i.status_izin === 'terlambat'
  );
  const pendingIzin = izinList.filter((i) => i.status_izin === 'menunggu');

  return (
    <div className="space-y-6">
      {/* Hero Banner with Islamic Geometric Motif */}
      <div className="relative overflow-hidden rounded-2xl bg-[#1E3A52] text-white min-h-[175px] sm:min-h-[200px] flex items-end">
        {!heroImgFailed && (
          <img
            src={HERO_BANNER_PATH}
            alt="Halaman asrama Pesantren Ulul Albab"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-islamic-pattern opacity-65" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E3A52]/95 via-[#1E3A52]/65 to-[#2F5D7C]/35" />
        <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-arabic text-2xl sm:text-3xl text-[#C9A24B]" dir="rtl">
                بَيْتِيْ جَنَّتِيْ
              </p>
              <span className="text-xs text-amber-100/90">Rumahku adalah Surgaku</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight mt-2 text-balance">
              Asrama Santri TPQ &amp; Pesantren Ulul Albab
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1.5">
              Masuk sebagai <span className="font-semibold text-white">{user.nama_lengkap}</span> ·{' '}
              {labelRole(user.role)} · Yayasan Adrikma Ulul Albab, Cileungsi - Bogor
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            {(user.role === 'kepsek' || user.role === 'admin') && (
              <button
                type="button"
                onClick={onOpenLaporan}
                className="min-h-[44px] px-4 rounded-xl bg-white text-[#1E3A52] hover:bg-slate-100 text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Laporan Resmi</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(user.role === 'musyrif' ? 'perizinan' : 'kamar')}
              className="min-h-[44px] px-4 rounded-xl bg-[#E89B5B] hover:bg-[#d98a4a] text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <span>{user.role === 'musyrif' ? 'Kelola Perizinan' : 'Lihat Kamar'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Full-Width KPI Strip */}
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="text-xs font-medium">Terisi / Kapasitas</span>
            <Building2 className="w-4 h-4 text-[#2F5D7C] dark:text-[#7EB2D4]" />
          </div>
          <p className="text-2xl font-bold text-[var(--text-main)] tabular-nums mt-2">
            {stats.total_terisi} / {stats.total_kapasitas}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            {occupancyPct}% hunian · {stats.total_kamar} kamar
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="text-xs font-medium">Santri Di Asrama</span>
            <Users className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="text-2xl font-bold text-[#16A34A] tabular-nums mt-2">
            {stats.santri_di_asrama}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            dari {stats.total_santri} santri aktif
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="text-xs font-medium">Sedang Izin / Terlambat</span>
            <ShieldAlert className={`w-4 h-4 ${stats.izin_terlambat > 0 ? 'text-[#DC2626]' : 'text-[#D97706]'}`} />
          </div>
          <p className="text-2xl font-bold text-[var(--text-main)] tabular-nums mt-2">
            {stats.santri_izin_keluar + stats.santri_pulang}
          </p>
          <p className={`text-xs mt-1 tabular-nums font-medium ${stats.izin_terlambat > 0 ? 'text-[#DC2626]' : 'text-[#D97706]'}`}>
            {stats.izin_terlambat} terlambat · {stats.izin_menunggu} menunggu ACC
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="text-xs font-medium">Rata Kebersihan</span>
            <Sparkles className="w-4 h-4 text-[#C9A24B]" />
          </div>
          <p className="text-2xl font-bold text-[var(--text-main)] tabular-nums mt-2">
            {stats.rata_kebersihan}
          </p>
          <p className="text-xs text-[#16A34A] mt-1 font-medium">
            {getSkorColor(stats.rata_kebersihan).label}
          </p>
        </div>
      </div>

      {/* Main 2-Column Executive Section: CSS Bar Chart + Leaderboard Kamar Terbersih */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-main)]">
                Tingkat Hunian per Gedung
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Perbandingan kapasitas terpakai dan skor kebersihan rata-rata
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('kamar')}
              className="text-xs font-semibold text-[#2F5D7C] dark:text-[#E89B5B] hover:underline whitespace-nowrap shrink-0"
            >
              Kelola kamar
            </button>
          </div>

          <div className="space-y-5">
            {stats.gedung_breakdown.map((g) => {
              const barColor =
                g.persen_hunian >= 95 ? '#DC2626' : g.persen_hunian >= 70 ? '#D97706' : '#16A34A';
              return (
                <div key={g.nama_gedung} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <span className="text-sm font-semibold text-[var(--text-main)]">
                        {g.nama_gedung}
                      </span>
                      <span className="ml-2 text-xs text-[var(--text-muted)] capitalize">
                        · {g.kategori} ({g.total_kamar} kamar)
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-main)] tabular-nums shrink-0">
                      {g.total_terisi} / {g.total_kapasitas} ({g.persen_hunian}%)
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, g.persen_hunian)}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                    <span>Sisa {Math.max(0, g.total_kapasitas - g.total_terisi)} tempat tidur</span>
                    <span>Rata kebersihan: {g.rata_skor_kebersihan} / 100</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-main)]">
                Leaderboard Kamar Terbersih
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Peringkat berdasarkan skor sidak terakhir
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('kebersihan')}
              className="text-xs font-semibold text-[#2F5D7C] dark:text-[#E89B5B] hover:underline whitespace-nowrap shrink-0"
            >
              Sidak
            </button>
          </div>

          <div className="divide-y divide-[var(--border-color)]">
            {stats.leaderboard_kebersihan.map((k, idx) => {
              const sk = getSkorColor(k.skor_kebersihan_terakhir);
              return (
                <div key={k.id} className="py-3 flex items-center gap-3">
                  <span
                    className={`w-7 text-sm font-bold tabular-nums shrink-0 ${
                      idx === 0 ? 'text-[#C9A24B]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-main)] truncate">
                      Kamar {k.nomor_kamar} · {k.nama_gedung}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] capitalize tabular-nums">
                      {k.kategori} · {k.jumlah_penghuni}/{k.kapasitas} penghuni · {sk.label}
                    </p>
                  </div>
                  <span className={`text-base font-bold tabular-nums shrink-0 ${sk.colorClass}`}>
                    {k.skor_kebersihan_terakhir}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Operational Watchlist: Active/Late Permits & Pending Queue */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-[var(--text-main)]">
              Santri Sedang di Luar / Terlambat ({activeOutside.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('perizinan')}
              className="text-xs font-semibold text-[#2F5D7C] dark:text-[#E89B5B] hover:underline whitespace-nowrap shrink-0"
            >
              Pantau gerbang
            </button>
          </div>
          {activeOutside.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-4">
              Alhamdulillah, seluruh santri berada di lingkungan asrama.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-color)]">
              {activeOutside.map((item) => {
                const st = labelStatusIzin(item.status_izin);
                return (
                  <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-main)] truncate">
                        {item.nama_santri}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                        Kamar {item.nomor_kamar ?? '-'} · {labelJenisIzin(item.jenis_izin)} · Batas{' '}
                        {formatTanggalWaktu(item.batas_kembali)}
                      </p>
                      <p className={`text-xs font-semibold mt-1 ${st.colorClass}`}>{st.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPrintIzin(item)}
                      aria-label={`Cetak surat izin ${item.nama_santri}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] shrink-0"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-[var(--text-main)]">
              Antrean Pengajuan Izin ({pendingIzin.length})
            </h2>
            <ClipboardCheck className="w-4 h-4 text-[#D97706]" />
          </div>
          {pendingIzin.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-4">
              Tidak ada permohonan izin baru yang menunggu persetujuan.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-color)]">
              {pendingIzin.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-main)] truncate">
                      {item.nama_santri}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1">
                      {labelJenisIzin(item.jenis_izin)} · {item.alasan}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('perizinan')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[#2F5D7C] dark:text-[#E89B5B] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
                  >
                    Tinjau
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
