import React, { useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  JadwalPiketItem,
  KamarAsrama,
  KategoriKamar,
  Santri,
  StatusKamar,
} from '../types';
import { readApiJson } from '../utils/api';
import { getKapasitasStatus, getSkorColor, labelKeberadaan } from '../utils/format';

interface KamarSectionProps {
  user: AuthUser;
  kamarList: KamarAsrama[];
  santriList: Santri[];
  usersList: AuthUser[];
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function KamarSection({
  user,
  kamarList,
  santriList,
  usersList,
  apiFetch,
  onRefresh,
  onToast,
}: KamarSectionProps) {
  const [filterKategori, setFilterKategori] = useState<'all' | KategoriKamar>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingKamar, setEditingKamar] = useState<KamarAsrama | null>(null);
  const [piketModalKamar, setPiketModalKamar] = useState<KamarAsrama | null>(null);
  const [piketDraft, setPiketDraft] = useState<JadwalPiketItem[]>([]);
  const [mutasiSantri, setMutasiSantri] = useState<Santri | null>(null);
  const [mutasiKamarId, setMutasiKamarId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const [formState, setFormState] = useState({
    nama_gedung: 'Gedung Al-Farabi',
    nomor_kamar: '',
    kategori: 'putra' as KategoriKamar,
    kapasitas: 4,
    musyrif_id: '',
    status_kamar: 'aktif' as StatusKamar,
  });

  const isAdmin = user.role === 'admin';
  const canEditPiket = user.role === 'admin' || user.role === 'musyrif';
  const musyrifOptions = usersList.filter((u) => u.role === 'musyrif' || u.role === 'admin');

  const filtered =
    filterKategori === 'all' ? kamarList : kamarList.filter((k) => k.kategori === filterKategori);

  function openAddKamar() {
    setEditingKamar(null);
    setFormState({
      nama_gedung: 'Gedung Al-Farabi',
      nomor_kamar: '',
      kategori: 'putra',
      kapasitas: 4,
      musyrif_id: musyrifOptions[0]?.id ? String(musyrifOptions[0].id) : '',
      status_kamar: 'aktif',
    });
    setShowForm(true);
  }

  function openEditKamar(k: KamarAsrama) {
    setEditingKamar(k);
    setFormState({
      nama_gedung: k.nama_gedung,
      nomor_kamar: k.nomor_kamar,
      kategori: k.kategori,
      kapasitas: k.kapasitas,
      musyrif_id: k.musyrif_id ? String(k.musyrif_id) : '',
      status_kamar: k.status_kamar,
    });
    setShowForm(true);
  }

  async function handleSaveKamar(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...formState,
        kapasitas: Number(formState.kapasitas),
        musyrif_id: formState.musyrif_id ? Number(formState.musyrif_id) : null,
      };
      const res = await apiFetch(editingKamar ? `/api/kamar/${editingKamar.id}` : '/api/kamar', {
        method: editingKamar ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menyimpan kamar.', 'error');
        return;
      }
      onToast(editingKamar ? 'Data kamar diperbarui.' : 'Kamar baru berhasil ditambahkan.');
      setShowForm(false);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menyimpan kamar.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteKamar(k: KamarAsrama) {
    try {
      const res = await apiFetch(`/api/kamar/${k.id}`, { method: 'DELETE' });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menghapus kamar.', 'error');
        return;
      }
      onToast(`Kamar ${k.nomor_kamar} dihapus.`);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menghapus kamar.', 'error');
    }
  }

  function openPiket(k: KamarAsrama) {
    setPiketModalKamar(k);
    const defaultPiket: JadwalPiketItem[] = [
      { hari: 'Senin', tugas: 'Sapu & pel lantai kamar', petugas: '-' },
      { hari: 'Selasa', tugas: 'Rapikan lemari & kaca jendela', petugas: '-' },
      { hari: 'Rabu', tugas: 'Bersihkan area wudhu & teras', petugas: '-' },
      { hari: 'Kamis', tugas: 'Jemur bantal & rapikan rak mushaf', petugas: '-' },
      { hari: 'Jumat', tugas: 'Kerja bakti Jumat bersih', petugas: 'Seluruh Penghuni' },
      { hari: 'Sabtu', tugas: 'Rapikan rak sandal & jemuran', petugas: '-' },
      { hari: 'Ahad', tugas: 'Pembersihan sudut plafon & kipas', petugas: '-' },
    ];
    setPiketDraft(
      (k.jadwal_piket && k.jadwal_piket.length > 0 ? k.jadwal_piket : defaultPiket).map((item) => ({
        ...item,
      }))
    );
  }

  async function handleSavePiket(e: React.FormEvent) {
    e.preventDefault();
    if (!piketModalKamar) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/kamar/${piketModalKamar.id}/piket`, {
        method: 'PATCH',
        body: JSON.stringify({ jadwal_piket: piketDraft }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menyimpan jadwal piket.', 'error');
        return;
      }
      onToast(`Jadwal piket Kamar ${piketModalKamar.nomor_kamar} tersimpan.`);
      setPiketModalKamar(null);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menyimpan piket.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMutasiSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mutasiSantri) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/santri/${mutasiSantri.id}/pindah-kamar`, {
        method: 'PATCH',
        body: JSON.stringify({
          kamar_id: mutasiKamarId === '' ? null : Number(mutasiKamarId),
        }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Mutasi kamar gagal.', 'error');
        return;
      }
      onToast(`Penempatan kamar ${mutasiSantri.nama_lengkap} berhasil diperbarui.`);
      setMutasiSantri(null);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat memindahkan kamar.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
            Gedung, Kamar &amp; Jadwal Piket
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Pantau kapasitas tempat tidur, skor kebersihan terakhir, dan rotasi piket harian.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user.role !== 'ortu' && (
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-subtle)]">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'putra', label: 'Putra' },
                  { id: 'putri', label: 'Putri' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterKategori(opt.id)}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    filterKategori === opt.id
                      ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={openAddKamar}
              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kamar</span>
            </button>
          )}
        </div>
      </div>

