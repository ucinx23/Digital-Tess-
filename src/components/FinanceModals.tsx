import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  Image as ImageIcon,
  MessageCircle,
  Receipt,
  Settings2,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type {
  FinanceTransaction,
  FinanceTransactionType,
  Resident,
  RTProfileSettings,
} from '../types/rt';
import { buildWhatsAppUrl, formatRupiah } from '../utils/rtLogic';
import {
  buildReceiptWhatsAppText,
  EXPENSE_CATEGORIES,
  formatPaidMonthsLabel,
  formatShortDateDDMMYYYY,
  generateReceiptNumber,
  getResidentBlockAddress,
  INCOME_CATEGORIES,
  INDONESIAN_MONTHS,
  normalizeKKDuesMutation,
  SHORT_MONTHS,
  type KKDuesArrays,
  type MonthlyDuesRecapRow,
} from '../utils/financeLogic';
import { exportOfficialReceiptPDF } from '../services/exporters';
import { ModalPortal } from './ModalPortal';
import { SearchableDropboxInput } from './FuturisticDropbox';

/* ============================================================================
 * 1. MODAL CATAT TRANSAKSI / KWITANSI BARU
 * ========================================================================== */
interface TransactionFormModalProps {
  profile: RTProfileSettings;
  residents: Resident[];
  existingTransactions: FinanceTransaction[];
  onClose: () => void;
  onSave: (trx: FinanceTransaction) => void;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  profile,
  residents,
  existingTransactions,
  onClose,
  onSave,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [tipe, setTipe] = useState<FinanceTransactionType>('Pemasukan');
  const [tanggal, setTanggal] = useState(today);
  const [kategori, setKategori] = useState<string>(INCOME_CATEGORIES[0]);
  const [jumlah, setJumlah] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [residentSearch, setResidentSearch] = useState('');
  const [namaPembayar, setNamaPembayar] = useState('');
  const [periodeIuran, setPeriodeIuran] = useState('');
  const [nomorKwitansi, setNomorKwitansi] = useState(() =>
    generateReceiptNumber(profile.nomorRT, today, existingTransactions)
  );
  const [buktiFotoBukuKas, setBuktiFotoBukuKas] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const residentDropboxOptions = useMemo(() => {
    return [...residents]
      .filter((r) => r.statusWarga !== 'Mutasi Keluar')
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id-ID'))
      .map((r) => ({
        value: r.id,
        label: r.nama,
        sublabel: `${getResidentBlockAddress(r)} · KK ${r.noKK}`,
      }));
  }, [residents]);

  const categories = tipe === 'Pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: FinanceTransactionType) => {
    setTipe(nextType);
    setKategori(nextType === 'Pemasukan' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  };

  const handleDateChange = (nextDate: string) => {
    setTanggal(nextDate);
    if (nomorKwitansi.startsWith('KW-')) {
      setNomorKwitansi(generateReceiptNumber(profile.nomorRT, nextDate, existingTransactions));
    }
  };

  const handlePickResident = (resId: string) => {
    setSelectedResidentId(resId);
    const found = residents.find((r) => r.id === resId);
    if (found) {
      const blok = getResidentBlockAddress(found);
      setResidentSearch(`${found.nama} (${blok})`);
      setNamaPembayar(`${found.nama} (${blok})`);
    }
  };

