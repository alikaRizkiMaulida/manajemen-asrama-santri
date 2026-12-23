import { Printer, X } from 'lucide-react';
import type { DashboardStats, PerizinanAsrama } from '../types';
import {
  formatTanggal,
  formatTanggalWaktu,
  labelJenisIzin,
  labelStatusIzin,
} from '../utils/format';

interface SuratIzinModalProps {
  izin: PerizinanAsrama;
  onClose: () => void;
}

export function SuratIzinModal({ izin, onClose }: SuratIzinModalProps) {
  const statusInfo = labelStatusIzin(izin.status_izin);

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4 overflow-y-auto">
      <div className="print-sheet w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-white text-slate-900 shadow-2xl overflow-hidden max-h-[92dvh] sm:max-h-none flex flex-col sm:my-auto">
        <div className="no-print flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 shrink-0">
          <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
            Surat Izin Keluar / Pulang
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-10 space-y-5 overflow-y-auto">
          {/* Official Letterhead */}
          <div className="text-center border-b-2 border-[#1E3A52] pb-5">
            <p className="font-arabic text-2xl text-[#C9A24B] mb-1" dir="rtl">
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
            <h2 className="text-lg font-extrabold tracking-tight text-[#1E3A52] uppercase">
              Yayasan Adrikma Ulul Albab
            </h2>
            <p className="text-sm font-semibold text-[#2F5D7C]">
              TPQ &amp; Pesantren Tahfizh Ulul Albab — Asrama Santri
            </p>
            <p className="text-xs text-slate-600 mt-1">
              Cileungsi, Kabupaten Bogor, Jawa Barat · Telp/WA: Kesekretariatan Asrama
            </p>
          </div>

          <div className="text-center">
            <h3 className="text-base font-bold underline underline-offset-4 text-slate-900">
              SURAT IZIN {izin.jenis_izin === 'pulang_menginap' ? 'PULANG SANTRI' : 'KELUAR ASRAMA'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              Nomor: UA/IZIN/{new Date(izin.tanggal_keluar).getFullYear()}/{String(izin.id).padStart(4, '0')}
            </p>
          </div>

          <p className="text-sm leading-relaxed text-slate-700">
            Yang bertanda tangan di bawah ini Musyrif / Pembina Asrama Pesantren Ulul Albab
            memberikan keterangan izin kepada santri:
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border border-slate-200">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 w-32 sm:w-44 bg-slate-50">Nama Santri</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-semibold text-slate-900">{izin.nama_santri}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">NIS</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 tabular-nums text-slate-900">{izin.nis_santri}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Gedung / Kamar</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 text-slate-900">
                    {izin.nama_gedung ? `${izin.nama_gedung} · Kamar ${izin.nomor_kamar}` : 'Belum ditempatkan'}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Jenis Izin</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 text-slate-900">{labelJenisIzin(izin.jenis_izin)}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Keperluan / Alasan</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 text-slate-900">{izin.alasan}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Waktu Keluar</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 tabular-nums text-slate-900">{formatTanggalWaktu(izin.tanggal_keluar)}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Batas Kembali</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 tabular-nums font-semibold text-slate-900">{formatTanggalWaktu(izin.batas_kembali)}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Status Izin</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-semibold text-slate-900">{statusInfo.text}</td>
                </tr>
                <tr>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-slate-600 bg-slate-50">Wali Santri / WA</td>
                  <td className="px-3 sm:px-4 py-2 sm:py-2.5 text-slate-900">
                    {izin.nama_wali} ({izin.no_wa_wali})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {izin.catatan && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              <span className="font-semibold text-slate-800">Catatan Pembina:</span> {izin.catatan}
            </p>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Mohon surat ini ditunjukkan kepada petugas gerbang asrama saat keluar dan kembali.
            Santri wajib menjaga adab, shalat lima waktu, serta kembali tepat waktu sesuai batas yang ditetapkan.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 text-center text-xs text-slate-700">
            <div>
              <p>Orang Tua / Wali</p>
              <div className="h-12 sm:h-16" />
              <p className="font-semibold underline underline-offset-2">{izin.nama_wali || '....................'}</p>
            </div>
            <div>
              <p>Petugas Gerbang</p>
              <div className="h-12 sm:h-16" />
              <p className="font-semibold underline underline-offset-2">____________________</p>
            </div>
            <div>
              <p>Cileungsi, {formatTanggal(new Date().toISOString())}</p>
              <p className="mt-0.5">Musyrif Asrama</p>
              <div className="h-10 sm:h-12" />
              <p className="font-semibold underline underline-offset-2">{izin.nama_penyetuju || 'Musyrif Pembina'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface LaporanResmiModalProps {
  stats: DashboardStats;
  izinList: PerizinanAsrama[];
  onClose: () => void;
}

export function LaporanResmiModal({ stats, izinList, onClose }: LaporanResmiModalProps) {
  const activeIzin = izinList.filter((i) => i.status_izin === 'disetujui' || i.status_izin === 'terlambat');

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4 overflow-y-auto">
      <div className="print-sheet w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-white text-slate-900 shadow-2xl overflow-hidden max-h-[92dvh] sm:max-h-none flex flex-col sm:my-auto">
        <div className="no-print flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 shrink-0">
          <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
            Laporan Resmi Asrama
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-10 space-y-5 overflow-y-auto">
          <div className="text-center border-b-2 border-[#1E3A52] pb-5">
            <p className="font-arabic text-2xl text-[#C9A24B] mb-1" dir="rtl">
              بَيْتِيْ جَنَّتِيْ
            </p>
            <h2 className="text-lg font-extrabold tracking-tight text-[#1E3A52] uppercase">
              Laporan Eksekutif Asrama Santri
            </h2>
            <p className="text-sm font-semibold text-[#2F5D7C]">
              TPQ &amp; Pesantren Ulul Albab · Yayasan Adrikma Ulul Albab, Cileungsi - Bogor
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              Tanggal Cetak: {formatTanggalWaktu(new Date().toISOString())}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="border border-slate-200 rounded-xl p-3">
              <p className="text-xs text-slate-500">Hunian / Kapasitas</p>
              <p className="text-xl font-bold text-[#1E3A52] tabular-nums mt-1">
                {stats.total_terisi} / {stats.total_kapasitas}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <p className="text-xs text-slate-500">Di Asrama</p>
              <p className="text-xl font-bold text-[#16A34A] tabular-nums mt-1">{stats.santri_di_asrama}</p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <p className="text-xs text-slate-500">Sedang Izin / Terlambat</p>
              <p className="text-xl font-bold text-[#D97706] tabular-nums mt-1">
                {stats.santri_izin_keluar + stats.santri_pulang} ({stats.izin_terlambat})
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3">
              <p className="text-xs text-slate-500">Rata-rata Kebersihan</p>
              <p className="text-xl font-bold text-[#2F5D7C] tabular-nums mt-1">{stats.rata_kebersihan}</p>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">Rekapitulasi Tingkat Hunian per Gedung</h4>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-xs border border-slate-200">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-left">
                    <th className="px-3 py-2">Gedung</th>
                    <th className="px-3 py-2">Kategori</th>
                    <th className="px-3 py-2 text-right">Kamar</th>
                    <th className="px-3 py-2 text-right">Terisi / Kapasitas</th>
                    <th className="px-3 py-2 text-right">Hunian</th>
                    <th className="px-3 py-2 text-right">Skor Bersih</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.gedung_breakdown.map((g) => (
                    <tr key={g.nama_gedung} className="border-b border-slate-200 last:border-0">
                      <td className="px-3 py-2 font-medium">{g.nama_gedung}</td>
                      <td className="px-3 py-2 capitalize">{g.kategori}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{g.total_kamar}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {g.total_terisi} / {g.total_kapasitas}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{g.persen_hunian}%</td>
                      <td className="px-3 py-2 text-right tabular-nums">{g.rata_skor_kebersihan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">Leaderboard Kamar Terbersih</h4>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-xs border border-slate-200">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-left">
                    <th className="px-3 py-2 w-12">Peringkat</th>
                    <th className="px-3 py-2">Kamar</th>
                    <th className="px-3 py-2">Gedung</th>
                    <th className="px-3 py-2 text-right">Penghuni</th>
                    <th className="px-3 py-2 text-right">Skor</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.leaderboard_kebersihan.map((k, idx) => (
                    <tr key={k.id} className="border-b border-slate-200 last:border-0">
                      <td className="px-3 py-2 font-bold tabular-nums">#{idx + 1}</td>
                      <td className="px-3 py-2 font-semibold">{k.nomor_kamar}</td>
                      <td className="px-3 py-2">{k.nama_gedung}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {k.jumlah_penghuni} / {k.kapasitas}
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{k.skor_kebersihan_terakhir}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">
              Santri Sedang Izin / Terlambat Kembali ({activeIzin.length})
            </h4>
            {activeIzin.length === 0 ? (
              <p className="text-xs text-slate-500">Seluruh santri berada di asrama.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] text-xs border border-slate-200">
                  <thead className="bg-slate-50">
                    <tr className="border-b border-slate-200 text-left">
                      <th className="px-3 py-2">Santri</th>
                      <th className="px-3 py-2">Kamar</th>
                      <th className="px-3 py-2">Keperluan</th>
                      <th className="px-3 py-2">Batas Kembali</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeIzin.map((item) => (
                      <tr key={item.id} className="border-b border-slate-200 last:border-0">
                        <td className="px-3 py-2 font-semibold">{item.nama_santri}</td>
                        <td className="px-3 py-2">{item.nomor_kamar ?? '-'}</td>
                        <td className="px-3 py-2">{labelJenisIzin(item.jenis_izin)}</td>
                        <td className="px-3 py-2 tabular-nums">{formatTanggalWaktu(item.batas_kembali)}</td>
                        <td className="px-3 py-2 font-medium">{labelStatusIzin(item.status_izin).text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-6 text-center text-xs text-slate-700">
            <div className="w-56">
              <p>Cileungsi, {formatTanggal(new Date().toISOString())}</p>
              <p className="mt-0.5">Kepala Sekolah / Pengasuh</p>
              <div className="h-16" />
              <p className="font-semibold underline underline-offset-2">KH. Abdul Malik, S.Pd.I</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
