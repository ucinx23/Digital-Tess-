import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Home,
  KeyRound,
  LogOut,
  MapPin,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { Resident } from '../types/rt';
import { buildPublicResidentRow, validateResetConfirmation } from '../utils/rtLogic';
import {
  buildResetEmptyDatabase,
  verifyLocalAdminPassword,
  verifyLocalDeletePin,
} from '../services/localAuth';
import { ModalPortal } from './ModalPortal';
import { SearchableDropboxInput } from './FuturisticDropbox';

interface PinDeleteModalProps {
  open: boolean;
  title: string;
  description: string;
  onClose: () => void;
  onConfirmed: () => void;
}

export const PinDeleteModal: React.FC<PinDeleteModalProps> = ({
  open,
  title,
  description,
  onClose,
  onConfirmed,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await verifyLocalDeletePin(pin);
      if (!res.verified) {
        setError(res.error ?? 'PIN hapus data salah.');
        return;
      }
      setPin('');
      onConfirmed();
    } catch {
      setError('Gagal memverifikasi PIN keamanan lokal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalPortal
      open={open}
      ariaLabel={title}
      onClose={() => {
        setPin('');
        setError(null);
        onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950/70 dark:text-red-400">
              <Trash2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verifikasi PIN Keamanan Hapus Data
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog konfirmasi PIN"
            onClick={() => {
              setPin('');
              setError(null);
              onClose();
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{description}</p>

        <form onSubmit={handleVerify} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="delete-pin-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Masukkan PIN Hapus Data (4–6 Digit)
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="delete-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••••"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 font-mono text-base tracking-[0.35em] text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              PIN awal bawaan: <span className="font-mono font-semibold">123456</span> (dapat diubah di Sync &amp; Pengaturan → Keamanan).
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError(null);
                onClose();
              }}
              className="btn-3d btn-3d-surface px-4 py-2 text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn-3d btn-3d-danger px-4 py-2 text-xs"
            >
              {loading ? 'Memeriksa PIN...' : 'Konfirmasi Hapus'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};

interface SecureResetModalProps {
  open: boolean;
  prevVersion: number;
  operatorName: string;
  onClose: () => void;
  onResetComplete: (newDb: unknown) => void;
}

export const SecureResetModal: React.FC<SecureResetModalProps> = ({
  open,
  prevVersion,
  operatorName,
  onClose,
  onResetComplete,
}) => {
  const [typedWord, setTypedWord] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateResetConfirmation(typedWord, password);
    if (!check.ok) {
      setError(check.error ?? 'Validasi reset gagal.');
      return;
    }

    setLoading(true);
    try {
      const ok = await verifyLocalAdminPassword(password.trim());
      if (!ok) {
        setError('Password admin tidak sesuai.');
        return;
      }
      const freshDb = buildResetEmptyDatabase(prevVersion, operatorName);
      setTypedWord('');
      setPassword('');
      onResetComplete(freshDb);
    } catch {
      setError('Gagal memproses reset database lokal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalPortal open={open} ariaLabel="Reset Semua Data RT" backdropClassName="bg-slate-950/80" onClose={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-red-300 bg-white p-6 shadow-2xl dark:border-red-900 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-red-700 dark:text-red-400">
                Reset Semua Data RT
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tindakan permanen — tidak dapat dibatalkan
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog reset semua data"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-relaxed text-red-800 dark:bg-red-950/40 dark:text-red-200">
          Seluruh data warga, Kartu Keluarga, riwayat keuangan, mutasi, surat pengantar, dan
          pengajuan akan dihapus dari IndexedDB lokal perangkat ini. Pastikan Anda sudah mencadangkan
          data ke Folder Lokal atau file cadangan JSON terlebih dahulu.
        </div>

        <form onSubmit={handleReset} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="reset-word-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Langkah 1: Ketik kata <span className="font-mono font-bold text-red-600">reset</span>
            </label>
            <input
              id="reset-word-input"
              type="text"
              required
              value={typedWord}
              onChange={(e) => setTypedWord(e.target.value)}
              placeholder="reset"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-red-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="reset-password-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Langkah 2: Masukkan Password Admin
            </label>
            <input
              id="reset-password-input"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password masuk admin"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-red-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-3d btn-3d-surface px-4 py-2 text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn-3d btn-3d-danger px-4 py-2 text-xs"
            >
              {loading ? 'Mereset...' : 'Reset Semua Data Sekarang'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};

interface LogoutConfirmModalProps {
  open: boolean;
  operatorName: string;
  onStay: () => void;
  onConfirmLogout: () => void;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  open,
  operatorName,
  onStay,
  onConfirmLogout,
}) => {
  if (!open) return null;
  return (
    <ModalPortal open={open} ariaLabel="Konfirmasi Keluar Aplikasi" onClose={onStay}>
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-amber-500/35 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400">
              <LogOut className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Yakin Ingin Keluar?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Konfirmasi Kunci Sesi Operator ({operatorName})
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog konfirmasi keluar"
            onClick={onStay}
            className="btn-3d-icon"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Apakah Anda yakin ingin keluar dan mengunci sesi <strong>RT Digital</strong> saat ini?
          Anda dapat memilih <strong>Tetap Lanjutkan</strong> untuk tetap berada di dalam aplikasi.
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={onStay}
            className="btn-3d btn-3d-primary px-4 py-2 text-xs"
          >
            Tetap Lanjutkan
          </button>
          <button
            type="button"
            onClick={onConfirmLogout}
            className="btn-3d btn-3d-danger px-4 py-2 text-xs"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Ya, Yakin Keluar</span>
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};

interface QuickResidentSearchModalProps {
  open: boolean;
  residents: Resident[];
  rtLabel: string;
  onClose: () => void;
  onSelectResident: (resident: Resident) => void;
}

export const QuickResidentSearchModal: React.FC<QuickResidentSearchModalProps> = ({
  open,
  residents,
  rtLabel,
  onClose,
  onSelectResident,
}) => {
  const [query, setQuery] = useState('');

  const activeResidents = useMemo(
    () =>
      [...residents]
        .filter((r) => r.statusWarga !== 'Mutasi Keluar')
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id-ID')),
    [residents]
  );

  const dropboxSuggestions = useMemo(
    () =>
      activeResidents.map((r) => {
        const pub = buildPublicResidentRow(r);
        return {
          value: r.id,
          label: r.nama,
          sublabel:
            pub.alamatKKBerbeda !== '-'
              ? `Domisili: ${pub.alamatDomisili} · KK: ${pub.alamatKKBerbeda}`
              : pub.alamatDomisili,
        };
      }),
    [activeResidents]
  );

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeResidents;
    return activeResidents.filter((r) => {
      const pub = buildPublicResidentRow(r);
      return `${r.nama} ${pub.alamatDomisili} ${pub.alamatKKBerbeda} ${r.noKK}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeResidents, query]);

  if (!open) return null;

  const handlePickById = (id: string) => {
    const found = activeResidents.find((r) => r.id === id);
    if (found) {
      setQuery('');
      onSelectResident(found);
    }
  };

  return (
    <ModalPortal open={open} ariaLabel="Pencarian Cepat Data Warga" onClose={onClose}>
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-sky-500/35 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <Search className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Pencarian Cepat Data Warga
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Warga berdomisili {rtLabel} · Pilih warga untuk langsung membuka Data Warga
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup pencarian cepat warga"
            onClick={onClose}
            className="btn-3d-icon"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Dropbox Input */}
        <div className="mt-4">
          <SearchableDropboxInput
            value={query}
            onChange={setQuery}
            onSelectSuggestion={(item) => handlePickById(item.value)}
            suggestions={dropboxSuggestions}
            ariaLabel="Cari nama atau alamat warga"
            headerLabel="Pilih dari Dropbox Warga (Nama & Alamat)"
            placeholder="Ketik nama atau alamat warga, atau buka Dropbox..."
            emptyText="Tidak ditemukan warga yang sesuai."
          />
        </div>

        {/* Compact Live Results List (Nama & Alamat -> Link ke Data Warga) */}
        <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-200/80 divide-y divide-slate-200/70 dark:border-slate-800 dark:divide-slate-800">
          {filteredList.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada data warga yang cocok dengan kata kunci tersebut.
            </p>
          ) : (
            filteredList.slice(0, 30).map((r) => {
              const pub = buildPublicResidentRow(r);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handlePickById(r.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-sky-500/10"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {r.nama}
                      </span>
                      {r.hubunganKeluarga === 'Kepala Keluarga' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                          <Home className="h-2.5 w-2.5" />
                          KK
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      <MapPin className="h-3 w-3 shrink-0 text-sky-500" />
                      <span className="truncate">{pub.alamatDomisili}</span>
                    </p>
                    {pub.alamatKKBerbeda !== '-' && (
                      <p className="mt-0.5 truncate text-[10px] text-amber-600 dark:text-amber-400">
                        Alamat KK Berbeda: {pub.alamatKKBerbeda}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    <span>Data Warga</span>
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </ModalPortal>
  );
};

