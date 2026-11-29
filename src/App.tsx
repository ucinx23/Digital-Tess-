import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  CreditCard,
  FileText,
  HandHeart,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  PhoneCall,
  Search,
  Settings,
  Sun,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { BACKGROUND_PRESETS, createInitialDatabase } from './data/seedData';
import { assetUrl } from './utils/assetUrl';
import type {
  ActivityLog,
  AppearanceSettings,
  EmergencyContact,
  FinanceTransaction,
  KtpStatus,
  LetterArchive,
  MutationRecord,
  PaymentRecord,
  RequestRecord,
  RequestStatus,
  Resident,
  RTDatabase,
  RTProfileSettings,
  SyncPrivacySettings,
} from './types/rt';
import {
  formatPaidMonthsLabel,
  generateReceiptNumber,
  getEffectiveFinanceTransactions,
  getResidentBlockAddress,
  type KKDuesArrays,
} from './utils/financeLogic';
import {
  clearAllIDBData,
  loadDatabaseFromIDB,
  saveDatabaseToIDB,
  saveMediaToIDB,
} from './services/indexedDb';
import {
  clearLocalSession,
  getActiveLocalSession,
  getLocalAuthStatus,
} from './services/localAuth';
import {
  getActiveLocalFolderName,
  pickLocalDeviceFolder,
  syncDatabaseToLocalFolder,
} from './services/localFolderSync';
import { AuthGate } from './components/AuthGate';
import {
  LogoutConfirmModal,
  PinDeleteModal,
  QuickResidentSearchModal,
  SecureResetModal,
} from './components/ConfirmModals';
import { DashboardView } from './components/DashboardView';
import { ResidentsView } from './components/ResidentsView';
import { FamilyCardsView } from './components/FamilyCardsView';
import { FinanceView } from './components/FinanceView';
import { MutationsView } from './components/MutationsView';
import { SocialProgramsView } from './components/SocialProgramsView';
import { RequestsView } from './components/RequestsView';
import { LettersFormsView } from './components/LettersFormsView';
import { EmergencyView } from './components/EmergencyView';
import { SettingsSyncView } from './components/SettingsSyncView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type NavTab =
  | 'dashboard'
  | 'warga'
  | 'kk'
  | 'iuran'
  | 'mutasi'
  | 'bansos'
  | 'mbg'
  | 'pengajuan'
  | 'surat'
  | 'darurat'
  | 'pengaturan';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  pngIcon: string;
}[] = [
  { id: 'dashboard', label: 'Dasbor Visual', icon: LayoutDashboard, pngIcon: assetUrl('assets/png/logo-rt-transparent.png') },
  { id: 'warga', label: 'Data Warga', icon: Users, pngIcon: assetUrl('assets/png/icon-warga.png') },
  { id: 'kk', label: 'Kartu Keluarga', icon: CreditCard, pngIcon: assetUrl('assets/png/icon-kk.png') },
  { id: 'iuran', label: 'Keuangan', icon: Wallet, pngIcon: assetUrl('assets/png/icon-iuran.png') },
  { id: 'mutasi', label: 'Mutasi Warga', icon: ArrowLeftRight, pngIcon: assetUrl('assets/png/icon-warga.png') },
  { id: 'bansos', label: 'Tab Bansos', icon: HandHeart, pngIcon: assetUrl('assets/png/icon-bansos.png') },
  { id: 'mbg', label: 'Tab MBG', icon: Utensils, pngIcon: assetUrl('assets/png/icon-bansos.png') },
  { id: 'pengajuan', label: 'Permintaan & Alarm', icon: BellRing, pngIcon: assetUrl('assets/png/icon-iuran.png') },
  { id: 'surat', label: 'Surat & Formulir', icon: FileText, pngIcon: assetUrl('assets/aistudio/images__3__1a08dde3.png') },
  { id: 'darurat', label: 'Nomor Darurat', icon: PhoneCall, pngIcon: assetUrl('assets/png/icon-darurat.png') },
  { id: 'pengaturan', label: 'Sync & Pengaturan', icon: Settings, pngIcon: assetUrl('assets/png/icon-drive.png') },
];