      {/* Room Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-10 text-center">
          <p className="text-sm text-[var(--text-muted)]">Belum ada data kamar untuk filter ini.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((k) => {
            const capStatus = getKapasitasStatus(k.jumlah_penghuni, k.kapasitas, k.status_kamar);
            const skorInfo = getSkorColor(k.skor_kebersihan_terakhir);
            const penghuni = santriList.filter((s) => s.kamar_id === k.id);

            return (
              <div
                key={k.id}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 flex flex-col gap-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--text-muted)] capitalize">
                      {k.nama_gedung} · {k.kategori}
                    </p>
                    <h2 className="text-xl font-bold text-[var(--text-main)] mt-0.5">
                      Kamar {k.nomor_kamar}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Musyrif: {k.nama_musyrif}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className={`text-xs font-bold ${capStatus.textClass}`}>{capStatus.label}</p>
                    <p className={`text-sm font-bold tabular-nums mt-1 ${skorInfo.colorClass}`}>
                      Skor {k.skor_kebersihan_terakhir}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{skorInfo.label}</p>
                  </div>
                </div>

                {/* Capacity Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">Kapasitas Terisi</span>
                    <span className="font-bold text-[var(--text-main)] tabular-nums">
                      {k.jumlah_penghuni} / {k.kapasitas} santri ({k.persen_hunian}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, k.persen_hunian)}%`,
                        backgroundColor: capStatus.barColor,
                      }}
                    />
                  </div>
                </div>

                {/* Occupants List */}
                <div className="border-t border-[var(--border-color)] pt-4 space-y-2 flex-1">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Daftar Penghuni ({penghuni.length})
                  </p>
                  {penghuni.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] italic">Kamar belum berpenghuni.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border-color)]">
                      {penghuni.map((s) => {
                        const kb = labelKeberadaan(s.status_keberadaan);
                        return (
                          <div
                            key={s.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[var(--text-main)] truncate block">
                                {s.nama_lengkap}
                              </span>
                              <span className={`font-medium ${kb.colorClass}`}>{kb.text}</span>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMutasiSantri(s);
                                  setMutasiKamarId(s.kamar_id ? String(s.kamar_id) : '');
                                }}
                                className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-color)] text-[var(--text-muted)] hover:text-[#2F5D7C] dark:hover:text-[#E89B5B] hover:bg-[var(--bg-subtle)] flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                <span>Mutasi</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Room Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-color)]">
                  <button
                    type="button"
                    onClick={() => openPiket(k)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CalendarDays className="w-4 h-4 text-[#2F5D7C] dark:text-[#E89B5B]" />
                    <span>Jadwal Piket</span>
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditKamar(k)}
                        className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Ubah</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteKamar(k)}
                        className="min-h-[40px] px-3 rounded-xl border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/10 flex items-center gap-1.5 ml-auto whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Kamar (Bottom Sheet on HP) */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleSaveKamar}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">
                {editingKamar ? `Ubah Kamar ${editingKamar.nomor_kamar}` : 'Tambah Kamar Baru'}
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

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Nama Gedung
              </label>
              <input
                type="text"
                required
                value={formState.nama_gedung}
                onChange={(e) => setFormState((s) => ({ ...s, nama_gedung: e.target.value }))}
                placeholder="Contoh: Gedung Al-Farabi"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Nomor Kamar
                </label>
                <input
                  type="text"
                  required
                  value={formState.nomor_kamar}
                  onChange={(e) => setFormState((s) => ({ ...s, nomor_kamar: e.target.value }))}
                  placeholder="A-03"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Kapasitas
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={formState.kapasitas}
                  onChange={(e) => setFormState((s) => ({ ...s, kapasitas: Number(e.target.value) }))}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Kategori
                </label>
                <select
                  value={formState.kategori}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, kategori: e.target.value as KategoriKamar }))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  <option value="putra">Putra</option>
                  <option value="putri">Putri</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                  Status Kamar
                </label>
                <select
                  value={formState.status_kamar}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, status_kamar: e.target.value as StatusKamar }))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
                >
                  <option value="aktif">Aktif</option>
                  <option value="perbaikan">Perbaikan</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Musyrif Pembina
              </label>
              <select
                value={formState.musyrif_id}
                onChange={(e) => setFormState((s) => ({ ...s, musyrif_id: e.target.value }))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
              >
                <option value="">Belum ditugaskan</option>
                {musyrifOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama_lengkap}
                  </option>
                ))}
              </select>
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
                {submitting ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Mutasi Kamar Santri (Bottom Sheet on HP) */}
      {mutasiSantri && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleMutasiSubmit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">Mutasi Kamar Santri</h3>
              <button
                type="button"
                onClick={() => setMutasiSantri(null)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Pindahkan <span className="font-semibold text-[var(--text-main)]">{mutasiSantri.nama_lengkap}</span>{' '}
              (saat ini di Kamar {mutasiSantri.nomor_kamar ?? 'Belum ditempatkan'}) ke kamar baru.
              Sistem memvalidasi sisa kapasitas secara otomatis.
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Pilih Kamar Tujuan
              </label>
              <select
                value={mutasiKamarId}
                onChange={(e) => setMutasiKamarId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
              >
                <option value="">Lepas penempatan kamar</option>
                {kamarList.map((k) => {
                  const full = k.jumlah_penghuni >= k.kapasitas && k.id !== mutasiSantri.kamar_id;
                  return (
                    <option key={k.id} value={k.id} disabled={full || k.status_kamar !== 'aktif'}>
                      {k.nama_gedung} · Kamar {k.nomor_kamar} ({k.jumlah_penghuni}/{k.kapasitas})
                      {full ? ' — PENUH' : k.status_kamar !== 'aktif' ? ' — PERBAIKAN' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMutasiSantri(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-color)] text-sm font-semibold text-[var(--text-main)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold disabled:opacity-60"
              >
                {submitting ? 'Memproses...' : 'Simpan Mutasi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Jadwal Piket Kebersihan Kamar (Bottom Sheet on HP) */}
      {piketModalKamar && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleSavePiket}
            className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[90dvh] flex flex-col"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden shrink-0" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--text-main)]">
                  Jadwal Piket Kebersihan — Kamar {piketModalKamar.nomor_kamar}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">{piketModalKamar.nama_gedung}</p>
              </div>
              <button
                type="button"
                onClick={() => setPiketModalKamar(null)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-[var(--border-color)] max-h-[60vh] overflow-y-auto pr-1">
              {piketDraft.map((item, idx) => (
                <div key={item.hari} className="py-3 grid sm:grid-cols-12 gap-2 items-center">
                  <span className="sm:col-span-2 text-xs font-bold text-[var(--text-main)]">
                    {item.hari}
                  </span>
                  {canEditPiket ? (
                    <>
                      <input
                        type="text"
                        value={item.tugas}
                        onChange={(e) => {
                          const next = [...piketDraft];
                          next[idx] = { ...next[idx], tugas: e.target.value };
                          setPiketDraft(next);
                        }}
                        className="sm:col-span-6 min-h-[40px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-xs text-[var(--text-main)]"
                        placeholder="Tugas kebersihan"
                      />
                      <input
                        type="text"
                        value={item.petugas}
                        onChange={(e) => {
                          const next = [...piketDraft];
                          next[idx] = { ...next[idx], petugas: e.target.value };
                          setPiketDraft(next);
                        }}
                        className="sm:col-span-4 min-h-[40px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-xs text-[var(--text-main)]"
                        placeholder="Nama santri petugas"
                      />
                    </>
                  ) : (
                    <>
                      <span className="sm:col-span-6 text-xs text-[var(--text-muted)]">
                        {item.tugas}
                      </span>
                      <span className="sm:col-span-4 text-xs font-medium text-[var(--text-main)] sm:text-right">
                        {item.petugas}
                      </span>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPiketModalKamar(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-color)] text-sm font-semibold text-[var(--text-main)]"
              >
                Tutup
              </button>
              {canEditPiket && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Jadwal Piket'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