  const handleUploadNota = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Ukuran foto nota maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setBuktiFotoBukuKas(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(jumlah));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Nominal uang wajib diisi lebih dari Rp 0.');
      return;
    }
    if (!keterangan.trim()) {
      setError('Uraian / keterangan transaksi wajib diisi.');
      return;
    }

    const trx: FinanceTransaction = {
      id: `trx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tanggal,
      tipe,
      kategori,
      jumlah: numericAmount,
      keterangan: keterangan.trim(),
      wargaId: selectedResidentId || undefined,
      namaPembayar: namaPembayar.trim() || undefined,
      periodeIuran: periodeIuran.trim() || undefined,
      nomorKwitansi:
        nomorKwitansi.trim() ||
        generateReceiptNumber(profile.nomorRT, tanggal, existingTransactions),
      buktiFotoBukuKas,
      createdAt: new Date().toISOString(),
    };

    onSave(trx);
  };

  return (
    <ModalPortal open onClose={onClose} ariaLabel="Catat Transaksi atau Kwitansi Baru">
      <div className="rt-glass-panel flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-sky-500/20">
            <div className="flex items-center gap-2.5">
              <Receipt className="h-5 w-5 text-sky-500" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Catat Transaksi Kas &amp; Terbitkan Kwitansi
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Otomatis memperbarui Saldo Kas Umum &amp; Laporan Bulanan/Tahunan
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
            {/* Tipe Transaksi */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleTypeChange('Pemasukan')}
                className={`btn-3d py-2.5 text-xs ${
                  tipe === 'Pemasukan' ? 'btn-3d-emerald' : 'btn-3d-surface'
                }`}
              >
                + Pemasukan (Debet)
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('Pengeluaran')}
                className={`btn-3d py-2.5 text-xs ${
                  tipe === 'Pengeluaran' ? 'btn-3d-danger' : 'btn-3d-surface'
                }`}
              >
                - Pengeluaran (Kredit)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tanggal Transaksi *
                </label>
                <input
                  type="date"
                  required
                  value={tanggal}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="rt-hud-input w-full px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nomor Kwitansi / Bukti
                </label>
                <input
                  type="text"
                  value={nomorKwitansi}
                  onChange={(e) => setNomorKwitansi(e.target.value)}
                  placeholder="KW-RT004/2026/11/001"
                  className="rt-hud-input w-full px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Kategori Transaksi *
                </label>
                <select
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="rt-hud-input w-full px-3 py-2 text-xs"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nominal (Rp) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={jumlah}
                  onChange={(e) => setJumlah(e.target.value)}
                  placeholder="50000"
                  className="rt-hud-input w-full px-3 py-2 font-mono text-sm font-bold"
                />
              </div>
            </div>

            {/* Pilih Warga cepat (Search & Dropbox) */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/80 dark:bg-slate-900/50">
              <p className="mb-2 text-[11px] font-semibold text-slate-600 dark:text-sky-300">
                Cari Warga Pembayar / Penerima (Search &amp; Dropbox) atau Isi Manual
              </p>
              <SearchableDropboxInput
                value={residentSearch}
                onChange={(val) => {
                  setResidentSearch(val);
                  if (!val.trim()) setSelectedResidentId('');
                }}
                onSelectSuggestion={(item) => handlePickResident(item.value)}
                suggestions={residentDropboxOptions}
                ariaLabel="Cari dan pilih warga pembayar atau penerima"
                headerLabel="Dropbox Data Warga (Ketik Nama, Alamat, atau No. KK)"
                placeholder="Ketik nama / alamat warga atau buka Dropbox..."
              />
              <input
                type="text"
                value={namaPembayar}
                onChange={(e) => setNamaPembayar(e.target.value)}
                placeholder="Nama pembayar / toko / penerima (otomatis terisi atau ketik manual)"
                className="rt-hud-input mt-2 w-full px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Uraian / Keterangan Transaksi *
              </label>
              <textarea
                rows={2}
                required
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Contoh: Pembelian 4 lampu LED PJU Gang Blok B / Sumbangan warga"
                className="rt-hud-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Periode Iuran (Opsional)
                </label>
                <input
                  type="text"
                  value={periodeIuran}
                  onChange={(e) => setPeriodeIuran(e.target.value)}
                  placeholder="Contoh: Jan, Feb, Mar 2026"
                  className="rt-hud-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Foto Bukti Nota / Buku Kas (Opsional)
                </label>
                <div className="flex items-center gap-2">
                  <label className="btn-3d btn-3d-surface cursor-pointer px-3 py-2 text-xs">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{buktiFotoBukuKas ? 'Ganti Foto Nota' : 'Unggah Foto Nota'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadNota}
                      className="hidden"
                    />
                  </label>
                  {buktiFotoBukuKas && (
                    <button
                      type="button"
                      onClick={() => setBuktiFotoBukuKas(undefined)}
                      className="btn-3d-icon text-red-500"
                      aria-label="Hapus foto nota"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
              <button type="button" onClick={onClose} className="btn-3d btn-3d-surface px-4 py-2 text-xs">
                Batal
              </button>
              <button type="submit" className="btn-3d btn-3d-primary px-5 py-2 text-xs">
                Simpan Transaksi &amp; Kwitansi
              </button>
            </div>
          </form>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
 * 2. MODAL SUKSES PEMBAYARAN & KWITANSI RESMI (PDF + WA)
 * ========================================================================== */
interface ReceiptSuccessModalProps {
  profile: RTProfileSettings;
  transaction: FinanceTransaction;
  phone?: string;
  onClose: () => void;
}

export const ReceiptSuccessModal: React.FC<ReceiptSuccessModalProps> = ({
  profile,
  transaction,
  phone,
  onClose,
}) => {
  const waText = buildReceiptWhatsAppText(profile, transaction);
  const waUrl = buildWhatsAppUrl(phone || profile.hpBendahara || '081200000000', waText);

  return (
    <ModalPortal open onClose={onClose} ariaLabel="Transaksi dan Kwitansi Tercatat">
      <div className="rt-glass-panel w-full max-w-lg overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-emerald-500/25 bg-emerald-500/10 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Pembayaran &amp; Kwitansi Tercatat!
                </h2>
                <p className="font-mono text-xs text-emerald-700 dark:text-emerald-300">
                  {transaction.nomorKwitansi ?? transaction.id}
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 p-5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-2 gap-y-2">
                <span className="text-slate-500 dark:text-slate-400">Tanggal</span>
                <span className="text-right font-mono font-semibold text-slate-900 dark:text-white">
                  {formatShortDateDDMMYYYY(transaction.tanggal)}
                </span>
                <span className="text-slate-500 dark:text-slate-400">Kategori</span>
                <span className="text-right font-semibold text-slate-900 dark:text-white">
                  {transaction.kategori} ({transaction.tipe})
                </span>
                <span className="text-slate-500 dark:text-slate-400">Pembayar / Terkait</span>
                <span className="text-right font-semibold text-slate-900 dark:text-white">
                  {transaction.namaPembayar || '-'}
                </span>
                {transaction.periodeIuran && (
                  <>
                    <span className="text-slate-500 dark:text-slate-400">Periode Iuran</span>
                    <span className="text-right font-semibold text-sky-600 dark:text-sky-300">
                      {transaction.periodeIuran}
                    </span>
                  </>
                )}
                <span className="text-slate-500 dark:text-slate-400">Uraian</span>
                <span className="text-right text-slate-800 dark:text-slate-200">
                  {transaction.keterangan}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 dark:border-slate-700">
                <span className="font-bold text-slate-600 dark:text-slate-300">Total Nominal</span>
                <span className="font-mono text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(transaction.jumlah)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => void exportOfficialReceiptPDF(profile, transaction)}
                className="btn-3d btn-3d-primary px-4 py-2 text-xs"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Cetak Kwitansi PDF</span>
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-3d btn-3d-emerald px-4 py-2 text-xs"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Kirim WhatsApp</span>
              </a>
              <button type="button" onClick={onClose} className="btn-3d btn-3d-surface px-4 py-2 text-xs">
                Selesai
              </button>
            </div>
          </div>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
 * 3. MODAL BAYAR IURAN KK (MULTI-BULAN + AUTO SYNC BUKU KAS)
 * ========================================================================== */
interface PayDuesModalProps {
  resident: Resident;
  year: string;
  arrays: KKDuesArrays;
  nominalPerBulan: number;
  onClose: () => void;
  onConfirmPay: (resident: Resident, year: string, monthIndices: number[], paymentDate: string) => void;
}

export const PayDuesModal: React.FC<PayDuesModalProps> = ({
  resident,
  year,
  arrays,
  nominalPerBulan,
  onClose,
  onConfirmPay,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [paymentDate, setPaymentDate] = useState(today);
  const [selectedMonths, setSelectedMonths] = useState<number[]>(() => {
    const firstUnpaid = arrays.paid.findIndex((p, idx) => !p && !arrays.bebas[idx]);
    return firstUnpaid >= 0 ? [firstUnpaid] : [];
  });

  const selectableIndices = useMemo(
    () =>
      Array.from({ length: 12 }, (_, idx) => idx).filter(
        (idx) => !arrays.paid[idx] && !arrays.bebas[idx]
      ),
    [arrays]
  );

  const toggleMonth = (idx: number) => {
    setSelectedMonths((prev) =>
      prev.includes(idx) ? prev.filter((m) => m !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const totalAmount = selectedMonths.length * nominalPerBulan;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMonths.length === 0) return;
    onConfirmPay(resident, year, selectedMonths, paymentDate);
  };

  return (
    <ModalPortal open onClose={onClose} ariaLabel="Bayar Iuran Bulanan KK">
      <div className="rt-glass-panel w-full max-w-xl overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-sky-500/20">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Bayar Iuran Wajib — {resident.nama}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {getResidentBlockAddress(resident)} · Tahun Buku {year} · Tarif {formatRupiah(nominalPerBulan)}/bln
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tanggal Pembayaran
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="rt-hud-input px-3 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMonths(selectableIndices)}
                  className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
                >
                  Pilih Semua Sisa ({selectableIndices.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonths([])}
                  className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pilih Bulan Iuran yang Dibayarkan ({year})
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {SHORT_MONTHS.map((label, idx) => {
                  const isPaid = arrays.paid[idx];
                  const isBebas = arrays.bebas[idx];
                  const isChecked = selectedMonths.includes(idx);

                  if (isPaid) {
                    return (
                      <div
                        key={label}
                        className="flex flex-col items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/10 py-2 text-xs text-emerald-700 dark:text-emerald-300"
                      >
                        <span className="font-bold">{label}</span>
                        <span className="text-[10px]">Lunas</span>
                      </div>
                    );
                  }
                  if (isBebas) {
                    return (
                      <div
                        key={label}
                        className="flex flex-col items-center justify-center rounded-xl border border-slate-300 bg-slate-100 py-2 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
                      >
                        <span className="font-bold">{label}</span>
                        <span className="text-[10px]">Bebas</span>
                      </div>
                    );
                  }
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleMonth(idx)}
                      className={`btn-3d flex-col gap-0.5 py-2 text-xs ${
                        isChecked ? 'btn-3d-primary' : 'btn-3d-surface'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="text-[10px] opacity-85">
                        {isChecked ? 'Dipilih' : 'Belum'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-3">
              <div>
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  {selectedMonths.length > 0
                    ? `Periode: ${formatPaidMonthsLabel(selectedMonths, year)}`
                    : 'Pilih minimal 1 bulan belum lunas'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Otomatis tercatat ke Buku Kas &amp; menerbitkan Kwitansi resmi
                </p>
              </div>
              <p className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                {formatRupiah(totalAmount)}
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <button type="button" onClick={onClose} className="btn-3d btn-3d-surface px-4 py-2 text-xs">
                Batal
              </button>
              <button
                type="submit"
                disabled={selectedMonths.length === 0}
                className="btn-3d btn-3d-emerald px-5 py-2 text-xs"
              >
                Konfirmasi Bayar ({selectedMonths.length} Bln)
              </button>
            </div>
          </form>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
 * 4. MODAL ATUR STATUS & BEBAS KEWAJIBAN 12 BULAN KK
 * ========================================================================== */
interface EditDuesStatusModalProps {
  resident: Resident;
  year: string;
  arrays: KKDuesArrays;
  onClose: () => void;
  onSaveStatus: (resident: Resident, year: string, nextArrays: KKDuesArrays) => void;
}

export const EditDuesStatusModal: React.FC<EditDuesStatusModalProps> = ({
  resident,
  year,
  arrays,
  onClose,
  onSaveStatus,
}) => {
  const [paid, setPaid] = useState<boolean[]>([...arrays.paid]);
  const [tanggal, setTanggal] = useState<(string | null)[]>([...arrays.tanggal]);
  const [bebas, setBebas] = useState<boolean[]>([...arrays.bebas]);

  const setCellMode = (idx: number, mode: 'BELUM' | 'LUNAS' | 'BEBAS') => {
    const nextPaid = [...paid];
    const nextTanggal = [...tanggal];
    const nextBebas = [...bebas];

    if (mode === 'BEBAS') {
      nextBebas[idx] = true;
      nextPaid[idx] = false;
      nextTanggal[idx] = null;
    } else if (mode === 'LUNAS') {
      nextBebas[idx] = false;
      nextPaid[idx] = true;
      nextTanggal[idx] = nextTanggal[idx] || new Date().toISOString().slice(0, 10);
    } else {
      nextBebas[idx] = false;
      nextPaid[idx] = false;
      nextTanggal[idx] = null;
    }

    setPaid(nextPaid);
    setTanggal(nextTanggal);
    setBebas(nextBebas);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveStatus(resident, year, normalizeKKDuesMutation(paid, tanggal, bebas));
  };

  return (
    <ModalPortal open onClose={onClose} ariaLabel="Atur Status dan Bebas Kewajiban Iuran">
      <div className="rt-glass-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-sky-500/20">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-amber-500" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Atur Status &amp; Bebas Kewajiban — {resident.nama} ({year})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gunakan &quot;Bebas&quot; untuk warga baru pindah di pertengahan tahun agar tidak tercatat menunggak.
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-3 overflow-y-auto p-5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {INDONESIAN_MONTHS.map((monthName, idx) => {
                const mode: 'BELUM' | 'LUNAS' | 'BEBAS' = bebas[idx]
                  ? 'BEBAS'
                  : paid[idx]
                    ? 'LUNAS'
                    : 'BELUM';
                return (
                  <div
                    key={monthName}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {monthName}
                    </span>
                    <div className="flex items-center gap-1">
                      {(['LUNAS', 'BELUM', 'BEBAS'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setCellMode(idx, m)}
                          className={`btn-3d-tab px-2 py-1 text-[10px] ${
                            mode === m ? 'btn-3d-tab-active' : ''
                          }`}
                        >
                          {m === 'LUNAS' ? 'Lunas' : m === 'BEBAS' ? 'Bebas' : 'Belum'}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <button type="button" onClick={onClose} className="btn-3d btn-3d-surface px-4 py-2 text-xs">
                Batal
              </button>
              <button type="submit" className="btn-3d btn-3d-primary px-5 py-2 text-xs">
                Simpan Perubahan Status
              </button>
            </div>
          </form>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
 * 5. MODAL ATUR TARIF IURAN BULANAN
 * ========================================================================== */
interface TariffSettingModalProps {
  currentNominal: number;
  onClose: () => void;
  onSave: (nominal: number) => void;
}

export const TariffSettingModal: React.FC<TariffSettingModalProps> = ({
  currentNominal,
  onClose,
  onSave,
}) => {
  const [value, setValue] = useState(String(currentNominal || 50000));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(1000, Math.round(Number(value) || 50000));
    onSave(num);
  };

  return (
    <ModalPortal open onClose={onClose} ariaLabel="Atur Tarif Iuran Wajib">
      <div className="rt-glass-panel w-full max-w-md overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-sky-500/20">
            <div className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-sky-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Atur Tarif Iuran Wajib RT
              </h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Nominal Iuran per Kepala Keluarga / Bulan (Rp)
              </label>
              <input
                type="number"
                min={1000}
                step={1000}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="rt-hud-input w-full px-3.5 py-2.5 font-mono text-base font-bold"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Saat ini: {formatRupiah(currentNominal)} / KK / Bulan. Perubahan otomatis diterapkan pada perhitungan target &amp; pembayaran baru.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-3d btn-3d-surface px-4 py-2 text-xs">
                Batal
              </button>
              <button type="submit" className="btn-3d btn-3d-primary px-5 py-2 text-xs">
                Simpan Tarif Iuran
              </button>
            </div>
          </form>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
 * 6. MODAL PREVIEW FOTO BUKTI NOTA
 * ========================================================================== */
export const NoteImageModal: React.FC<{
  src: string;
  title: string;
  onClose: () => void;
}> = ({ src, title, onClose }) => (
  <ModalPortal open onClose={onClose} ariaLabel={`Pratinjau Foto Nota ${title}`}>
    <div className="rt-glass-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-sky-500" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Bukti Nota — {title}
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-center overflow-auto bg-slate-950/40 p-4">
          <img
            src={src}
            alt={`Bukti nota ${title}`}
            className="max-h-[72vh] rounded-xl object-contain shadow-lg"
          />
        </div>
    </div>
  </ModalPortal>
);

/* ============================================================================
 * 7. MODAL RINCIAN KK PER BULAN (DARI REKAPITULASI IURAN)
 * ========================================================================== */
export const MonthDuesDetailModal: React.FC<{
  row: MonthlyDuesRecapRow;
  year: string;
  onClose: () => void;
}> = ({ row, year, onClose }) => (
  <ModalPortal open onClose={onClose} ariaLabel={`Rincian Iuran Bulan ${row.monthName} ${year}`}>
    <div className="rt-glass-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-sky-500/20">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Rincian Status Iuran KK — {row.monthName} {year}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lunas: {row.paidCount} KK · Belum: {row.unpaidCount} KK · Bebas: {row.exemptCount} KK · Realisasi: {row.realisasiPercent}%
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn-3d-icon">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
            <h3 className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Sudah Lunas ({row.paidResidents.length} KK)
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              {row.paidResidents.map(({ resident, tanggalBayar }) => (
                <li
                  key={resident.id}
                  className="flex items-center justify-between rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/60"
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {resident.nama}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    {formatShortDateDDMMYYYY(tanggalBayar)}
                  </span>
                </li>
              ))}
              {row.paidResidents.length === 0 && (
                <li className="text-[11px] text-slate-500">Belum ada KK lunas pada bulan ini.</li>
              )}
            </ul>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
              <h3 className="text-xs font-bold text-amber-700 dark:text-amber-300">
                Belum Bayar ({row.unpaidResidents.length} KK)
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {row.unpaidResidents.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between rounded-lg bg-white/70 px-2.5 py-1.5 dark:bg-slate-900/60"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{r.nama}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {getResidentBlockAddress(r)}
                    </span>
                  </li>
                ))}
                {row.unpaidResidents.length === 0 && (
                  <li className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Semua KK wajib sudah lunas!
                  </li>
                )}
              </ul>
            </div>

            {row.exemptResidents.length > 0 && (
              <div className="rounded-xl border border-slate-300 bg-slate-100/80 p-3.5 dark:border-slate-700 dark:bg-slate-900/50">
                <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Bebas Kewajiban ({row.exemptResidents.length} KK)
                </h3>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {row.exemptResidents.map((r) => (
                    <li key={r.id}>
                      • {r.nama} ({getResidentBlockAddress(r)})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
    </div>
  </ModalPortal>
);
