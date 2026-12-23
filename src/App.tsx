import { useCallback, useEffect, useState } from 'react';
import {
  BedDouble,
  ClipboardList,
  Home,
  LogOut,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  DashboardStats,
  KamarAsrama,
  LogKebersihanDisiplin,
  PerizinanAsrama,
  Santri,
} from './types';
import { DashboardHome } from './components/DashboardHome';
import { KamarSection } from './components/KamarSection';
import { KebersihanSection } from './components/KebersihanSection';
import { LoginView } from './components/LoginView';
import { PerizinanSection } from './components/PerizinanSection';
import { LaporanResmiModal, SuratIzinModal } from './components/PrintModals';
import { SantriUsersSection } from './components/SantriUsersSection';
import { readApiJson } from './utils/api';
import { labelRole } from './utils/format';

type TabKey = 'dashboard' | 'kamar' | 'perizinan' | 'kebersihan' | 'santri';

const EMPTY_STATS: DashboardStats = {
  total_kapasitas: 0,
  total_terisi: 0,
  total_kamar: 0,
  kamar_aktif: 0,
  total_santri: 0,
  santri_di_asrama: 0,
  santri_izin_keluar: 0,
  santri_pulang: 0,
  izin_menunggu: 0,
  izin_disetujui: 0,
  izin_terlambat: 0,
  rata_kebersihan: 0,
  gedung_breakdown: [],
  leaderboard_kebersihan: [],
};

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ua_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Session token kept strictly in JS memory (never stored in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState({
    adminPasswordClaimed: true,
    demoSwitchEnabled: true,
  });
  const [serverError, setServerError] = useState('');
  const [checkingServer, setCheckingServer] = useState(true);

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);
  const [kamarList, setKamarList] = useState<KamarAsrama[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [izinList, setIzinList] = useState<PerizinanAsrama[]>([]);
  const [logsList, setLogsList] = useState<LogKebersihanDisiplin[]>([]);
  const [usersList, setUsersList] = useState<AuthUser[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [printIzin, setPrintIzin] = useState<PerizinanAsrama | null>(null);
  const [showLaporan, setShowLaporan] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ua_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [darkMode]);

  const checkServerStatus = useCallback(async () => {
    setCheckingServer(true);
    setServerError('');
    try {
      const res = await fetch('/api/auth/status');
      const { ok, data } = await readApiJson<{
        adminPasswordClaimed?: boolean;
        demoSwitchEnabled?: boolean;
      }>(res);

      if (!ok) {
        setServerError(
          data.error || `Server API bermasalah (HTTP ${res.status}). Periksa koneksi Neon & Vercel.`
        );
        return;
      }

      if (typeof data.adminPasswordClaimed === 'boolean') {
        setAuthStatus({
          adminPasswordClaimed: data.adminPasswordClaimed,
          demoSwitchEnabled: data.demoSwitchEnabled !== false,
        });
      }
    } catch {
      setServerError(
        'Tidak dapat menghubungi server /api. Pastikan aplikasi dan Vercel Functions sudah ter-deploy dengan benar.'
      );
    } finally {
      setCheckingServer(false);
    }
  }, []);

  useEffect(() => {
    void checkServerStatus();
  }, [checkServerStatus]);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3500);
  }, []);

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(path, { ...init, headers });
      if (res.status === 401) {
        setToken(null);
        setUser(null);
      }
      return res;
    },
    [token]
  );

  const loadAllData = useCallback(async () => {
    if (!token || !user) return;
    setLoadingData(true);
    setLoadError('');
    try {
      const requests: Array<Promise<Response>> = [
        apiFetch('/api/stats'),
        apiFetch('/api/kamar'),
        apiFetch('/api/santri'),
        apiFetch('/api/izin'),
        apiFetch('/api/kebersihan'),
      ];
      if (user.role === 'admin') {
        requests.push(apiFetch('/api/users'));
      }
      const responses = await Promise.all(requests);
      const parsed = await Promise.all(responses.map((r) => readApiJson(r)));
      const failed = parsed.find((p) => !p.ok);
      if (failed) {
        throw new Error(failed.data.error || 'Sebagian data gagal dimuat dari server.');
      }
      const [statsData, kamarData, santriData, izinData, logsData, usersData] = parsed.map(
        (p) => p.data
      );
      setStats(statsData as DashboardStats);
      setKamarList(kamarData as unknown as KamarAsrama[]);
      setSantriList(santriData as unknown as Santri[]);
      setIzinList(izinData as unknown as PerizinanAsrama[]);
      setLogsList(logsData as unknown as LogKebersihanDisiplin[]);
      setUsersList(Array.isArray(usersData) ? (usersData as AuthUser[]) : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data asrama.');
    } finally {
      setLoadingData(false);
    }
  }, [apiFetch, token, user]);

  useEffect(() => {
    if (token && user) {
      void loadAllData();
    }
  }, [token, user, loadAllData]);

  function handleAuthSuccess(nextToken: string, nextUser: AuthUser) {
    setToken(nextToken);
    setUser(nextUser);
    setActiveTab('dashboard');
    showToast(`Selamat datang, ${nextUser.nama_lengkap}.`);
  }

  function handleLogout() {
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Ignore network error during logout cleanup
      });
    }
    setToken(null);
    setUser(null);
    setActiveTab('dashboard');
    setUsersList([]);
  }

  if (!token || !user) {
    return (
      <LoginView
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((v) => !v)}
        adminPasswordClaimed={authStatus.adminPasswordClaimed}
        demoSwitchEnabled={authStatus.demoSwitchEnabled}
        serverError={serverError}
        checkingServer={checkingServer}
        onRetryConnection={() => void checkServerStatus()}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const navItems: Array<{ id: TabKey; label: string; shortLabel: string; icon: typeof Home }> =
    user.role === 'ortu'
      ? [
          { id: 'dashboard', label: 'Beranda Anak', shortLabel: 'Beranda', icon: Home },
          { id: 'perizinan', label: 'Izin Pulang', shortLabel: 'Perizinan', icon: ClipboardList },
          { id: 'kamar', label: 'Kamar & Piket', shortLabel: 'Kamar', icon: BedDouble },
          { id: 'kebersihan', label: 'Catatan Adab', shortLabel: 'Catatan', icon: Sparkles },
        ]
      : [
          { id: 'dashboard', label: 'Ringkasan', shortLabel: 'Beranda', icon: Home },
          { id: 'kamar', label: 'Kamar & Piket', shortLabel: 'Kamar', icon: BedDouble },
          { id: 'perizinan', label: 'Perizinan', shortLabel: 'Izin', icon: ClipboardList },
          { id: 'kebersihan', label: 'Kebersihan', shortLabel: 'Bersih', icon: Sparkles },
          { id: 'santri', label: user.role === 'admin' ? 'Santri & Akun' : 'Data Santri', shortLabel: 'Santri', icon: Users },
        ];

  const activeLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Ringkasan';

  return (
    <div className="min-h-dvh bg-[var(--bg-body)] text-[var(--text-main)] flex flex-col md:flex-row overflow-x-clip">
      {/* Tablet Compact Rail (md to lg) & Desktop Full Sidebar (lg+) */}
      <aside className="no-print hidden md:flex md:flex-col md:w-20 lg:w-64 md:shrink-0 md:fixed md:inset-y-0 border-r border-[var(--border-color)] bg-[var(--bg-card)] z-30">
        <div className="px-3 lg:px-6 py-4 lg:py-5 border-b border-[var(--border-color)] flex flex-col items-center lg:items-start">
          <p className="lg:hidden text-xs font-extrabold tracking-tight text-[#1E3A52] dark:text-white text-center leading-tight">
            Ulul
            <br />
            Albab
          </p>
          <p className="hidden lg:block text-base font-extrabold tracking-tight text-[#1E3A52] dark:text-white whitespace-nowrap">
            Asrama Ulul Albab
          </p>
          <p className="hidden lg:block font-arabic text-base text-[#C9A24B] mt-0.5" dir="rtl">
            بَيْتِيْ جَنَّتِيْ
          </p>
        </div>

        <nav className="flex-1 p-2 lg:p-3 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={item.label}
                className={`w-full min-h-[52px] lg:min-h-[44px] px-1.5 lg:px-3.5 rounded-xl text-sm font-semibold flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2F5D7C] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon className="w-5 h-5 lg:w-4 lg:h-4 shrink-0" />
                <span className="lg:hidden text-[10px] leading-none font-semibold">
                  {item.shortLabel}
                </span>
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-2.5 lg:p-4 border-t border-[var(--border-color)] space-y-2.5 lg:space-y-3">
          <div className="hidden lg:block px-1">
            <p className="text-sm font-semibold text-[var(--text-main)] truncate">
              {user.nama_lengkap}
            </p>
            <p className="text-xs text-[var(--text-muted)] truncate">{labelRole(user.role)}</p>
          </div>
          <div className="flex flex-col lg:flex-row items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="w-full lg:flex-1 min-h-[44px] lg:min-h-[40px] px-2 lg:px-3 rounded-xl border border-[var(--border-color)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {darkMode ? <Sun className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> : <Moon className="w-4 h-4 lg:w-3.5 lg:h-3.5" />}
              <span className="hidden lg:inline">{darkMode ? 'Terang' : 'Gelap'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              className="w-full lg:w-auto min-h-[44px] lg:min-h-[40px] lg:min-w-[40px] rounded-xl border border-[#DC2626]/30 text-[#DC2626] hover:bg-[#DC2626]/10 flex items-center justify-center shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-20 lg:pl-64 flex flex-col min-h-dvh min-w-0">
        {/* Top Bar (Compact 52px on mobile, 56px tablet, 60px desktop) */}
        <header className="no-print sticky top-0 z-20 pt-safe border-b border-[var(--border-color)] bg-[var(--bg-card)]/95 backdrop-blur-md">
          <div className="h-[52px] md:h-[56px] lg:h-[60px] px-4 md:px-6 lg:px-8 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2">
              <span className="md:hidden text-sm font-extrabold text-[#1E3A52] dark:text-white whitespace-nowrap shrink-0">
                Ulul Albab
              </span>
              <span className="md:hidden text-[var(--text-muted)]" aria-hidden="true">
                /
              </span>
              <span className="text-sm md:text-base font-semibold text-[var(--text-main)] truncate">
                {activeLabel}
              </span>
              <span className="hidden sm:inline text-xs text-[var(--text-muted)] truncate">
                · {labelRole(user.role)}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="hidden md:inline lg:hidden text-xs font-medium text-[var(--text-muted)] mr-2 max-w-[160px] truncate">
                {user.nama_lengkap}
              </span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                aria-label="Muat ulang data"
                className="min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-[40px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((v) => !v)}
                aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Keluar"
                className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#DC2626] hover:bg-[#DC2626]/10"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="no-print flex-1 p-4 sm:p-6 lg:p-8 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-8 lg:pb-10 max-w-7xl w-full mx-auto min-w-0">
          {loadError && (
            <div
              role="alert"
              className="mb-5 rounded-2xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#DC2626] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                className="font-semibold underline whitespace-nowrap self-start sm:self-auto min-h-[36px]"
              >
                Coba lagi
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardHome
              user={user}
              stats={stats}
              kamarList={kamarList}
              santriList={santriList}
              izinList={izinList}
              logsList={logsList}
              onNavigate={setActiveTab}
              onOpenLaporan={() => setShowLaporan(true)}
              onPrintIzin={setPrintIzin}
            />
          )}

          {activeTab === 'kamar' && (
            <KamarSection
              user={user}
              kamarList={kamarList}
              santriList={santriList}
              usersList={usersList}
              apiFetch={apiFetch}
              onRefresh={loadAllData}
              onToast={showToast}
            />
          )}

          {activeTab === 'perizinan' && (
            <PerizinanSection
              user={user}
              izinList={izinList}
              santriList={santriList}
              apiFetch={apiFetch}
              onRefresh={loadAllData}
              onToast={showToast}
              onPrintIzin={setPrintIzin}
            />
          )}

          {activeTab === 'kebersihan' && (
            <KebersihanSection
              user={user}
              kamarList={kamarList}
              santriList={santriList}
              logsList={logsList}
              apiFetch={apiFetch}
              onRefresh={loadAllData}
              onToast={showToast}
            />
          )}

          {activeTab === 'santri' && user.role !== 'ortu' && (
            <SantriUsersSection
              user={user}
              santriList={santriList}
              kamarList={kamarList}
              usersList={usersList}
              apiFetch={apiFetch}
              onRefresh={loadAllData}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<md only, compact + safe area) */}
      <nav
        aria-label="Navigasi utama"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe border-t border-[var(--border-color)] bg-[var(--bg-card)]/95 backdrop-blur-md"
      >
        <div
          className="grid h-[58px]"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#2F5D7C] dark:text-[#E89B5B]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg text-white ${
            toast.type === 'error' ? 'bg-[#DC2626]' : 'bg-[#1E3A52]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Printable Modals */}
      {printIzin && <SuratIzinModal izin={printIzin} onClose={() => setPrintIzin(null)} />}
      {showLaporan && (
        <LaporanResmiModal
          stats={stats}
          izinList={izinList}
          onClose={() => setShowLaporan(false)}
        />
      )}
    </div>
  );
}