function playWebAudioAlarm() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.22 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.22);
      osc.stop(ctx.currentTime + idx * 0.22 + 0.21);
    });
  } catch {
    // Audio playback may be restricted until user interaction
  }
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [rtLabel, setRtLabel] = useState('RT 004 / RW 007');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [operatorName, setOperatorName] = useState('Rizal Anggara');

  const [db, setDb] = useState<RTDatabase>(() => createInitialDatabase());
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Instant notification toast
  const [toast, setToast] = useState<{ text: string; tone?: 'info' | 'ok' | 'warn' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Security & Confirmation Modals
  const [pinDeleteTarget, setPinDeleteTarget] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [focusedResidentId, setFocusedResidentId] = useState<string | null>(null);

  const [localFolderName, setLocalFolderName] = useState<string | null>(getActiveLocalFolderName());

  const currentMonth = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const showToast = useCallback((text: string, tone: 'info' | 'ok' | 'warn' = 'info') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (db.appearance.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [db.appearance.theme]);

  // Initial local offline auth status check & IndexedDB preload (zero network/cloud calls)
  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const [cached, status, activeSession] = await Promise.all([
          loadDatabaseFromIDB(),
          getLocalAuthStatus(),
          getActiveLocalSession(),
        ]);
        if (!mounted) return;
        if (cached) {
          setDb(cached);
          setRtLabel(`RT ${cached.profile.nomorRT} / RW ${cached.profile.nomorRW}`);
        }
        setAuthConfigured(status.configured);
        if (status.operatorName) {
          setOperatorName(status.operatorName);
        } else if (cached?.profile?.namaSekretaris) {
          setOperatorName(cached.profile.namaSekretaris);
        }
        if (activeSession.authenticated) {
          setIsAuthenticated(true);
          if (activeSession.operatorName) setOperatorName(activeSession.operatorName);
        }
      } catch {
        // Fallback cleanly to initial state
      } finally {
        if (mounted) setAuthLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Persist every change directly to IndexedDB (100% offline-first)
  const commitMutation = useCallback(
    (
      updater: (prev: RTDatabase) => RTDatabase,
      logMeta: Omit<ActivityLog, 'id' | 'timestamp' | 'actor'>
    ) => {
      setDb((prev) => {
        const logEntry: ActivityLog = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          actor: operatorName,
          ...logMeta,
        };
        const updatedBase = updater(prev);
        const next: RTDatabase = {
          ...updatedBase,
          activityLogs: [logEntry, ...updatedBase.activityLogs].slice(0, 200),
          version: prev.version + 1,
          updatedAt: new Date().toISOString(),
        };

        void saveDatabaseToIDB(next);
        return next;
      });
    },
    [operatorName]
  );

  // Customizable Alarm Checker for Pending Data Requests
  useEffect(() => {
    if (!isAuthenticated) return;
    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      const due = db.requests.find(
        (r) =>
          r.status === 'Sedang Diproses' &&
          r.alarmEnabled &&
          !r.alarmTriggered &&
          r.alarmAt &&
          new Date(r.alarmAt).getTime() <= nowMs
      );
      if (due) {
        playWebAudioAlarm();
        showToast(`ALARM PENGINGAT: ${due.judul} (${due.pemohonNama})`, 'warn');
        setDb((prev) => ({
          ...prev,
          requests: prev.requests.map((x) =>
            x.id === due.id ? { ...x, alarmTriggered: true } : x
          ),
        }));
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, db.requests, showToast]);

  // Local Device Folder Actions
  const handlePickLocalFolder = async () => {
    const res = await pickLocalDeviceFolder();
    if (res.ok && res.folderName) {
      setLocalFolderName(res.folderName);
      commitMutation(
        (prev) => ({
          ...prev,
          syncPrivacy: { ...prev.syncPrivacy, localFolderName: res.folderName },
        }),
        {
          action: 'SYNC',
          module: 'Folder Lokal',
          summary: `Menghubungkan folder lokal perangkat: ${res.folderName}`,
        }
      );
      showToast(res.message, 'ok');
    } else {
      showToast(res.message, 'warn');
    }
  };

  const handleSyncLocalFolder = async () => {
    try {
      const res = await syncDatabaseToLocalFolder(db);
      commitMutation(
        (prev) => ({
          ...prev,
          syncPrivacy: {
            ...prev.syncPrivacy,
            lastLocalFolderSyncAt: new Date().toISOString(),
          },
        }),
        {
          action: 'SYNC',
          module: 'Folder Lokal',
          summary: res.message,
        }
      );
      showToast(res.message, 'ok');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan folder lokal.', 'warn');
    }
  };

  // Background image resolution
  const activeBackgroundUrl = useMemo(() => {
    const p = db.appearance.backgroundPreset;
    if (p === 'none') return null;
    if (p === 'custom') return db.appearance.customBackgroundDataUrl ?? null;
    return BACKGROUND_PRESETS[p] ?? null;
  }, [db.appearance.backgroundPreset, db.appearance.customBackgroundDataUrl]);

  // Combine user running texts + active alarm reminders
  const tickerItems = useMemo(() => {
    const alarmTexts = db.requests
      .filter((r) => r.status === 'Sedang Diproses' && r.alarmEnabled)
      .map((r) => `Pengingat Aktif: ${r.judul} (${r.pemohonNama})`);
    const combined = [...db.appearance.runningTexts, ...alarmTexts];
    return combined.length > 0 ? combined : ['Sistem Administrasi Warga RT Digital Aktif'];
  }, [db.appearance.runningTexts, db.requests]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#090E1A] dark:text-white">
        <div className="flex flex-col items-center gap-3">
          <img
            src={assetUrl('assets/png/logo-rt-transparent.png')}
            alt="RT Digital"
            className="h-16 w-16 animate-pulse object-contain"
          />
          <p className="font-display text-sm font-semibold">Memuat RT Digital PWA...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <AuthGate
        configured={authConfigured}
        rtLabel={rtLabel}
        defaultOperator={operatorName}
        theme={db.appearance.theme}
        onToggleTheme={() =>
          setDb((prev) => ({
            ...prev,
            appearance: {
              ...prev.appearance,
              theme: prev.appearance.theme === 'dark' ? 'light' : 'dark',
            },
          }))
        }
        onAuthenticated={(name, rememberOneDay) => {
          setIsAuthenticated(true);
          setOperatorName(name);
          setAuthConfigured(true);
          commitMutation((prev) => prev, {
            action: 'AUTH',
            module: 'Sesi Masuk',
            summary: `${name} berhasil masuk ke aplikasi RT Digital offline${rememberOneDay ? ' (Tetap masuk 1 hari)' : ''}.`,
          });
        }}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="rt-futuristic-grid relative min-h-screen bg-slate-100 text-slate-900 dark:bg-[#060B16] dark:text-slate-100">
      {/* Customizable Background Image + Adjustable Blur */}
      {activeBackgroundUrl && (
        <div className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={activeBackgroundUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-full w-full scale-105 object-cover transition-[filter] duration-300"
            style={{ filter: `blur(${db.appearance.backgroundBlur}px)` }}
          />
          <div className="rt-futuristic-grid absolute inset-0 bg-slate-50/76 dark:bg-[#060B16]/80" />
        </div>
      )}

      {/* TOP RUNNING REMINDER TICKER (TEXT BERJALAN) */}
      <div
        role="region"
        aria-label="Pengingat Berjalan RT"
        className="no-print relative z-30 flex h-8 items-center overflow-hidden border-b border-sky-400/35 bg-slate-950/95 text-xs text-sky-100 shadow-[0_4px_20px_-6px_rgba(14,165,233,0.3)] backdrop-blur-md dark:bg-[#040812]/95"
      >
        <div className="z-10 flex h-full shrink-0 items-center gap-1.5 bg-sky-600 px-3 font-semibold text-white">
          <Bell className="h-3.5 w-3.5" />
          <span className="whitespace-nowrap">Pengingat RT</span>
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div className="rt-marquee-track gap-12 whitespace-nowrap px-4">
            {[...tickerItems, ...tickerItems].map((msg, idx) => (
              <span key={idx} className="inline-flex items-center gap-3 text-xs font-medium">
                <span>{msg}</span>
                <span aria-hidden="true" className="text-sky-400">
                  ◆
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* MAIN WORKSPACE SHELL */}
      <div className="relative z-10 flex min-h-[calc(100vh-2rem)]">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white/82 shadow-[6px_0_30px_-14px_rgba(15,23,42,0.12)] backdrop-blur-2xl dark:border-sky-500/18 dark:bg-[#081020]/86 dark:shadow-[8px_0_32px_-12px_rgba(2,6,23,0.85)] lg:flex">
          <div className="flex items-center gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-sky-500/15">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 shadow-[0_0_20px_-6px_rgba(14,165,233,0.45)]">
              <img
                src={assetUrl('assets/png/logo-rt-transparent.png')}
                alt="Logo RT Digital"
                className="h-9 w-9 object-contain drop-shadow-[0_4px_10px_rgba(14,165,233,0.45)]"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
                RT Digital
              </p>
              <p className="truncate font-mono text-[11px] font-medium text-sky-600 dark:text-sky-400">
                RT {db.profile.nomorRT} / RW {db.profile.nomorRW}
              </p>
            </div>
          </div>

          <nav aria-label="Menu Utama RT" className="flex-1 space-y-2 overflow-y-auto px-3 py-4">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`btn-3d w-full justify-start px-3 py-2 text-left text-xs ${
                    active ? 'btn-3d-primary' : 'btn-3d-surface'
                  }`}
                >
                  <img
                    src={item.pngIcon}
                    alt=""
                    aria-hidden="true"
                    className={`h-5 w-5 shrink-0 object-contain drop-shadow-sm ${
                      item.id === 'surat' ? 'rounded bg-white p-0.5' : ''
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Footer Copyright & Offline Mode */}
          <div className="border-t border-slate-200/80 p-4 text-[11px] dark:border-slate-800">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>Mode Aplikasi</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                100% Offline
              </span>
            </div>
            <p className="mt-2 truncate text-slate-500 dark:text-slate-400">
              Operator: {operatorName}
            </p>
            <p className="mt-1 font-semibold text-slate-400 dark:text-slate-500">
              © RIZAL ANGGARA · v2.4.0
            </p>
          </div>
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 flex-col bg-white p-4 shadow-2xl dark:bg-[#0B1220]">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <img
                    src={assetUrl('assets/png/logo-rt-transparent.png')}
                    alt="RT Digital"
                    className="h-9 w-9 object-contain"
                  />
                  <span className="font-display text-base font-bold">RT Digital</span>
                </div>
                <button
                  type="button"
                  aria-label="Tutup menu navigasi"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-3d-icon"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="mt-3 flex-1 space-y-2 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`btn-3d w-full justify-start px-3 py-2 text-left text-xs ${
                        active ? 'btn-3d-primary' : 'btn-3d-surface'
                      }`}
                    >
                      <img
                        src={item.pngIcon}
                        alt=""
                        aria-hidden="true"
                        className={`h-5 w-5 shrink-0 object-contain ${
                          item.id === 'surat' ? 'rounded bg-white p-0.5' : ''
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Right Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Clean 3-Zone Top Bar */}
          <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white/80 px-4 py-3 shadow-[0_6px_24px_-14px_rgba(15,23,42,0.14)] backdrop-blur-2xl dark:border-sky-500/18 dark:bg-[#081020]/84 dark:shadow-[0_8px_28px_-14px_rgba(2,6,23,0.8)] lg:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Buka menu navigasi"
                onClick={() => setMobileMenuOpen(true)}
                className="btn-3d-icon lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="hidden sm:inline">RT {db.profile.nomorRT}</span>
                <span className="hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {activeNavMeta.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <PWAInstallButton />

              <button
                type="button"
                aria-label="Pencarian cepat data warga"
                title="Pencarian Cepat Data Warga"
                onClick={() => setQuickSearchOpen(true)}
                className="btn-3d btn-3d-surface px-3 py-2 text-xs"
              >
                <Search className="h-4 w-4 text-sky-500" />
              </button>

              <button
                type="button"
                aria-label={
                  db.appearance.theme === 'dark' ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'
                }
                onClick={() =>
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      appearance: {
                        ...prev.appearance,
                        theme: prev.appearance.theme === 'dark' ? 'light' : 'dark',
                      },
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Tampilan',
                      summary: `Mengubah tema ke mode ${db.appearance.theme === 'dark' ? 'Terang' : 'Gelap'}`,
                    }
                  )
                }
                className="btn-3d btn-3d-surface px-3 py-2 text-xs"
              >
                {db.appearance.theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-600" />
                )}
                <span className="hidden sm:inline">
                  {db.appearance.theme === 'dark' ? 'Terang' : 'Gelap'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                className="btn-3d btn-3d-surface px-3 py-2 text-xs"
              >
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">Kunci</span>
              </button>
            </div>
          </header>

          {/* Main Workspace Viewport */}
          <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 lg:p-6">
            {activeTab === 'dashboard' && (
              <DashboardView
                db={db}
                currentMonth={currentMonth}
                onNavigate={(t) => setActiveTab(t as NavTab)}
              />
            )}

            {activeTab === 'warga' && (
              <ResidentsView
                db={db}
                initialSelectedResidentId={focusedResidentId}
                onConsumeInitialResident={() => setFocusedResidentId(null)}
                onSaveResident={(resident, isNew) => {
                  commitMutation(
                    (prev) => {
                      const nextResidents = isNew
                        ? [resident, ...prev.residents]
                        : prev.residents.map((r) => (r.id === resident.id ? resident : r));
                      const nextFamilyCards = { ...prev.familyCards };
                      if (!nextFamilyCards[resident.noKK]) {
                        nextFamilyCards[resident.noKK] = {
                          noKK: resident.noKK,
                          alamatRumah: resident.alamatKtp,
                          rt: prev.profile.nomorRT,
                          rw: prev.profile.nomorRW,
                          updatedAt: new Date().toISOString(),
                        };
                      }
                      return {
                        ...prev,
                        residents: nextResidents,
                        familyCards: nextFamilyCards,
                      };
                    },
                    {
                      action: isNew ? 'CREATE' : 'UPDATE',
                      module: 'Data Warga',
                      summary: `${isNew ? 'Menambah' : 'Memperbarui'} warga ${resident.nama} (KK ${resident.noKK})`,
                    }
                  );
                  showToast(`Data warga ${resident.nama} berhasil disimpan.`, 'ok');
                }}
                onBatchAddResidents={(newList) => {
                  commitMutation(
                    (prev) => {
                      const nextFamilyCards = { ...prev.familyCards };
                      for (const r of newList) {
                        if (!nextFamilyCards[r.noKK]) {
                          nextFamilyCards[r.noKK] = {
                            noKK: r.noKK,
                            alamatRumah: r.alamatKtp,
                            rt: prev.profile.nomorRT,
                            rw: prev.profile.nomorRW,
                            updatedAt: new Date().toISOString(),
                          };
                        }
                      }
                      return {
                        ...prev,
                        residents: [...newList, ...prev.residents],
                        familyCards: nextFamilyCards,
                      };
                    },
                    {
                      action: 'CREATE',
                      module: 'Input Batch Warga',
                      summary: `Mengimpor ${newList.length} warga baru secara batch.`,
                    }
                  );
                  showToast(`${newList.length} warga berhasil diimpor.`, 'ok');
                }}
                onQuickVerifyKtp={(resident, nextStatus: KtpStatus) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      residents: prev.residents.map((r) =>
                        r.id === resident.id
                          ? {
                              ...r,
                              ktpStatus: nextStatus,
                              ktpVerifiedAt:
                                nextStatus === 'Terverifikasi'
                                  ? new Date().toISOString().slice(0, 10)
                                  : undefined,
                            }
                          : r
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Verifikasi KTP',
                      summary: `Status KTP ${resident.nama} diubah menjadi ${nextStatus}.`,
                    }
                  );
                }}
                onRequestDeleteResident={(resident) => {
                  setPinDeleteTarget({
                    title: `Hapus Data ${resident.nama}?`,
                    description: `Data warga NIK ${resident.nik} akan dihapus dari daftar RT. Masukkan PIN keamanan untuk melanjutkan.`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) => ({
                          ...prev,
                          residents: prev.residents.filter((r) => r.id !== resident.id),
                        }),
                        {
                          action: 'DELETE',
                          module: 'Data Warga',
                          summary: `Menghapus data warga ${resident.nama} (NIK ${resident.nik}).`,
                        }
                      );
                      showToast(`Data ${resident.nama} berhasil dihapus.`, 'info');
                    },
                  });
                }}
              />
            )}

            {activeTab === 'kk' && (
              <FamilyCardsView
                db={db}
                onUploadKKPhoto={(noKK, dataUrl, fileName) => {
                  void saveMediaToIDB(`kk_${noKK}`, dataUrl, fileName);
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      familyCards: {
                        ...prev.familyCards,
                        [noKK]: {
                          ...(prev.familyCards[noKK] ?? {
                            noKK,
                            alamatRumah: prev.profile.alamatLingkungan,
                            rt: prev.profile.nomorRT,
                            rw: prev.profile.nomorRW,
                          }),
                          fotoKKDataUrl: dataUrl,
                          fotoKKFileName: fileName,
                          updatedAt: new Date().toISOString(),
                        },
                      },
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Kartu Keluarga',
                      summary: `Mengunggah foto KK untuk Nomor KK ${noKK} (${fileName}).`,
                    }
                  );
                  showToast(`Foto KK ${noKK} berhasil disimpan ke IndexedDB.`, 'ok');
                }}
                onAddMemberToKK={(resident) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      residents: [resident, ...prev.residents],
                    }),
                    {
                      action: 'CREATE',
                      module: 'Kartu Keluarga',
                      summary: `Menambah anggota ${resident.nama} ke KK ${resident.noKK}.`,
                    }
                  );
                  showToast(`${resident.nama} ditambahkan ke KK ${resident.noKK}.`, 'ok');
                }}
              />
            )}

            {activeTab === 'iuran' && (
              <FinanceView
                db={db}
                currentMonth={currentMonth}
                onAddTransaction={(trx: FinanceTransaction) => {
                  commitMutation(
                    (prev) => {
                      const baseList = getEffectiveFinanceTransactions(prev);
                      return {
                        ...prev,
                        financeTransactions: [trx, ...baseList],
                      };
                    },
                    {
                      action: 'CREATE',
                      module: 'Keuangan & Buku Kas',
                      summary: `Mencatat ${trx.tipe} ${trx.kategori}: ${trx.keterangan} (Rp ${trx.jumlah.toLocaleString('id-ID')})`,
                    }
                  );
                  showToast(
                    `${trx.tipe} Rp ${trx.jumlah.toLocaleString('id-ID')} berhasil dicatat ke Buku Kas.`,
                    'ok'
                  );
                }}
                onRequestDeleteTransaction={(trx: FinanceTransaction) => {
                  setPinDeleteTarget({
                    title: 'Hapus Transaksi Buku Kas?',
                    description: `Transaksi ${trx.tipe} "${trx.keterangan}" senilai Rp ${trx.jumlah.toLocaleString('id-ID')} akan dihapus dari Buku Kas. Masukkan PIN keamanan untuk melanjutkan.`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) => {
                          const baseList = getEffectiveFinanceTransactions(prev);
                          return {
                            ...prev,
                            financeTransactions: baseList.filter((t) => t.id !== trx.id),
                          };
                        },
                        {
                          action: 'DELETE',
                          module: 'Keuangan & Buku Kas',
                          summary: `Menghapus transaksi ${trx.tipe}: ${trx.keterangan} (Rp ${trx.jumlah.toLocaleString('id-ID')}).`,
                        }
                      );
                      showToast('Transaksi berhasil dihapus dari Buku Kas.', 'info');
                    },
                  });
                }}
                onPayKKDues={(resident, year, monthIndices, paymentDate) => {
                  const nominalPerBulan = db.profile.nominalIuranDefault || 50000;
                  const existingTrxs = getEffectiveFinanceTransactions(db);
                  const nomorKwitansi = generateReceiptNumber(
                    db.profile.nomorRT,
                    paymentDate,
                    existingTrxs
                  );
                  const periodeLabel = formatPaidMonthsLabel(monthIndices, year);
                  const totalBayar = monthIndices.length * nominalPerBulan;
                  const blok = getResidentBlockAddress(resident);
                  const createdTrx: FinanceTransaction = {
                    id: `trx-iuran-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    tanggal: paymentDate,
                    tipe: 'Pemasukan',
                    kategori: 'Iuran Wajib Warga',
                    jumlah: totalBayar,
                    keterangan: `Iuran Wajib Bulanan - ${resident.nama} (${blok}) - ${periodeLabel}`,
                    wargaId: resident.id,
                    namaPembayar: `${resident.nama} (${blok})`,
                    periodeIuran: periodeLabel,
                    nomorKwitansi,
                    createdAt: new Date().toISOString(),
                  };

                  commitMutation(
                    (prev) => {
                      const baseTrxs = getEffectiveFinanceTransactions(prev);
                      const nextResidents = prev.residents.map((r) => {
                        if (r.id !== resident.id) return r;
                        const curPaid = r.iuranTahunan?.[year]
                          ? [...r.iuranTahunan[year]]
                          : Array<boolean>(12).fill(false);
                        const curDates = r.iuranTahunanTanggal?.[year]
                          ? [...r.iuranTahunanTanggal[year]]
                          : Array<string | null>(12).fill(null);
                        const curExempt = r.iuranBebasKewajiban?.[year]
                          ? [...r.iuranBebasKewajiban[year]]
                          : Array<boolean>(12).fill(false);

                        for (const idx of monthIndices) {
                          if (idx >= 0 && idx < 12) {
                            curPaid[idx] = true;
                            curDates[idx] = paymentDate;
                            curExempt[idx] = false;
                          }
                        }

                        return {
                          ...r,
                          iuranTahunan: { ...(r.iuranTahunan ?? {}), [year]: curPaid },
                          iuranTahunanTanggal: { ...(r.iuranTahunanTanggal ?? {}), [year]: curDates },
                          iuranBebasKewajiban: {
                            ...(r.iuranBebasKewajiban ?? {}),
                            [year]: curExempt,
                          },
                        };
                      });

                      const nextPayments: PaymentRecord[] = [...prev.payments];
                      for (const idx of monthIndices) {
                        const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
                        const existingIdx = nextPayments.findIndex(
                          (p) => p.noKK === resident.noKK && p.bulan === ym
                        );
                        const payRec: PaymentRecord = {
                          id:
                            existingIdx >= 0
                              ? nextPayments[existingIdx].id
                              : `pay-${resident.noKK}-${ym}-${Date.now()}`,
                          noKK: resident.noKK,
                          namaKepalaKeluarga: resident.nama,
                          bulan: ym,
                          jenisIuran: 'Iuran Wajib Bulanan',
                          nominal: nominalPerBulan,
                          status: 'Lunas',
                          tanggalBayar: paymentDate,
                          metode: 'Tunai',
                          catatan: `Kwitansi ${nomorKwitansi}`,
                        };
                        if (existingIdx >= 0) {
                          nextPayments[existingIdx] = payRec;
                        } else {
                          nextPayments.unshift(payRec);
                        }
                      }

                      return {
                        ...prev,
                        residents: nextResidents,
                        financeTransactions: [createdTrx, ...baseTrxs],
                        payments: nextPayments,
                      };
                    },
                    {
                      action: 'CREATE',
                      module: 'Kartu Iuran Warga',
                      summary: `Pembayaran iuran ${resident.nama} (${periodeLabel}) sebesar Rp ${totalBayar.toLocaleString('id-ID')} [${nomorKwitansi}]`,
                    }
                  );
                  showToast(
                    `Pembayaran iuran ${resident.nama} (${periodeLabel}) berhasil dicatat & disinkronkan ke Buku Kas.`,
                    'ok'
                  );
                  return createdTrx;
                }}
                onUpdateKKDuesStatus={(resident, year, nextArrays: KKDuesArrays) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      residents: prev.residents.map((r) =>
                        r.id === resident.id
                          ? {
                              ...r,
                              iuranTahunan: { ...(r.iuranTahunan ?? {}), [year]: [...nextArrays.paid] },
                              iuranTahunanTanggal: {
                                ...(r.iuranTahunanTanggal ?? {}),
                                [year]: [...nextArrays.tanggal],
                              },
                              iuranBebasKewajiban: {
                                ...(r.iuranBebasKewajiban ?? {}),
                                [year]: [...nextArrays.bebas],
                              },
                            }
                          : r
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Kartu Iuran Warga',
                      summary: `Memperbarui status iuran / bebas kewajiban ${resident.nama} tahun ${year}.`,
                    }
                  );
                  showToast(`Status kartu iuran ${resident.nama} tahun ${year} diperbarui.`, 'ok');
                }}
                onUpdateIuranTariff={(nominal: number) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      profile: {
                        ...prev.profile,
                        nominalIuranDefault: nominal,
                      },
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Pengaturan Keuangan',
                      summary: `Mengubah tarif iuran wajib warga menjadi Rp ${nominal.toLocaleString('id-ID')} / KK / bulan.`,
                    }
                  );
                  showToast(
                    `Tarif iuran warga diperbarui menjadi Rp ${nominal.toLocaleString('id-ID')} / bulan.`,
                    'ok'
                  );
                }}
                onNotify={showToast}
              />
            )}

            {activeTab === 'mutasi' && (
              <MutationsView
                db={db}
                onRecordMutation={(record: MutationRecord) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      mutations: [record, ...prev.mutations],
                      residents: prev.residents.map((r) =>
                        r.id === record.residentId
                          ? {
                              ...r,
                              statusWarga:
                                record.jenis === 'Keluar' ? 'Mutasi Keluar' : 'Mutasi Masuk',
                              alamatDomisili:
                                record.jenis === 'Keluar'
                                  ? record.alamatAsalTujuan
                                  : r.alamatDomisili,
                            }
                          : r
                      ),
                    }),
                    {
                      action: 'CREATE',
                      module: 'Mutasi Warga',
                      summary: `Mencatat Mutasi ${record.jenis} untuk ${record.nama}.`,
                    }
                  );
                  showToast(`Mutasi ${record.jenis} ${record.nama} tersimpan.`, 'ok');
                }}
              />
            )}

            {(activeTab === 'bansos' || activeTab === 'mbg') && (
              <SocialProgramsView
                mode={activeTab}
                db={db}
                onAddCriterion={(mode, label) => {
                  commitMutation(
                    (prev) =>
                      mode === 'bansos'
                        ? { ...prev, bansosCriteria: [...prev.bansosCriteria, label] }
                        : { ...prev, mbgCriteria: [...prev.mbgCriteria, label] },
                    {
                      action: 'CREATE',
                      module: mode === 'bansos' ? 'Kriteria Bansos' : 'Kriteria MBG',
                      summary: `Menambahkan kriteria baru: ${label}`,
                    }
                  );
                  showToast(`Kriteria "${label}" ditambahkan.`, 'ok');
                }}
                onRemoveCriterion={(mode, label) => {
                  setPinDeleteTarget({
                    title: `Kurangi Kriteria "${label}"?`,
                    description: `Kriteria ini akan dihapus dari daftar pilihan ${mode.toUpperCase()}.`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) =>
                          mode === 'bansos'
                            ? {
                                ...prev,
                                bansosCriteria: prev.bansosCriteria.filter((c) => c !== label),
                                residents: prev.residents.map((r) => ({
                                  ...r,
                                  bansosPrograms: r.bansosPrograms.filter((p) => p !== label),
                                })),
                              }
                            : {
                                ...prev,
                                mbgCriteria: prev.mbgCriteria.filter((c) => c !== label),
                              },
                        {
                          action: 'DELETE',
                          module: mode === 'bansos' ? 'Kriteria Bansos' : 'Kriteria MBG',
                          summary: `Menghapus kriteria: ${label}`,
                        }
                      );
                    },
                  });
                }}
                onToggleResidentBansos={(resident, program) => {
                  const has = resident.bansosPrograms.includes(program);
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      residents: prev.residents.map((r) =>
                        r.id === resident.id
                          ? {
                              ...r,
                              bansosPrograms: has
                                ? r.bansosPrograms.filter((p) => p !== program)
                                : [...r.bansosPrograms, program],
                            }
                          : r
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Tab Bansos',
                      summary: `${has ? 'Mengurangi' : 'Menambahkan'} ${program} untuk ${resident.nama}.`,
                    }
                  );
                }}
                onUpdateResidentMbg={(resident, enabled, kategori) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      residents: prev.residents.map((r) =>
                        r.id === resident.id
                          ? { ...r, mbgRecipient: enabled, mbgKategori: kategori }
                          : r
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Tab MBG',
                      summary: `Memperbarui status MBG ${resident.nama}: ${enabled ? kategori || 'Aktif' : 'Nonaktif'}.`,
                    }
                  );
                }}
                onSaveMbgApplication={(record, isNew) => {
                  commitMutation(
                    (prev) => {
                      const list = prev.mbgApplications ?? [];
                      return {
                        ...prev,
                        mbgApplications: isNew
                          ? [record, ...list]
                          : list.map((item) => (item.id === record.id ? record : item)),
                      };
                    },
                    {
                      action: isNew ? 'CREATE' : 'UPDATE',
                      module: 'Pengajuan Penerima MBG',
                      summary: `${isNew ? 'Menambah' : 'Memperbarui'} pengajuan MBG atas nama ${record.namaPenerima} (${record.subKategori}).`,
                    }
                  );
                  showToast(
                    `Pengajuan MBG ${record.namaPenerima} (${record.subKategori}) berhasil disimpan.`,
                    'ok'
                  );
                }}
                onUpdateMbgApplicationStatus={(record, nextStatus) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      mbgApplications: (prev.mbgApplications ?? []).map((item) =>
                        item.id === record.id
                          ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
                          : item
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Pengajuan Penerima MBG',
                      summary: `Status pengajuan MBG ${record.namaPenerima} diubah menjadi ${nextStatus}.`,
                    }
                  );
                }}
                onRequestDeleteMbgApplication={(record) => {
                  setPinDeleteTarget({
                    title: `Hapus Pengajuan MBG ${record.namaPenerima}?`,
                    description: `Pengajuan penerima MBG (${record.subKategori}, NIK ${record.nomorIdentitas}) akan dihapus. Masukkan PIN keamanan untuk melanjutkan.`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) => ({
                          ...prev,
                          mbgApplications: (prev.mbgApplications ?? []).filter(
                            (item) => item.id !== record.id
                          ),
                        }),
                        {
                          action: 'DELETE',
                          module: 'Pengajuan Penerima MBG',
                          summary: `Menghapus pengajuan MBG atas nama ${record.namaPenerima} (${record.subKategori}).`,
                        }
                      );
                      showToast(`Pengajuan MBG ${record.namaPenerima} dihapus.`, 'info');
                    },
                  });
                }}
              />
            )}

            {activeTab === 'pengajuan' && (
              <RequestsView
                db={db}
                onAddRequest={(req: RequestRecord) => {
                  commitMutation(
                    (prev) => ({ ...prev, requests: [req, ...prev.requests] }),
                    {
                      action: 'CREATE',
                      module: req.kategori,
                      summary: `Membuat ${req.kategori}: ${req.judul} (${req.pemohonNama}).`,
                    }
                  );
                  showToast('Permintaan & pengingat alarm berhasil disimpan.', 'ok');
                }}
                onUpdateRequestStatus={(req, status: RequestStatus) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      requests: prev.requests.map((r) =>
                        r.id === req.id
                          ? { ...r, status, updatedAt: new Date().toISOString() }
                          : r
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: req.kategori,
                      summary: `Status "${req.judul}" diubah menjadi ${status}.`,
                    }
                  );
                }}
                onToggleAlarm={(req) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      requests: prev.requests.map((r) =>
                        r.id === req.id
                          ? { ...r, alarmEnabled: !r.alarmEnabled, alarmTriggered: false }
                          : r
                      ),
                    }),
                    {
                      action: 'UPDATE',
                      module: 'Pengingat Alarm',
                      summary: `${req.alarmEnabled ? 'Mematikan' : 'Mengaktifkan'} alarm untuk "${req.judul}".`,
                    }
                  );
                }}
                onRequestDelete={(req) => {
                  setPinDeleteTarget({
                    title: 'Hapus Permintaan / Pengajuan?',
                    description: `Hapus "${req.judul}" atas nama ${req.pemohonNama}?`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) => ({
                          ...prev,
                          requests: prev.requests.filter((r) => r.id !== req.id),
                        }),
                        {
                          action: 'DELETE',
                          module: req.kategori,
                          summary: `Menghapus permintaan "${req.judul}".`,
                        }
                      );
                    },
                  });
                }}
                onPlayAlarmSound={() => {
                  playWebAudioAlarm();
                  showToast('Bunyi alarm pengingat aktif!', 'warn');
                }}
              />
            )}

            {activeTab === 'surat' && (
              <LettersFormsView
                db={db}
                operatorName={operatorName}
                onAddLetter={(letter: LetterArchive) => {
                  commitMutation(
                    (prev) => ({ ...prev, letters: [letter, ...prev.letters] }),
                    {
                      action: 'EXPORT',
                      module: 'Surat Pengantar',
                      summary: `Menerbitkan & mengarsipkan ${letter.jenisSurat} No. ${letter.nomorSurat}.`,
                    }
                  );
                  showToast(`Surat ${letter.nomorSurat} diarsipkan & PDF diunduh.`, 'ok');
                }}
                onRequestDeleteLetter={(letter) => {
                  setPinDeleteTarget({
                    title: 'Hapus Arsip Surat?',
                    description: `Hapus arsip ${letter.nomorSurat} (${letter.penerimaNama})?`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) => ({
                          ...prev,
                          letters: prev.letters.filter((l) => l.id !== letter.id),
                        }),
                        {
                          action: 'DELETE',
                          module: 'Arsip Surat',
                          summary: `Menghapus arsip surat ${letter.nomorSurat}.`,
                        }
                      );
                    },
                  });
                }}
              />
            )}

            {activeTab === 'darurat' && (
              <EmergencyView
                db={db}
                onAddEmergency={(contact: EmergencyContact) => {
                  commitMutation(
                    (prev) => ({
                      ...prev,
                      emergencyContacts: [contact, ...prev.emergencyContacts],
                    }),
                    {
                      action: 'CREATE',
                      module: 'Nomor Darurat',
                      summary: `Menambahkan kontak darurat ${contact.nama} (${contact.nomor}).`,
                    }
                  );
                  showToast(`Kontak darurat ${contact.nama} ditambahkan.`, 'ok');
                }}
                onRequestDeleteEmergency={(contact) => {
                  setPinDeleteTarget({
                    title: 'Hapus Kontak Darurat?',
                    description: `Hapus ${contact.nama} (${contact.nomor}) dari daftar darurat?`,
                    onConfirm: () => {
                      setPinDeleteTarget(null);
                      commitMutation(
                        (prev) => ({
                          ...prev,
                          emergencyContacts: prev.emergencyContacts.filter(
                            (c) => c.id !== contact.id
                          ),
                        }),
                        {
                          action: 'DELETE',
                          module: 'Nomor Darurat',
                          summary: `Menghapus kontak darurat ${contact.nama}.`,
                        }
                      );
                    },
                  });
                }}
              />
            )}

            {activeTab === 'pengaturan' && (
              <SettingsSyncView
                db={db}
                localFolderName={localFolderName}
                onUpdateProfile={(profile: RTProfileSettings) => {
                  setRtLabel(`RT ${profile.nomorRT} / RW ${profile.nomorRW}`);
                  commitMutation((prev) => ({ ...prev, profile }), {
                    action: 'UPDATE',
                    module: 'Profil RT & Pengurus',
                    summary: `Memperbarui profil RT ${profile.nomorRT}/RW ${profile.nomorRW} & daftar pengurus.`,
                  });
                  showToast('Profil RT & Pengurus diperbarui.', 'ok');
                }}
                onUpdateAppearance={(appearance: AppearanceSettings) => {
                  if (appearance.customBackgroundDataUrl) {
                    void saveMediaToIDB('custom_bg', appearance.customBackgroundDataUrl);
                  }
                  commitMutation((prev) => ({ ...prev, appearance }), {
                    action: 'UPDATE',
                    module: 'Tampilan & Latar',
                    summary: `Memperbarui tema (${appearance.theme}), latar (${appearance.backgroundPreset}), dan blur (${appearance.backgroundBlur}px).`,
                  });
                }}
                onUpdateSyncPrivacy={(syncPrivacy: SyncPrivacySettings) => {
                  commitMutation((prev) => ({ ...prev, syncPrivacy }), {
                    action: 'UPDATE',
                    module: 'Penyimpanan & Privasi',
                    summary: 'Memperbarui pengaturan privasi & notifikasi lokal.',
                  });
                }}
                onImportBackupDb={(imported: RTDatabase) => {
                  commitMutation(() => imported, {
                    action: 'SYNC',
                    module: 'Backup JSON',
                    summary: `Memulihkan ${imported.residents.length} data warga dari file cadangan JSON lokal.`,
                  });
                  setRtLabel(`RT ${imported.profile.nomorRT} / RW ${imported.profile.nomorRW}`);
                  showToast(`Berhasil memulihkan ${imported.residents.length} data warga dari backup JSON.`, 'ok');
                }}
                onPickLocalFolder={() => void handlePickLocalFolder()}
                onSyncLocalFolder={() => void handleSyncLocalFolder()}
                onOpenResetModal={() => setResetModalOpen(true)}
              />
            )}
          </main>
        </div>
      </div>

      {/* Instant Notification Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md ${
            toast.tone === 'ok'
              ? 'border-emerald-400/60 bg-emerald-600 text-white'
              : toast.tone === 'warn'
                ? 'border-amber-400/60 bg-amber-600 text-white'
                : 'border-sky-400/60 bg-slate-900 text-white'
          }`}
        >
          <BellRing className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setToast(null)}
            className="ml-auto rounded p-0.5 hover:bg-white/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Offline PWA Banner */}
      <OfflineIndicator />

      {/* PIN Verification Modal for All Delete Actions */}
      <PinDeleteModal
        open={Boolean(pinDeleteTarget)}
        title={pinDeleteTarget?.title ?? ''}
        description={pinDeleteTarget?.description ?? ''}
        onClose={() => setPinDeleteTarget(null)}
        onConfirmed={() => pinDeleteTarget?.onConfirm()}
      />

      {/* Secure Reset Modal (must type "reset" + password) */}
      <SecureResetModal
        open={resetModalOpen}
        prevVersion={db.version}
        operatorName={operatorName}
        onClose={() => setResetModalOpen(false)}
        onResetComplete={(newDb) => {
          const fresh = newDb as RTDatabase;
          setResetModalOpen(false);
          void clearAllIDBData().then(() => saveDatabaseToIDB(fresh));
          setDb(fresh);
          showToast('Seluruh database RT telah direset bersih.', 'warn');
        }}
      />

      {/* Quick Resident Search Popup (Top Bar Icon Left of Theme Toggle) */}
      <QuickResidentSearchModal
        open={quickSearchOpen}
        residents={db.residents}
        rtLabel={`RT ${db.profile.nomorRT} / RW ${db.profile.nomorRW}`}
        onClose={() => setQuickSearchOpen(false)}
        onSelectResident={(resident) => {
          setQuickSearchOpen(false);
          setFocusedResidentId(resident.id);
          setActiveTab('warga');
        }}
      />

      {/* Logout / Lock Session Confirmation Modal */}
      <LogoutConfirmModal
        open={logoutConfirmOpen}
        operatorName={operatorName}
        onStay={() => setLogoutConfirmOpen(false)}
        onConfirmLogout={() => {
          setLogoutConfirmOpen(false);
          setIsAuthenticated(false);
          void clearLocalSession();
        }}
      />
    </div>
  );
}
