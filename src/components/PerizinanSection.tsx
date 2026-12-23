import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  MessageCircle,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  JenisIzin,
  PerizinanAsrama,
  Santri,
  StatusIzin,
} from '../types';
import { readApiJson } from '../utils/api';
import {
  buildWaUrl,
  formatTanggalWaktu,
  labelJenisIzin,
  labelStatusIzin,
  toLocalDateTimeInput,
} from '../utils/format';

interface PerizinanSectionProps {
  user: AuthUser;
  izinList: PerizinanAsrama[];
  santriList: Santri[];
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onPrintIzin: (izin: PerizinanAsrama) => void;
}

const FILTER_OPTIONS: Array<{ id: 'all' | StatusIzin; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'menunggu', label: 'Menunggu' },
  { id: 'disetujui', label: 'Disetujui' },
  { id: 'terlambat', label: 'Terlambat' },
  { id: 'selesai', label: 'Selesai' },
  { id: 'ditolak', label: 'Ditolak' },
];

export function PerizinanSection({
  user,
  izinList,
  santriList,
  apiFetch,
  onRefresh,
  onToast,
  onPrintIzin,
}: PerizinanSectionProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | StatusIzin>('all');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    santri_id: santriList[0]?.id ? String(santriList[0].id) : '',
    jenis_izin: 'pulang_menginap' as JenisIzin,
    alasan: '',
    tanggal_keluar: toLocalDateTimeInput(1),
    batas_kembali: toLocalDateTimeInput(25),
    catatan: '',
  });

  const canProcess = user.role === 'admin' || user.role === 'musyrif';
  const canCreate = user.role === 'admin' || user.role === 'musyrif' || user.role === 'ortu';
  const isAdmin = user.role === 'admin';

  const filtered =
    filterStatus === 'all' ? izinList : izinList.filter((i) => i.status_izin === filterStatus);

  function openForm() {
    setFormState({
      santri_id: santriList[0]?.id ? String(santriList[0].id) : '',
      jenis_izin: user.role === 'ortu' ? 'pulang_menginap' : 'keluar_sebentar',
      alasan: '',
      tanggal_keluar: toLocalDateTimeInput(1),
      batas_kembali: toLocalDateTimeInput(user.role === 'ortu' ? 49 : 5),
      catatan: '',
    });
    setShowForm(true);
  }

  async function handleCreateIzin(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/izin', {
        method: 'POST',
        body: JSON.stringify({
          ...formState,
          santri_id: Number(formState.santri_id),
        }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal mengajukan perizinan.', 'error');
        return;
      }
      onToast(
        user.role === 'ortu'
          ? 'Permohonan izin berhasil dikirim ke antrean Musyrif.'
          : 'Data perizinan berhasil ditambahkan.'
      );
      setShowForm(false);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat mengajukan izin.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(item: PerizinanAsrama, statusBaru: StatusIzin) {
    try {
      const res = await apiFetch(`/api/izin/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status_izin: statusBaru }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal memperbarui status izin.', 'error');
        return;
      }
      const labels: Record<StatusIzin, string> = {
        menunggu: 'dikembalikan ke antrean',
        disetujui: 'disetujui & status santri diperbarui',
        selesai: 'ditandai sudah kembali ke asrama',
        terlambat: 'ditandai terlambat kembali',
        ditolak: 'ditolak',
      };
      onToast(`Izin ${item.nama_santri} ${labels[statusBaru]}.`);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat memperbarui izin.', 'error');
    }
  }

  async function handleDeleteIzin(item: PerizinanAsrama) {
    try {
      const res = await apiFetch(`/api/izin/${item.id}`, { method: 'DELETE' });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menghapus izin.', 'error');
        return;
      }
      onToast('Data perizinan dihapus.');
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menghapus izin.', 'error');
    }
  }

  function makeWaMessage(item: PerizinanAsrama): string {
    if (item.status_izin === 'selesai') {
      return `Assalamu'alaikum Bapak/Ibu ${item.nama_wali}. Alhamdulillah, ananda *${item.nama_santri}* (Kamar ${item.nomor_kamar ?? '-'}) telah *kembali ke Asrama Ulul Albab* pada ${formatTanggalWaktu(item.tanggal_kembali_aktual || new Date().toISOString())}. Terima kasih atas kerjasamanya.`;
    }
    if (item.status_izin === 'terlambat') {
      return `Assalamu'alaikum Bapak/Ibu ${item.nama_wali}. Menginformasikan bahwa izin *${labelJenisIzin(item.jenis_izin)}* ananda *${item.nama_santri}* telah melewati batas kembali (${formatTanggalWaktu(item.batas_kembali)}). Mohon konfirmasi kepulangan ananda ke asrama. Jazakumullahu khairan.`;
    }
    return `Assalamu'alaikum Bapak/Ibu ${item.nama_wali}. Menginformasikan bahwa izin *${labelJenisIzin(item.jenis_izin)}* ananda *${item.nama_santri}* (Kamar ${item.nomor_kamar ?? '-'}) dengan keperluan "${item.alasan}" telah *${labelStatusIzin(item.status_izin).text}*. Batas kembali: ${formatTanggalWaktu(item.batas_kembali)}. Wassalamu'alaikum.`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
            {user.role === 'ortu' ? 'Perizinan Putra/Putri Anda' : 'Antrean Perizinan & Gerbang'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            {user.role === 'ortu'
              ? 'Ajukan permohonan izin pulang atau jemput online dan pantau persetujuan Musyrif.'
              : 'Persetujuan izin otomatis menyinkronkan status keberadaan santri di asrama.'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openForm}
            disabled={santriList.length === 0}
            className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{user.role === 'ortu' ? 'Ajukan Izin Online' : 'Catat Izin Baru'}</span>
          </button>
        )}
      </div>

      {/* Status Filter Segmented Bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] overflow-x-auto no-scrollbar">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilterStatus(opt.id)}
            className={`min-h-[40px] sm:min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filterStatus === opt.id
                ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Permit Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-10 text-center space-y-3">
          <p className="text-sm text-[var(--text-muted)]">
            Tidak ada data perizinan dengan status ini.
          </p>
          {canCreate && santriList.length > 0 && (
            <button
              type="button"
              onClick={openForm}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-color)] text-sm font-semibold text-[#2F5D7C] dark:text-[#E89B5B]"
            >
              Buat Pengajuan Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const st = labelStatusIzin(item.status_izin);
            const waUrl = buildWaUrl(item.no_wa_wali, makeWaMessage(item));

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                      <span>{labelJenisIzin(item.jenis_izin)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.nama_gedung ? `${item.nama_gedung}, Kamar ${item.nomor_kamar}` : 'Belum ditempatkan'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">NIS {item.nis_santri}</span>
                    </div>
                    <h2 className="text-lg font-bold text-[var(--text-main)] mt-1">
                      {item.nama_santri}
                    </h2>
                  </div>

                  <p className={`text-sm font-bold shrink-0 ${st.colorClass}`}>{st.text}</p>
                </div>

                <p className="text-sm text-[var(--text-main)] leading-relaxed">{item.alasan}</p>

                <div className="grid sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[var(--border-color)]">
                  <div>
                    <span className="text-[var(--text-muted)] block">Waktu Keluar</span>
                    <span className="font-semibold text-[var(--text-main)] tabular-nums mt-0.5 block">
                      {formatTanggalWaktu(item.tanggal_keluar)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Batas Kembali</span>
                    <span
                      className={`font-semibold tabular-nums mt-0.5 block ${
                        item.status_izin === 'terlambat' ? 'text-[#DC2626]' : 'text-[var(--text-main)]'
                      }`}
                    >
                      {formatTanggalWaktu(item.batas_kembali)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Kembali Aktual</span>
                    <span className="font-semibold text-[var(--text-main)] tabular-nums mt-0.5 block">
                      {item.tanggal_kembali_aktual
                        ? formatTanggalWaktu(item.tanggal_kembali_aktual)
                        : '-'}
                    </span>
                  </div>
                </div>

                {item.catatan && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Catatan: {item.catatan}
                    {item.nama_penyetuju ? ` · Oleh ${item.nama_penyetuju}` : ''}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-color)]">
                  {canProcess && item.status_izin === 'menunggu' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item, 'disetujui')}
                        className="min-h-[40px] px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item, 'ditolak')}
                        className="min-h-[40px] px-4 rounded-xl border border-[#DC2626]/30 text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <X className="w-4 h-4" />
                        <span>Tolak</span>
                      </button>
                    </>
                  )}

                  {canProcess &&
                    (item.status_izin === 'disetujui' || item.status_izin === 'terlambat') && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item, 'selesai')}
                        className="min-h-[40px] px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Tandai Sudah Kembali</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => onPrintIzin(item)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-color)] text-[var(--text-main)] hover:bg-[var(--bg-subtle)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Surat Izin</span>
                  </button>

                  {canProcess && waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#16A34A]/40 text-[#16A34A] hover:bg-[#16A34A]/10 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Kabari Ortu (WhatsApp)</span>
                    </a>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteIzin(item)}
                      aria-label="Hapus data izin"
                      className="min-h-[40px] px-3 rounded-xl border border-[#DC2626]/30 text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-semibold flex items-center gap-1 ml-auto whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Ajukan Izin Baru (Bottom Sheet on HP) */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleCreateIzin}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">
                {user.role === 'ortu' ? 'Permohonan Izin Pulang / Jemput Online' : 'Catat Perizinan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Santri
                </label>
                <select
                  required
                  value={formState.santri_id}
                  onChange={(e) => setFormState((s) => ({ ...s, santri_id: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  {santriList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama_lengkap} {s.nomor_kamar ? `(${s.nomor_kamar})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Jenis Izin
                </label>
                <select
                  value={formState.jenis_izin}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, jenis_izin: e.target.value as JenisIzin }))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  <option value="keluar_sebentar">Keluar Sebentar</option>
                  <option value="pulang_menginap">Pulang Menginap</option>
                  <option value="berobat">Berobat</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Alasan / Keperluan
              </label>
              <textarea
                required
                rows={3}
                value={formState.alasan}
                onChange={(e) => setFormState((s) => ({ ...s, alasan: e.target.value }))}
                placeholder="Tuliskan keperluan keluar atau rencana penjemputan santri..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] p-3 text-sm text-[var(--text-main)]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Tanggal &amp; Jam Keluar
                </label>
                <input
                  type="datetime-local"
                  required
                  value={formState.tanggal_keluar}
                  onChange={(e) => setFormState((s) => ({ ...s, tanggal_keluar: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Batas Kembali
                </label>
                <input
                  type="datetime-local"
                  required
                  value={formState.batas_kembali}
                  onChange={(e) => setFormState((s) => ({ ...s, batas_kembali: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <input
                type="text"
                value={formState.catatan}
                onChange={(e) => setFormState((s) => ({ ...s, catatan: e.target.value }))}
                placeholder="Misal: dijemput oleh ayah kandung pukul 09.00"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-color)] text-sm font-semibold text-[var(--text-main)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
