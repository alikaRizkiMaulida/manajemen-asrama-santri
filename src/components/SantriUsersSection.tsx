import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  KamarAsrama,
  Santri,
  StatusKeberadaan,
  UserRole,
} from '../types';
import { readApiJson } from '../utils/api';
import { buildWaUrl, labelKeberadaan, labelRole } from '../utils/format';

interface SantriUsersSectionProps {
  user: AuthUser;
  santriList: Santri[];
  kamarList: KamarAsrama[];
  usersList: AuthUser[];
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function SantriUsersSection({
  user,
  santriList,
  kamarList,
  usersList,
  apiFetch,
  onRefresh,
  onToast,
}: SantriUsersSectionProps) {
  const [subTab, setSubTab] = useState<'santri' | 'users'>('santri');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StatusKeberadaan>('all');
  const [showAddSantri, setShowAddSantri] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [mutasiTarget, setMutasiTarget] = useState<Santri | null>(null);
  const [mutasiKamarId, setMutasiKamarId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [santriForm, setSantriForm] = useState({
    nis: '',
    nama_lengkap: '',
    kamar_id: kamarList[0]?.id ? String(kamarList[0].id) : '',
    nama_wali: '',
    no_wa_wali: '628',
  });

  const [userForm, setUserForm] = useState({
    username: '',
    nama_lengkap: '',
    role: 'musyrif' as UserRole,
    password: '',
  });

  const isAdmin = user.role === 'admin';

  const filteredSantri = santriList.filter((s) => {
    const matchStatus = statusFilter === 'all' || s.status_keberadaan === statusFilter;
    const q = query.trim().toLowerCase();
    const matchQ =
      !q ||
      s.nama_lengkap.toLowerCase().includes(q) ||
      s.nis.toLowerCase().includes(q) ||
      s.nama_wali.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  async function handleExportCsv(type: 'santri' | 'izin' | 'kebersihan') {
    try {
      const res = await apiFetch(`/api/export/csv?type=${type}`);
      if (!res.ok) {
        const { data } = await readApiJson(res);
        onToast(data.error || 'Gagal mengekspor data CSV.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `asrama-ulul-albab-${type}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Berkas CSV (${type}) berhasil diunduh.`);
    } catch {
      onToast('Gagal terhubung ke server saat mengekspor CSV.', 'error');
    }
  }

  async function handleCreateSantri(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/santri', {
        method: 'POST',
        body: JSON.stringify({
          ...santriForm,
          kamar_id: santriForm.kamar_id ? Number(santriForm.kamar_id) : null,
        }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menambah santri.', 'error');
        return;
      }
      onToast(`Santri ${santriForm.nama_lengkap} berhasil ditambahkan.`);
      setShowAddSantri(false);
      setSantriForm({ nis: '', nama_lengkap: '', kamar_id: '', nama_wali: '', no_wa_wali: '628' });
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menambah santri.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMutasi(e: React.FormEvent) {
    e.preventDefault();
    if (!mutasiTarget) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/santri/${mutasiTarget.id}/pindah-kamar`, {
        method: 'PATCH',
        body: JSON.stringify({
          kamar_id: mutasiKamarId === '' ? null : Number(mutasiKamarId),
        }),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal memindahkan kamar.', 'error');
        return;
      }
      onToast(`Kamar ${mutasiTarget.nama_lengkap} diperbarui.`);
      setMutasiTarget(null);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat memindahkan kamar.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSantri(s: Santri) {
    try {
      const res = await apiFetch(`/api/santri/${s.id}`, { method: 'DELETE' });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menghapus data santri.', 'error');
        return;
      }
      onToast(`Data ${s.nama_lengkap} dihapus.`);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menghapus santri.', 'error');
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(userForm),
      });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menambahkan akun.', 'error');
        return;
      }
      onToast(`Akun ${userForm.username} berhasil dibuat.`);
      setShowAddUser(false);
      setUserForm({ username: '', nama_lengkap: '', role: 'musyrif', password: '' });
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menambah akun.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteUser(u: AuthUser) {
    try {
      const res = await apiFetch(`/api/users/${u.id}`, { method: 'DELETE' });
      const { ok, data } = await readApiJson(res);
      if (!ok) {
        onToast(data.error || 'Gagal menghapus akun.', 'error');
        return;
      }
      onToast(`Akun ${u.username} dihapus.`);
      await onRefresh();
    } catch {
      onToast('Gagal terhubung ke server saat menghapus akun.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
            {isAdmin ? 'Data Santri, Akun & Export CSV' : 'Direktori Santri'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Kelola penempatan kamar, kontak WhatsApp wali santri, dan rekap data asrama.
          </p>
        </div>

        {isAdmin && (
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-subtle)] w-fit">
            <button
              type="button"
              onClick={() => setSubTab('santri')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'santri'
                  ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Data Santri ({santriList.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('users')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'users'
                  ? 'bg-[var(--bg-card)] text-[var(--text-main)] shadow-xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Kelola Akun ({usersList.length})
            </button>
          </div>
        )}
      </div>

      {subTab === 'santri' ? (
        <>
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama santri, NIS, atau wali..."
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] pl-10 pr-3.5 text-sm text-[var(--text-main)]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | StatusKeberadaan)}
                aria-label="Filter status keberadaan"
                className="min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-main)]"
              >
                <option value="all">Semua Status</option>
                <option value="di_asrama">Di Asrama</option>
                <option value="izin_keluar">Izin Keluar</option>
                <option value="pulang">Pulang</option>
              </select>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => handleExportCsv('santri')}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>CSV Santri</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCsv('izin')}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>CSV Izin</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportCsv('kebersihan')}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>CSV Log</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddSantri(true)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Santri</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Santri Cards (<md) */}
          <div className="md:hidden space-y-3">
            {filteredSantri.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center text-sm text-[var(--text-muted)]">
                Tidak ada santri yang sesuai dengan pencarian.
              </div>
            ) : (
              filteredSantri.map((s) => {
                const kb = labelKeberadaan(s.status_keberadaan);
                const waUrl = buildWaUrl(
                  s.no_wa_wali,
                  `Assalamu'alaikum Bapak/Ibu ${s.nama_wali}, wali dari santri *${s.nama_lengkap}* (Asrama Ulul Albab). `
                );
                return (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-[var(--text-main)] truncate">
                          {s.nama_lengkap}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] tabular-nums">
                          {s.nis} · {s.nomor_kamar ? `Kamar ${s.nomor_kamar}` : 'Belum ditempatkan'}
                        </p>
                      </div>
                      <span className={`text-xs font-bold shrink-0 ${kb.colorClass}`}>
                        {kb.text}
                      </span>
                    </div>

                    <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>{s.nama_gedung ?? 'Gedung belum diatur'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Wali: {s.nama_wali}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--border-color)]">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[42px] px-3.5 rounded-xl border border-[#16A34A]/40 text-[#16A34A] hover:bg-[#16A34A]/10 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>WhatsApp Wali</span>
                        </a>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setMutasiTarget(s);
                              setMutasiKamarId(s.kamar_id ? String(s.kamar_id) : '');
                            }}
                            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] inline-flex items-center gap-1.5"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>Mutasi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSantri(s)}
                            aria-label={`Hapus ${s.nama_lengkap}`}
                            className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-[#DC2626]/30 text-[#DC2626] ml-auto"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Tablet & Desktop Table (md+) */}
          <div className="hidden md:block rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden">
            {filteredSantri.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--text-muted)]">
                Tidak ada santri yang sesuai dengan pencarian.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-left text-xs font-semibold text-[var(--text-muted)]">
                      <th className="px-5 py-3.5 whitespace-nowrap">Santri</th>
                      <th className="px-5 py-3.5 whitespace-nowrap">Kamar</th>
                      <th className="px-5 py-3.5 whitespace-nowrap">Wali Santri</th>
                      <th className="px-5 py-3.5 whitespace-nowrap">Status</th>
                      <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {filteredSantri.map((s) => {
                      const kb = labelKeberadaan(s.status_keberadaan);
                      const waUrl = buildWaUrl(
                        s.no_wa_wali,
                        `Assalamu'alaikum Bapak/Ibu ${s.nama_wali}, wali dari santri *${s.nama_lengkap}* (Asrama Ulul Albab). `
                      );
                      return (
                        <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <p className="font-semibold text-[var(--text-main)]">{s.nama_lengkap}</p>
                            <p className="text-xs text-[var(--text-muted)] tabular-nums">{s.nis}</p>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                            <p className="font-semibold text-[var(--text-main)]">
                              {s.nomor_kamar ? `Kamar ${s.nomor_kamar}` : 'Belum ditempatkan'}
                            </p>
                            <p className="text-[var(--text-muted)]">{s.nama_gedung ?? '-'}</p>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                            <p className="font-medium text-[var(--text-main)]">{s.nama_wali}</p>
                            <p className="text-[var(--text-muted)] tabular-nums">{s.no_wa_wali}</p>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span className={`text-xs font-bold ${kb.colorClass}`}>{kb.text}</span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Hubungi wali ${s.nama_lengkap}`}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#16A34A]/40 text-[#16A34A] hover:bg-[#16A34A]/10"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </a>
                              )}
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMutasiTarget(s);
                                      setMutasiKamarId(s.kamar_id ? String(s.kamar_id) : '');
                                    }}
                                    className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1"
                                  >
                                    <ArrowLeftRight className="w-3.5 h-3.5" />
                                    <span>Mutasi</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSantri(s)}
                                    aria-label={`Hapus ${s.nama_lengkap}`}
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddUser(true)}
              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Akun</span>
            </button>
          </div>

          {/* Mobile User Cards (<md) */}
          <div className="md:hidden space-y-3">
            {usersList.map((u) => (
              <div
                key={u.id}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-[var(--text-main)] truncate">
                    {u.nama_lengkap}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    @{u.username} ·{' '}
                    <span className="font-semibold text-[#2F5D7C] dark:text-[#E89B5B]">
                      {labelRole(u.role)}
                    </span>
                  </p>
                </div>
                {u.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => handleDeleteUser(u)}
                    aria-label={`Hapus akun ${u.username}`}
                    className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-[#DC2626]/30 text-[#DC2626] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="hidden md:block rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)]/60 text-left text-xs font-semibold text-[var(--text-muted)]">
                  <th className="px-5 py-3.5">Nama Lengkap</th>
                  <th className="px-5 py-3.5">Username</th>
                  <th className="px-5 py-3.5">Peran</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3.5 font-semibold text-[var(--text-main)]">{u.nama_lengkap}</td>
                    <td className="px-5 py-3.5 text-xs text-[var(--text-muted)]">{u.username}</td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[#2F5D7C] dark:text-[#E89B5B]">
                      {labelRole(u.role)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {u.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          aria-label={`Hapus akun ${u.username}`}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah Santri (Bottom Sheet on HP) */}
      {showAddSantri && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleCreateSantri}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">Tambah Santri Baru</h3>
              <button
                type="button"
                onClick={() => setShowAddSantri(false)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">NIS</label>
              <input
                type="text"
                required
                value={santriForm.nis}
                onChange={(e) => setSantriForm((s) => ({ ...s, nis: e.target.value }))}
                placeholder="UA-2026-009"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Nama Lengkap Santri
              </label>
              <input
                type="text"
                required
                value={santriForm.nama_lengkap}
                onChange={(e) => setSantriForm((s) => ({ ...s, nama_lengkap: e.target.value }))}
                placeholder="Nama lengkap"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Penempatan Kamar
              </label>
              <select
                value={santriForm.kamar_id}
                onChange={(e) => setSantriForm((s) => ({ ...s, kamar_id: e.target.value }))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
              >
                <option value="">Belum ditempatkan</option>
                {kamarList.map((k) => {
                  const full = k.jumlah_penghuni >= k.kapasitas;
                  return (
                    <option key={k.id} value={k.id} disabled={full || k.status_kamar !== 'aktif'}>
                      {k.nama_gedung} · Kamar {k.nomor_kamar} ({k.jumlah_penghuni}/{k.kapasitas})
                      {full ? ' — PENUH' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Nama Wali Santri
              </label>
              <input
                type="text"
                required
                value={santriForm.nama_wali}
                onChange={(e) => setSantriForm((s) => ({ ...s, nama_wali: e.target.value }))}
                placeholder="Nama orang tua / wali"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                No. WhatsApp Wali
              </label>
              <input
                type="tel"
                required
                value={santriForm.no_wa_wali}
                onChange={(e) => setSantriForm((s) => ({ ...s, no_wa_wali: e.target.value }))}
                placeholder="6281234567890"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddSantri(false)}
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

      {/* Modal Mutasi (Bottom Sheet on HP) */}
      {mutasiTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleMutasi}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">Mutasi Kamar Santri</h3>
              <button
                type="button"
                onClick={() => setMutasiTarget(null)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Pindahkan <span className="font-semibold text-[var(--text-main)]">{mutasiTarget.nama_lengkap}</span>{' '}
              ke kamar tujuan:
            </p>
            <select
              value={mutasiKamarId}
              onChange={(e) => setMutasiKamarId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
            >
              <option value="">Lepas penempatan kamar</option>
              {kamarList.map((k) => {
                const full = k.jumlah_penghuni >= k.kapasitas && k.id !== mutasiTarget.kamar_id;
                return (
                  <option key={k.id} value={k.id} disabled={full || k.status_kamar !== 'aktif'}>
                    {k.nama_gedung} · Kamar {k.nomor_kamar} ({k.jumlah_penghuni}/{k.kapasitas})
                    {full ? ' — PENUH' : ''}
                  </option>
                );
              })}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMutasiTarget(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-color)] text-sm font-semibold text-[var(--text-main)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold disabled:opacity-60"
              >
                Simpan Mutasi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tambah Akun (Bottom Sheet on HP) */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
          <form
            onSubmit={handleCreateUser}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)]">Tambah Akun Pengguna</h3>
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                aria-label="Tutup"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={userForm.nama_lengkap}
                onChange={(e) => setUserForm((u) => ({ ...u, nama_lengkap: e.target.value }))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Username
              </label>
              <input
                type="text"
                required
                value={userForm.username}
                onChange={(e) => setUserForm((u) => ({ ...u, username: e.target.value }))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Peran
              </label>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm((u) => ({ ...u, role: e.target.value as UserRole }))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3 text-sm text-[var(--text-main)]"
              >
                <option value="admin">Admin Asrama</option>
                <option value="musyrif">Musyrif / Pembina</option>
                <option value="kepsek">Kepala Sekolah / Pengasuh</option>
                <option value="ortu">Orang Tua / Wali</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Kata Sandi (min. 6 karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={userForm.password}
                onChange={(e) => setUserForm((u) => ({ ...u, password: e.target.value }))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-color)] text-sm font-semibold text-[var(--text-main)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold disabled:opacity-60"
              >
                Simpan Akun
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
