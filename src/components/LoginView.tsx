import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Moon, RefreshCw, ShieldCheck, Sun, UserCheck } from 'lucide-react';
import type { AuthUser, UserRole } from '../types';
import { readApiJson } from '../utils/api';
import { HERO_BANNER_PATH, labelRole } from '../utils/format';

interface LoginViewProps {
  darkMode: boolean;
  onToggleDark: () => void;
  adminPasswordClaimed: boolean;
  demoSwitchEnabled: boolean;
  serverError: string;
  checkingServer: boolean;
  onRetryConnection: () => void;
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

const ROLE_CARDS: Array<{ role: UserRole; desc: string; account: string }> = [
  { role: 'admin', desc: 'CRUD kamar, mutasi santri, akun & export CSV', account: 'Ust. Ahmad Fauzi' },
  { role: 'musyrif', desc: 'Sidak kebersihan, log disiplin, ACC izin & WA wali', account: 'Ust. Muhammad Rizky' },
  { role: 'kepsek', desc: 'Ringkasan eksekutif, grafik hunian & cetak laporan', account: 'KH. Abdul Malik' },
  { role: 'ortu', desc: 'Pantau keberadaan anak & ajukan izin pulang online', account: 'Bpk. Hendra Gunawan' },
];

export function LoginView({
  darkMode,
  onToggleDark,
  adminPasswordClaimed,
  demoSwitchEnabled,
  serverError,
  checkingServer,
  onRetryConnection,
  onAuthSuccess,
}: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const { ok, data } = await readApiJson<{ token: string; user: AuthUser }>(res);
      if (!ok) {
        setError(data.error || 'Gagal masuk. Periksa username dan kata sandi.');
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Gagal menghubungi endpoint /api/auth/login. Periksa koneksi jaringan atau status deploy Vercel.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSetupAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: setupPassword }),
      });
      const { ok, data } = await readApiJson<{ token: string; user: AuthUser }>(res);
      if (!ok) {
        setError(data.error || 'Gagal menyimpan kata sandi admin.');
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Gagal menghubungi endpoint /api/auth/setup-admin.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoRole(role: UserRole) {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const { ok, data } = await readApiJson<{ token: string; user: AuthUser }>(res);
      if (!ok) {
        setError(data.error || 'Gagal membuka sesi peran.');
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Gagal menghubungi endpoint /api/auth/demo-session. Pastikan deploy Vercel sudah diperbarui.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-body)] text-[var(--text-main)] flex flex-col">
      <div className="flex-1 grid lg:grid-cols-12 items-stretch">
        {/* Left Architectural Visual Panel */}
        <div className="relative lg:col-span-6 min-h-[210px] sm:min-h-[260px] lg:min-h-dvh overflow-hidden bg-[#1E3A52]">
          {!imgFailed && (
            <img
              src={HERO_BANNER_PATH}
              alt="Halaman asrama Pesantren Ulul Albab"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-islamic-pattern opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E3A52]/95 via-[#1E3A52]/65 to-[#2F5D7C]/45" />

          <div className="relative z-10 h-full flex flex-col justify-between p-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:p-8 lg:p-14 text-white">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#E89B5B]">
                  Yayasan Adrikma Ulul Albab
                </p>
                <p className="text-[11px] sm:text-xs text-slate-200/90">Cileungsi, Bogor</p>
              </div>
              <button
                type="button"
                onClick={onToggleDark}
                aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
            </div>

            <div className="max-w-lg py-4 sm:py-6 lg:py-8">
              <p className="font-arabic text-2xl sm:text-3xl lg:text-4xl text-[#C9A24B] mb-1 leading-relaxed" dir="rtl">
                بَيْتِيْ جَنَّتِيْ
              </p>
              <p className="text-xs text-amber-100/90 mb-3 sm:mb-5">
                Rumahku adalah Surgaku — Hunian Santri yang Bersih, Tertib &amp; Penuh Berkah
              </p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-balance">
                Sistem Manajemen Asrama Santri Ulul Albab
              </h1>
              <p className="mt-2 sm:mt-4 text-xs sm:text-sm lg:text-base text-slate-100/90 leading-relaxed hidden sm:block">
                Kelola gedung dan kapasitas kamar, jadwal piket kebersihan, perizinan keluar/pulang,
                serta pemantauan kedisiplinan santri secara terpadu untuk Admin, Musyrif, Pengasuh,
                dan Orang Tua.
              </p>
            </div>

            <div className="hidden lg:flex items-center gap-6 text-xs text-slate-200/90 pt-6 border-t border-white/15">
              <span>Manajemen Kamar</span>
              <span aria-hidden="true">·</span>
              <span>Perizinan Online</span>
              <span aria-hidden="true">·</span>
              <span>Piket Kebersihan</span>
            </div>
          </div>
        </div>

        {/* Right Sign-in & Role Panel */}
        <div className="lg:col-span-6 flex items-center justify-center p-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:p-8 lg:p-14">
          <div className="w-full max-w-md space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
                Masuk ke Portal Asrama
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Gunakan akun resmi Anda atau pilih peran pratinjau di bawah untuk mencoba seluruh fitur.
              </p>
            </div>

            {(error || serverError) && (
              <div
                role="alert"
                className="rounded-2xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#DC2626] space-y-2"
              >
                <p>{error || serverError}</p>
                {serverError && (
                  <button
                    type="button"
                    disabled={checkingServer}
                    onClick={onRetryConnection}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold underline disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingServer ? 'animate-spin' : ''}`} />
                    <span>{checkingServer ? 'Memeriksa server...' : 'Periksa Ulang Koneksi Server'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick Role Access for Preview */}
            {demoSwitchEnabled && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                    Akses Cepat Peran (Pratinjau RBAC)
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ROLE_CARDS.map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoRole(item.role)}
                      className="text-left rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 hover:border-[#2F5D7C] dark:hover:border-[#E89B5B] transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D7C]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-main)]">
                          {labelRole(item.role)}
                        </span>
                        <UserCheck className="w-4 h-4 text-[#2F5D7C] dark:text-[#E89B5B] shrink-0" />
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#2F5D7C] dark:text-[#E89B5B]">
                        {item.account}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)] leading-snug">
                        {item.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[var(--border-color)]" />
              <span className="mx-3 text-xs text-[var(--text-muted)]">atau masuk dengan akun</span>
              <div className="flex-grow border-t border-[var(--border-color)]" />
            </div>

            {!adminPasswordClaimed ? (
              <form
                onSubmit={handleSetupAdmin}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#C9A24B] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-main)]">
                      Tetapkan Kata Sandi Admin Pertama Kali
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Amankan akun <span className="font-semibold">admin</span> dengan kata sandi pilihan Anda (minimal 8 karakter).
                    </p>
                  </div>
                </div>
                <div>
                  <label htmlFor="setup-admin-pass" className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Kata Sandi Admin Baru
                  </label>
                  <input
                    id="setup-admin-pass"
                    type="password"
                    required
                    minLength={8}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[#2F5D7C]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Simpan &amp; Masuk sebagai Admin</span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleLogin}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4"
              >
                <div>
                  <label htmlFor="login-username" className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="contoh: admin / musyrif / kepsek / ortu"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] px-3.5 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[#2F5D7C]"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full min-h-[44px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-body)] pl-3.5 pr-11 text-sm text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[#2F5D7C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      className="absolute right-0 top-0 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] rounded-xl bg-[#2F5D7C] hover:bg-[#1E3A52] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  <span>{loading ? 'Memproses...' : 'Masuk'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
