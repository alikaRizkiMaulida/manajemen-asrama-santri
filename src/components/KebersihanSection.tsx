import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type {
  AuthUser,
  JenisLog,
  KamarAsrama,
  LogKebersihanDisiplin,
  Santri,
} from '../types';
import { readApiJson } from '../utils/api';
import { labelJenisLog } from '../utils/format';

interface KebersihanSectionProps {
  user: AuthUser;
  kamarList: KamarAsrama[];
  santriList: Santri[];
  logsList: LogKebersihanDisiplin[];
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function KebersihanSection({
  user,
  kamarList,
  santriList,
  logsList,
  apiFetch,
  onRefresh,
  onToast,
}: KebersihanSectionProps) {
  const [filterJenis, setFilterJenis] = useState<'all' | JenisLog>('all');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    kamar_id: kamarList[0]?.id ? String(kamarList[0].id) : '',
    santri_id: '',
    jenis: 'kebersihan' as JenisLog,
    skor_kebersihan: '90',
    poin: 10,
    deskripsi: '',
    tanggal: new Date().toISOString().slice(0, 10),
  });

  const canCreate = user.role === 'admin' || user.role === 'musyrif';
  const isAdmin = user.role === 'admin';

  const filtered =
    filterJenis === 'all' ? logsList : logsList.filter((l) => l.jenis === filterJenis);

  function openForm() {
    setFormState({
      kamar_id: kamarList[0]?.id ? String(kamarList[0].id) : '',
      santri_id: '',
      jenis: 'kebersihan',
      skor_kebersihan: kamarList[0] ? String(kamarList[0].skor_kebersihan_terakhir) : '85',
      poin: 10,
      deskripsi: '',
      tanggal: new Date().toISOString().slice(0, 10),
    });
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        kamar_id: Number(formState.kamar_id),
        santri_id: formState.santri_id ? Number(formState.santri_id) : null,
        jenis: formState.jenis,
        poin: Number(formState.poin),
        deskripsi: formState.deskripsi,
        tanggal: formState.tanggal,
        skor_kebersihan:
          formState.jenis === 'kebersihan' || formState.jenis === 'prestasi_kamar'
            ? Number(formState.skor_kebersihan)
            : undefined,
      };
      const res = await apiFetch('/api/kebersihan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menyimpan penilaian.', 'error');
        return;
      }
      onToast('Catatan kebersihan/disiplin berhasil disimpan.');
      setShowForm(false);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menyimpan catatan.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      const res = await apiFetch(`/api/kebersihan/${id}`, { method: 'DELETE' });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menghapus log.', 'error');
        return;
      }
      onToast('Log berhasil dihapus.');
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menghapus log.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Kebersihan &amp; Kedisiplinan
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            {user.role === 'ortu'
              ? 'Catatan kebersihan kamar dan kedisiplinan putra/putri Anda.'
              : 'Rekam skor sidak kamar (0–100), prestasi, dan catatan kedisiplinan santri.'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openForm}
            className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Input Penilaian / Log</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] overflow-x-auto no-scrollbar sm:w-fit max-w-full">
        {(
          [
            { id: 'all', label: 'Semua' },
            { id: 'kebersihan', label: 'Kebersihan' },
            { id: 'prestasi_kamar', label: 'Prestasi Kamar' },
            { id: 'pelanggaran', label: 'Pelanggaran' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilterJenis(opt.id)}
            className={`min-h-[40px] sm:min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filterJenis === opt.id
                ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Mobile Touch Cards (<md) */}
      <div className="md:hidden space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center text-sm text-[var(--text-muted)]">
            Belum ada catatan untuk filter ini.
          </div>
        ) : (
          filtered.map((log) => {
            const j = labelJenisLog(log.jenis);
            return (
              <div
                key={log.id}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {log.tanggal} · <span className={`font-semibold ${j.colorClass}`}>{j.text}</span>
                    </p>
                    <p className="text-sm font-bold text-[var(--text-main)] mt-0.5 truncate">
                      Kamar {log.nomor_kamar} · {log.nama_santri ?? log.nama_gedung}
                    </p>
                  </div>
                  <span
                    className={`text-base font-bold tabular-nums shrink-0 ${
                      log.poin >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {log.poin >= 0 ? `+${log.poin}` : log.poin}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-main)] leading-relaxed">{log.deskripsi}</p>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] truncate">
                    Dicatat oleh {log.nama_pencatat}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(log.id)}
                      aria-label="Hapus log"
                      className="min-h-[40px] px-3 rounded-xl border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/10 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Tablet & Desktop Table (md+) */}
      <div className="hidden md:block rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">
            Belum ada catatan untuk filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-left text-xs font-semibold text-[var(--text-muted)]">
                  <th className="px-5 py-3.5 whitespace-nowrap">Tanggal</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Kamar</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Jenis</th>
                  <th className="px-5 py-3.5">Keterangan</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">Poin</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((log) => {
                  const j = labelJenisLog(log.jenis);
                  return (
                    <tr key={log.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                      <td className="px-5 py-3.5 text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {log.tanggal}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="text-xs font-semibold text-[var(--text-main)]">
                          Kamar {log.nomor_kamar}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {log.nama_santri ?? log.nama_gedung}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${j.colorClass}`}>{j.text}</span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[var(--text-main)] min-w-[220px]">
                        <p>{log.deskripsi}</p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          Dicatat oleh {log.nama_pencatat}
                        </p>
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right text-sm font-bold tabular-nums whitespace-nowrap ${
                          log.poin >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {log.poin >= 0 ? `+${log.poin}` : log.poin}
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(log.id)}
                            aria-label="Hapus log"
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Input Penilaian (Bottom Sheet on HP) */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">
                Input Kebersihan / Log Kedisiplinan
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
                  Jenis Catatan
                </label>
                <select
                  value={formState.jenis}
                  onChange={(e) => {
                    const nextJenis = e.target.value as JenisLog;
                    setFormState((s) => ({
                      ...s,
                      jenis: nextJenis,
                      poin: nextJenis === 'pelanggaran' ? -5 : 10,
                    }));
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  <option value="kebersihan">Penilaian Kebersihan</option>
                  <option value="prestasi_kamar">Prestasi Kamar</option>
                  <option value="pelanggaran">Pelanggaran Disiplin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Tanggal
                </label>
                <input
                  type="date"
                  required
                  value={formState.tanggal}
                  onChange={(e) => setFormState((s) => ({ ...s, tanggal: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)] tabular-nums"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Kamar
                </label>
                <select
                  required
                  value={formState.kamar_id}
                  onChange={(e) => setFormState((s) => ({ ...s, kamar_id: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  {kamarList.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kamar {k.nomor_kamar} · {k.nama_gedung}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Santri (Opsional)
                </label>
                <select
                  value={formState.santri_id}
                  onChange={(e) => setFormState((s) => ({ ...s, santri_id: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  <option value="">Penilaian satu kamar</option>
                  {santriList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama_lengkap}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {(formState.jenis === 'kebersihan' || formState.jenis === 'prestasi_kamar') && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Skor Kebersihan Kamar (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={formState.skor_kebersihan}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, skor_kebersihan: e.target.value }))
                    }
                    className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] tabular-nums"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Poin ({formState.jenis === 'pelanggaran' ? 'otomatis negatif' : 'positif'})
                </label>
                <input
                  type="number"
                  required
                  value={Math.abs(formState.poin)}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      poin: Number(e.target.value),
                    }))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Deskripsi / Catatan Sidak
              </label>
              <textarea
                required
                rows={3}
                value={formState.deskripsi}
                onChange={(e) => setFormState((s) => ({ ...s, deskripsi: e.target.value }))}
                placeholder="Tuliskan hasil sidak kebersihan atau keterangan kedisiplinan..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] p-3 text-sm text-[var(--text-main)]"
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
                {submitting ? 'Menyimpan...' : 'Simpan Catatan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
