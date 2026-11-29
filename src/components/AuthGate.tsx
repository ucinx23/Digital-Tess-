import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Moon, ShieldCheck, Sun, UserCheck } from 'lucide-react';
import { BACKGROUND_PRESETS } from '../data/seedData';
import { loginLocalAuth, setupLocalAuth } from '../services/localAuth';
import { assetUrl } from '../utils/assetUrl';

interface AuthGateProps {
  configured: boolean;
  rtLabel: string;
  defaultOperator: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAuthenticated: (operatorName: string, rememberOneDay: boolean) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  configured,
  rtLabel,
  defaultOperator,
  theme,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [operatorName, setOperatorName] = useState(defaultOperator || 'Rizal Anggara');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePin, setDeletePin] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberOneDay, setRememberOneDay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!configured) {
      if (password.trim().length < 6) {
        setError('Password masuk minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
      if (!/^\d{4,6}$/.test(deletePin.trim())) {
        setError('PIN hapus data wajib 4–6 digit angka.');
        return;
      }
    } else if (!password.trim()) {
      setError('Masukkan password admin untuk masuk.');
      return;
    }

    setSubmitting(true);
    try {
      const res = configured
        ? await loginLocalAuth({
            password: password.trim(),
            operatorName: operatorName.trim(),
            rememberOneDay,
          })
        : await setupLocalAuth({
            password: password.trim(),
            deletePin: deletePin.trim(),
            operatorName: operatorName.trim(),
            rememberOneDay,
          });

      if (!res.ok) {
        setError(res.error ?? 'Autentikasi gagal. Periksa kembali kredensial Anda.');
        return;
      }
      onAuthenticated(res.operatorName ?? operatorName, rememberOneDay);
    } catch {
      setError('Gagal memproses keamanan lokal perangkat. Pastikan browser mendukung IndexedDB & Web Crypto.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rt-futuristic-grid relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 px-4 py-10 text-slate-900 dark:bg-[#060B16] dark:text-slate-100">
      {/* Backdrop */}
      <img
        src={BACKGROUND_PRESETS.civic_horizon}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-md dark:opacity-35"
      />
      <div className="rt-futuristic-grid pointer-events-none absolute inset-0 bg-gradient-to-br from-white/84 via-slate-100/78 to-sky-100/74 dark:from-[#060B16]/90 dark:via-[#081225]/84 dark:to-sky-950/65" />

      {/* Theme Toggle */}
      <div className="absolute top-5 right-5 z-20">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
          className="btn-3d btn-3d-surface px-3.5 py-2 text-xs"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-sky-600" />}
          <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>
      </div>

      <div className="rt-glass-panel relative z-10 grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl shadow-[0_24px_60px_-16px_rgba(14,165,233,0.28)] md:grid-cols-12">
        {/* Left Civic Brand Column */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#070f21] via-[#0b1c3a] to-[#08304d] p-8 text-white md:col-span-5">
          <div>
            <div className="flex items-center gap-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 shadow-[0_0_28px_-4px_rgba(56,189,248,0.55)]">
                <img
                  src={assetUrl('assets/png/logo-rt-transparent.png')}
                  alt="Logo RT Digital"
                  className="h-12 w-12 object-contain drop-shadow-[0_6px_14px_rgba(56,189,248,0.55)]"
                />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                  RT Digital
                </h1>
                <p className="text-xs text-sky-200/90">{rtLabel}</p>
              </div>
            </div>

            <h2 className="font-display mt-8 text-xl font-semibold leading-snug text-white">
              Sistem Administrasi Warga &amp; Keuangan RT PWA
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Kelola data warga, Kartu Keluarga, verifikasi KTP, keuangan kas RT, Bansos &amp; MBG,
              surat pengantar, dan cadangan folder lokal perangkat secara aman.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400" />
              <span>Password masuk terenkripsi &amp; PIN khusus penghapusan data</span>
            </div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>100% Offline PWA · IndexedDB &amp; Folder Lokal Tanpa Cloud</span>
            </div>
            <p className="pt-2 text-[11px] text-slate-400">
              Hak Cipta © RIZAL ANGGARA · Versi 2.4.0
            </p>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="p-8 md:col-span-7">
          <div className="mb-6">
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
              {configured ? 'Gerbang Keamanan Pengurus' : 'Konfigurasi Keamanan Awal (First-Run)'}
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {configured ? 'Masuk ke Dasbor RT' : 'Buat Password & PIN Hapus Data'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {configured
                ? 'Masukkan nama petugas dan password admin untuk membuka dasbor offline di perangkat ini.'
                : 'Tetapkan password login pengurus dan PIN keamanan 4–6 digit untuk mengonfirmasi setiap penghapusan data secara lokal.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-operator"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Nama Pengurus / Operator (untuk Log Aktivitas)
              </label>
              <div className="relative">
                <UserCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-operator"
                  type="text"
                  required
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="Contoh: Rizal Anggara (Sekretaris)"
                  className="rt-hud-input w-full py-2.5 pr-4 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {configured ? 'Password Masuk' : 'Password Masuk Baru (min. 6 karakter)'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password admin"
                  className="rt-hud-input w-full py-2.5 pr-11 pl-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!configured && (
              <>
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Konfirmasi Password Masuk
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password admin"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25 dark:border-slate-700 dark:bg-slate-950/70 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-delete-pin"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    PIN Keamanan Hapus Data (Isian Awal: 123456 · 4–6 Digit Angka)
                  </label>
                  <input
                    id="auth-delete-pin"
                    type={showPassword ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={deletePin}
                    onChange={(e) => setDeletePin(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tracking-widest text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25 dark:border-slate-700 dark:bg-slate-950/70 dark:text-white"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Isian awal otomatis <span className="font-mono font-semibold">123456</span>. Anda dapat langsung menggunakan atau mengubahnya sesuai kebutuhan.
                  </p>
                </div>
              </>
            )}

            <label
              htmlFor="auth-remember-1d"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-2.5 text-xs transition hover:border-sky-400/70 dark:border-slate-700/80 dark:bg-slate-900/60"
            >
              <input
                id="auth-remember-1d"
                type="checkbox"
                checked={rememberOneDay}
                onChange={(e) => setRememberOneDay(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Tetap masuk selama 1 hari (24 jam)
                </span>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Centang agar sesi tetap aktif otomatis selama 1 hari hingga Anda keluar lewat tombol Kunci.
                </p>
              </div>
            </label>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-3d btn-3d-primary mt-2 w-full py-3 text-sm"
            >
              {submitting
                ? 'Memverifikasi...'
                : configured
                  ? 'Masuk ke Aplikasi RT Digital'
                  : 'Simpan Keamanan & Buka Dasbor'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
