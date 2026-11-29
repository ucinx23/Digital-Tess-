import React, { useMemo, useRef, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  ArrowDownUp,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  Eye,
  FileDown,
  FileSpreadsheet,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Receipt,
  Search,
  Settings2,
  Shield,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { FinanceTransaction, Resident, RTDatabase } from '../types/rt';
import { buildWhatsAppUrl, formatRupiah } from '../utils/rtLogic';
import {
  ALL_FINANCE_CATEGORIES,
  buildReceiptWhatsAppText,
  buildTransparentCashWhatsAppText,
  computeAnnualCashReport,
  computeMonthlyCashReport,
  computeMonthlyDuesRecap,
  computeOverallCashSummary,
  filterAndSortKKDues,
  filterDailyTransactions,
  formatDailyFilterTitle,
  formatDayMonthBadge,
  formatShortDateDDMMYYYY,
  getActiveKKCitizens,
  getEffectiveFinanceTransactions,
  getResidentBlockAddress,
  INDONESIAN_MONTHS,
  SHORT_MONTHS,
  type DailyFilterMode,
  type DuesMatrixSortBy,
  type DuesMatrixSortDir,
  type DuesMatrixStatusFilter,
  type KKDuesArrays,
  type MonthlyDuesRecapRow,
} from '../utils/financeLogic';
import {
  exportAnnualCashPDF,
  exportDailyCashPDF,
  exportDuesMatrixPDF,
  exportDuesRecapPDF,
  exportFinanceCSV,
  exportFinanceExcel,
  exportFinanceSummaryJPEG,
  exportMonthlyCashPDF,
  exportOfficialReceiptPDF,
} from '../services/exporters';
import {
  EditDuesStatusModal,
  MonthDuesDetailModal,
  NoteImageModal,
  PayDuesModal,
  ReceiptSuccessModal,
  TariffSettingModal,
  TransactionFormModal,
} from './FinanceModals';

interface FinanceViewProps {
  db: RTDatabase;
  currentMonth: string; // YYYY-MM
  onAddTransaction: (trx: FinanceTransaction) => void;
  onRequestDeleteTransaction: (trx: FinanceTransaction) => void;
  onPayKKDues: (
    resident: Resident,
    year: string,
    monthIndices: number[],
    paymentDate: string
  ) => FinanceTransaction;
  onUpdateKKDuesStatus: (resident: Resident, year: string, nextArrays: KKDuesArrays) => void;
  onUpdateIuranTariff: (nominal: number) => void;
  onNotify?: (msg: string, tone?: 'info' | 'ok' | 'warn') => void;
}

type FinanceMainSubtab = 'kas' | 'iuran';
type CashbookSubMode = 'harian' | 'bulanan' | 'tahunan';
type DuesSubMode = 'matriks' | 'rekap';

const YEAR_OPTIONS = ['2024', '2025', '2026', '2027', '2028'];

export const FinanceView: React.FC<FinanceViewProps> = ({
  db,
  currentMonth,
  onAddTransaction,
  onRequestDeleteTransaction,
  onPayKKDues,
  onUpdateKKDuesStatus,
  onUpdateIuranTariff,
  onNotify,
}) => {
  const defaultYear = currentMonth.slice(0, 4) || '2026';
  const defaultMonthNum = currentMonth.slice(5, 7) || '11';
  const defaultMonthIdx = Math.max(0, Math.min(11, parseInt(defaultMonthNum, 10) - 1));
  const currentYearNum = parseInt(defaultYear, 10) || 2026;

  // Global view states
  const [transparentMode, setTransparentMode] = useState(false);
  const [mainTab, setMainTab] = useState<FinanceMainSubtab>('kas');
  const [cashMode, setCashMode] = useState<CashbookSubMode>('harian');
  const [duesMode, setDuesMode] = useState<DuesSubMode>('matriks');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Mode 1A: Daily Transaction filters
  const [dailyFilterMode, setDailyFilterMode] = useState<DailyFilterMode>('MONTH');
  const [dailyYear, setDailyYear] = useState(defaultYear);
  const [dailyMonth, setDailyMonth] = useState(defaultMonthNum);
  const [dailyStartDate, setDailyStartDate] = useState(`${defaultYear}-${defaultMonthNum}-01`);
  const [dailyEndDate, setDailyEndDate] = useState(`${defaultYear}-${defaultMonthNum}-31`);
  const [dailyTipe, setDailyTipe] = useState<'ALL' | 'Pemasukan' | 'Pengeluaran'>('ALL');
  const [dailyKategori, setDailyKategori] = useState<string>('ALL');
  const [dailyQuery, setDailyQuery] = useState('');

  // Mode 1B: Monthly Cash Report selector
  const [monthlyYear, setMonthlyYear] = useState(defaultYear);
  const [monthlyIndex, setMonthlyIndex] = useState(defaultMonthIdx);

  // Mode 1C: Annual Cash Report selector
  const [annualYear, setAnnualYear] = useState(defaultYear);

  // Subtab 2: Kartu Iuran state
  const [duesYear, setDuesYear] = useState(defaultYear);
  const [duesStatusFilter, setDuesStatusFilter] = useState<DuesMatrixStatusFilter>('ALL');
  const [duesSortBy, setDuesSortBy] = useState<DuesMatrixSortBy>('blok');
  const [duesSortDir, setDuesSortDir] = useState<DuesMatrixSortDir>('asc');
  const [duesQuery, setDuesQuery] = useState('');

  // Modals
  const [showAddTrxModal, setShowAddTrxModal] = useState(false);
  const [receiptSuccess, setReceiptSuccess] = useState<{
    trx: FinanceTransaction;
    phone?: string;
  } | null>(null);
  const [notePreview, setNotePreview] = useState<{ src: string; title: string } | null>(null);
  const [payModalTarget, setPayModalTarget] = useState<{
    resident: Resident;
    arrays: KKDuesArrays;
  } | null>(null);
  const [editStatusTarget, setEditStatusTarget] = useState<{
    resident: Resident;
    arrays: KKDuesArrays;
  } | null>(null);
  const [showTariffModal, setShowTariffModal] = useState(false);
  const [recapDetailRow, setRecapDetailRow] = useState<MonthlyDuesRecapRow | null>(null);

  const nominalPerBulan = db.profile.nominalIuranDefault || 50000;

  // Data derivations
  const transactions = useMemo(() => getEffectiveFinanceTransactions(db), [db]);
  const overallSummary = useMemo(() => computeOverallCashSummary(transactions), [transactions]);

  const dailyFilterObj = useMemo(
    () => ({
      mode: dailyFilterMode,
      year: dailyYear,
      month: dailyMonth,
      startDate: dailyStartDate,
      endDate: dailyEndDate,
      tipe: dailyTipe,
      kategori: dailyKategori,
      query: dailyQuery,
    }),
    [
      dailyFilterMode,
      dailyYear,
      dailyMonth,
      dailyStartDate,
      dailyEndDate,
      dailyTipe,
      dailyKategori,
      dailyQuery,
    ]
  );

  const filteredDailyTransactions = useMemo(
    () => filterDailyTransactions(transactions, dailyFilterObj),
    [transactions, dailyFilterObj]
  );
  const dailyPeriodSummary = useMemo(
    () => computeOverallCashSummary(filteredDailyTransactions),
    [filteredDailyTransactions]
  );
  const dailyFilterTitle = useMemo(
    () => formatDailyFilterTitle(dailyFilterObj),
    [dailyFilterObj]
  );

  const monthlyCashReport = useMemo(
    () => computeMonthlyCashReport(transactions, monthlyYear, monthlyIndex),
    [transactions, monthlyYear, monthlyIndex]
  );

  const annualCashReport = useMemo(
    () => computeAnnualCashReport(transactions, annualYear),
    [transactions, annualYear]
  );

  // Active KK citizens for Subtab 2
  const activeKKList = useMemo(() => getActiveKKCitizens(db.residents), [db.residents]);

  const allEvaluatedKK = useMemo(
    () =>
      filterAndSortKKDues(
        activeKKList,
        duesYear,
        { statusFilter: 'ALL', sortBy: duesSortBy, sortDir: duesSortDir, query: '' },
        currentYearNum,
        defaultMonthIdx,
        db.payments
      ),
    [activeKKList, duesYear, duesSortBy, duesSortDir, currentYearNum, defaultMonthIdx, db.payments]
  );

  const filteredKKMatrix = useMemo(
    () =>
      filterAndSortKKDues(
        activeKKList,
        duesYear,
        {
          statusFilter: duesStatusFilter,
          sortBy: duesSortBy,
          sortDir: duesSortDir,
          query: duesQuery,
        },
        currentYearNum,
        defaultMonthIdx,
        db.payments
      ),
    [
      activeKKList,
      duesYear,
      duesStatusFilter,
      duesSortBy,
      duesSortDir,
      duesQuery,
      currentYearNum,
      defaultMonthIdx,
      db.payments,
    ]
  );

  const duesMatrixKpis = useMemo(() => {
    const totalKK = allEvaluatedKK.length;
    const fullYearPaid = allEvaluatedKK.filter((k) => k.isFullYearPaid).length;
    const paidToCurrent = allEvaluatedKK.filter((k) => k.isPaidUpToCurrentMonth).length;
    const arrearsCount = allEvaluatedKK.filter((k) => k.hasArrears).length;
    return { totalKK, fullYearPaid, paidToCurrent, arrearsCount };
  }, [allEvaluatedKK]);

  const duesRecap = useMemo(
    () => computeMonthlyDuesRecap(activeKKList, duesYear, nominalPerBulan, db.payments),
    [activeKKList, duesYear, nominalPerBulan, db.payments]
  );

  // Handlers
  const handleCopyTransparentWA = async () => {
    const text = buildTransparentCashWhatsAppText(db.profile, overallSummary, monthlyCashReport);
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.('Rekap Kas Transparan berhasil disalin ke clipboard (siap tempel ke WhatsApp).', 'ok');
    } catch {
      onNotify?.('Membuka WhatsApp dengan Rekap Kas Transparan.', 'info');
    }
  };

  const waShareTransparentUrl = useMemo(() => {
    const text = buildTransparentCashWhatsAppText(db.profile, overallSummary, monthlyCashReport);
    return buildWhatsAppUrl(db.profile.hpKetuaRT || db.profile.hpBendahara || '', text);
  }, [db.profile, overallSummary, monthlyCashReport]);

  const handleSaveNewTransaction = (trx: FinanceTransaction) => {
    onAddTransaction(trx);
    setShowAddTrxModal(false);
    const linked = trx.wargaId ? db.residents.find((r) => r.id === trx.wargaId) : undefined;
    setReceiptSuccess({ trx, phone: linked?.noHp });
  };

  const handleConfirmKKPay = (
    resident: Resident,
    year: string,
    monthIndices: number[],
    paymentDate: string
  ) => {
    const createdTrx = onPayKKDues(resident, year, monthIndices, paymentDate);
    setPayModalTarget(null);
    setReceiptSuccess({ trx: createdTrx, phone: resident.noHp });
  };

  const handleExportAction = async (kind: 'pdf' | 'excel' | 'csv' | 'jpeg' | 'wa') => {
    setExportMenuOpen(false);
    const rtNum = db.profile.nomorRT;

    if (kind === 'wa') {
      await handleCopyTransparentWA();
      return;
    }

    if (mainTab === 'kas') {
      if (cashMode === 'harian') {
        if (kind === 'pdf') {
          await exportDailyCashPDF(db.profile, filteredDailyTransactions, dailyFilterTitle);
          return;
        }
        const headers = ['Tanggal', 'No. Kwitansi', 'Tipe', 'Kategori', 'Uraian', 'Pembayar', 'Nominal'];
        const rows = filteredDailyTransactions.map((t) => [
          formatShortDateDDMMYYYY(t.tanggal),
          t.nomorKwitansi ?? '-',
          t.tipe,
          t.kategori,
          t.keterangan,
          t.namaPembayar ?? '-',
          t.tipe === 'Pemasukan' ? t.jumlah : -t.jumlah,
        ]);
        if (kind === 'csv') {
          exportFinanceCSV(`Buku_Kas_Harian_RT${rtNum}.csv`, headers, rows);
        } else if (kind === 'excel') {
          exportFinanceExcel(`Buku_Kas_Harian_RT${rtNum}.xls`, `Buku Kas Harian (${dailyFilterTitle})`, headers, rows);
        } else {
          await exportFinanceSummaryJPEG(
            db.profile,
            'BUKU TRANSAKSI HARIAN KAS RT',
            `Periode: ${dailyFilterTitle}`,
            [
              { label: 'Saldo Bersih Total', value: formatRupiah(overallSummary.netBalance), accent: '#38bdf8' },
              { label: 'Pemasukan Periode', value: `+${formatRupiah(dailyPeriodSummary.totalIncome)}`, accent: '#34d399' },
              { label: 'Pengeluaran Periode', value: `-${formatRupiah(dailyPeriodSummary.totalExpense)}`, accent: '#f87171' },
            ],
            rows.map((r) => [String(r[0]), String(r[3]), String(r[4]), formatRupiah(Number(r[6]))]),
            ['Tanggal', 'Kategori', 'Uraian', 'Nominal'],
            `Buku_Kas_Harian_RT${rtNum}.jpg`
          );
        }
        return;
      }

      if (cashMode === 'bulanan') {
        if (kind === 'pdf') {
          await exportMonthlyCashPDF(db.profile, monthlyCashReport);
          return;
        }
        const headers = ['No', 'Tanggal', 'No. Bukti', 'Kategori', 'Uraian', 'Debet', 'Kredit', 'Saldo Kas'];
        const rows: (string | number)[][] = [
          ['-', formatShortDateDDMMYYYY(monthlyCashReport.startDateISO), '-', 'SALDO AWAL', 'Saldo Awal Bulan', 0, 0, monthlyCashReport.initialBalance],
          ...monthlyCashReport.rows.map((r, i) => [
            i + 1,
            formatShortDateDDMMYYYY(r.transaction.tanggal),
            r.transaction.nomorKwitansi ?? '-',
            r.transaction.kategori,
            r.transaction.keterangan,
            r.debet,
            r.kredit,
            r.runningBalance,
          ]),
        ];
        if (kind === 'csv') {
          exportFinanceCSV(`Laporan_Kas_Bulanan_RT${rtNum}_${monthlyYear}-${monthlyCashReport.monthNum}.csv`, headers, rows);
        } else if (kind === 'excel') {
          exportFinanceExcel(
            `Laporan_Kas_Bulanan_RT${rtNum}_${monthlyYear}-${monthlyCashReport.monthNum}.xls`,
            `Laporan Kas Bulanan ${monthlyCashReport.monthName} ${monthlyYear}`,
            headers,
            rows
          );
        } else {
          await exportFinanceSummaryJPEG(
            db.profile,
            `LAPORAN KAS BULANAN (${monthlyCashReport.monthName.toUpperCase()} ${monthlyYear})`,
            `Rekap Debet, Kredit & Saldo Berjalan RT ${rtNum}`,
            [
              { label: 'Saldo Awal', value: formatRupiah(monthlyCashReport.initialBalance), accent: '#cbd5e1' },
              { label: 'Total Debet (+)', value: formatRupiah(monthlyCashReport.totalDebet), accent: '#34d399' },
              { label: 'Total Kredit (-)', value: formatRupiah(monthlyCashReport.totalKredit), accent: '#f87171' },
              { label: 'Saldo Akhir', value: formatRupiah(monthlyCashReport.endingBalance), accent: '#38bdf8' },
            ],
            monthlyCashReport.rows.map((r) => [
              formatShortDateDDMMYYYY(r.transaction.tanggal),
              r.transaction.kategori,
              r.transaction.keterangan,
              r.debet > 0 ? `+${formatRupiah(r.debet)}` : `-${formatRupiah(r.kredit)}`,
              formatRupiah(r.runningBalance),
            ]),
            ['Tanggal', 'Kategori', 'Uraian', 'Mutasi', 'Saldo'],
            `Laporan_Kas_${monthlyYear}-${monthlyCashReport.monthNum}.jpg`
          );
        }
        return;
      }

      // cashMode === 'tahunan'
      if (kind === 'pdf') {
        await exportAnnualCashPDF(db.profile, annualCashReport);
        return;
      }
      const headers = ['Bulan', 'Saldo Awal', 'Debet (+)', 'Kredit (-)', 'Surplus/Defisit', 'Saldo Akhir', 'Transaksi'];
      const rows = annualCashReport.months.map((m) => [
        m.monthName,
        m.initialBalance,
        m.totalDebet,
        m.totalKredit,
        m.netChange,
        m.endingBalance,
        m.transactionCount,
      ]);
      if (kind === 'csv') {
        exportFinanceCSV(`Laporan_Kas_Tahunan_RT${rtNum}_${annualYear}.csv`, headers, rows);
      } else if (kind === 'excel') {
        exportFinanceExcel(`Laporan_Kas_Tahunan_RT${rtNum}_${annualYear}.xls`, `Laporan Kas Tahunan ${annualYear}`, headers, rows);
      } else {
        await exportFinanceSummaryJPEG(
          db.profile,
          `LAPORAN KAS TAHUNAN ${annualYear}`,
          `Akumulasi 12 Bulan RT ${rtNum} / RW ${db.profile.nomorRW}`,
          [
            { label: 'Saldo Awal Tahun', value: formatRupiah(annualCashReport.initialYearBalance), accent: '#cbd5e1' },
            { label: 'Debet 1 Tahun', value: formatRupiah(annualCashReport.grandTotalDebet), accent: '#34d399' },
            { label: 'Kredit 1 Tahun', value: formatRupiah(annualCashReport.grandTotalKredit), accent: '#f87171' },
            { label: 'Saldo Akhir Tahun', value: formatRupiah(annualCashReport.finalBalance), accent: '#38bdf8' },
          ],
          annualCashReport.months.map((m) => [
            m.monthName,
            formatRupiah(m.totalDebet),
            formatRupiah(m.totalKredit),
            formatRupiah(m.endingBalance),
          ]),
          ['Bulan', 'Debet', 'Kredit', 'Saldo Akhir'],
          `Laporan_Kas_Tahunan_${annualYear}.jpg`
        );
      }
      return;
    }

    // Subtab 2: Kartu Iuran
    if (duesMode === 'matriks') {
      if (kind === 'pdf') {
        await exportDuesMatrixPDF(
          db.profile,
          filteredKKMatrix.map((x) => x.resident),
          duesYear,
          nominalPerBulan,
          db.payments
        );
        return;
      }
      const headers = ['No', 'Kepala Keluarga', 'Alamat/Blok', ...SHORT_MONTHS, 'Lunas', 'Wajib'];
      const rows = filteredKKMatrix.map((item, idx) => [
        idx + 1,
        item.resident.nama,
        getResidentBlockAddress(item.resident),
        ...Array.from({ length: 12 }, (_, m) =>
          item.arrays.bebas[m]
            ? 'BEBAS'
            : item.arrays.paid[m]
              ? formatDayMonthBadge(item.arrays.tanggal[m]) || 'LUNAS'
              : 'BELUM'
        ),
        item.paidCount,
        item.wajibCount,
      ]);
      if (kind === 'csv') {
        exportFinanceCSV(`Matriks_Iuran_RT${rtNum}_${duesYear}.csv`, headers, rows);
      } else if (kind === 'excel') {
        exportFinanceExcel(`Matriks_Iuran_RT${rtNum}_${duesYear}.xls`, `Matriks Kartu Iuran ${duesYear}`, headers, rows);
      }
      return;
    }

    // duesMode === 'rekap'
    if (kind === 'pdf') {
      await exportDuesRecapPDF(db.profile, duesRecap);
      return;
    }
    const headers = ['Bulan', 'Target KK', 'Lunas', 'Belum', 'Bebas', 'Diterima (Rp)', 'Tertunggak (Rp)', 'Realisasi (%)'];
    const rows = duesRecap.months.map((m) => [
      m.monthName,
      m.targetKk,
      m.paidCount,
      m.unpaidCount,
      m.exemptCount,
      m.diterima,
      m.belumDiterima,
      `${m.realisasiPercent}%`,
    ]);
    if (kind === 'csv') {
      exportFinanceCSV(`Rekap_Iuran_RT${rtNum}_${duesYear}.csv`, headers, rows);
    } else if (kind === 'excel') {
      exportFinanceExcel(`Rekap_Iuran_RT${rtNum}_${duesYear}.xls`, `Rekap Realisasi Iuran ${duesYear}`, headers, rows);
    }
  };

  const renderExportDropdown = (includeImageAndWa = true) => (
    <div className="relative" ref={exportMenuRef}>
      <button
        type="button"
        onClick={() => setExportMenuOpen((v) => !v)}
        className="btn-3d btn-3d-primary px-3.5 py-2 text-xs"
      >
        <FileDown className="h-3.5 w-3.5" />
        <span>Ekspor &amp; Cetak</span>
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {exportMenuOpen && (
        <div className="rt-dropbox-menu absolute right-0 z-40 mt-2 w-56 p-1.5">
          <button
            type="button"
            onClick={() => void handleExportAction('pdf')}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-sky-500/15 dark:text-slate-100"
          >
            <FileDown className="h-3.5 w-3.5 text-sky-500" />
            <span>Unduh PDF Resmi (Ber-Kop)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportAction('excel')}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-500/15 dark:text-slate-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            <span>Unduh Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportAction('csv')}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-500/15 dark:text-slate-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-500" />
            <span>Unduh CSV (.csv)</span>
          </button>
          {includeImageAndWa && (
            <>
              <button
                type="button"
                onClick={() => void handleExportAction('jpeg')}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-indigo-500/15 dark:text-slate-100"
              >
                <ImageIcon className="h-3.5 w-3.5 text-indigo-400" />
                <span>Simpan Gambar JPEG</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportAction('wa')}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-500/15 dark:text-slate-100"
              >
                <Copy className="h-3.5 w-3.5 text-emerald-500" />
                <span>Salin Ringkasan WhatsApp</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* =====================================================================
       * BANNER ATAS: JUDUL, MODE TRANSPARAN WARGA, WA & CATAT TRANSAKSI
       * =================================================================== */}
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 xl:flex-row xl:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-iuran.png')}
            alt="Ikon Keuangan & Buku Kas RT"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(245,158,11,0.34)]"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                Keuangan &amp; Buku Kas RT {db.profile.nomorRT}
              </h1>
              {transparentMode && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Eye className="h-3 w-3" />
                  Mode Transparan Warga
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {db.profile.namaLingkungan} · Pembukuan Debet/Kredit, Kartu Iuran 12 Bulan &amp; Kwitansi Resmi Ber-Kop RT
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTransparentMode((v) => !v)}
            className={`btn-3d px-3.5 py-2 text-xs ${
              transparentMode ? 'btn-3d-emerald' : 'btn-3d-surface'
            }`}
          >
            {transparentMode ? <Shield className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{transparentMode ? 'Mode Admin' : 'Mode Transparan Warga'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyTransparentWA()}
            className="btn-3d btn-3d-surface px-3.5 py-2 text-xs"
            title="Salin Rekap Kas Transparan untuk WhatsApp"
          >
            <Copy className="h-3.5 w-3.5 text-emerald-500" />
            <span>Salin ke WA</span>
          </button>

          <a
            href={waShareTransparentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-3d btn-3d-emerald px-3.5 py-2 text-xs"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Kirim WA</span>
          </a>

          {!transparentMode && (
            <button
              type="button"
              onClick={() => setShowAddTrxModal(true)}
              className="btn-3d btn-3d-primary px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Catat Transaksi / Kwitansi</span>
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
       * NAVIGASI 2 SUBTAB UTAMA: BUKU KAS UMUM vs KARTU IURAN BULANAN WARGA
       * =================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Submenu Keuangan">
          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'kas'}
            onClick={() => {
              setMainTab('kas');
              setExportMenuOpen(false);
            }}
            className={`btn-3d-tab px-4 py-2.5 text-xs ${
              mainTab === 'kas' ? 'btn-3d-tab-active' : ''
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Buku Kas Umum RT {db.profile.nomorRT}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'iuran'}
            onClick={() => {
              setMainTab('iuran');
              setExportMenuOpen(false);
            }}
            className={`btn-3d-tab px-4 py-2.5 text-xs ${
              mainTab === 'iuran' ? 'btn-3d-tab-active' : ''
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Kartu Iuran Bulanan Warga ({activeKKList.length} KK)</span>
          </button>
        </div>

        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          Saldo Kas Utama:{' '}
          <span className="font-mono text-sm font-extrabold text-sky-600 dark:text-sky-400">
            {formatRupiah(overallSummary.netBalance)}
          </span>
        </div>
      </div>

      {/* =====================================================================
       * SUBTAB 1: BUKU KAS UMUM RT
       * =================================================================== */}
      {mainTab === 'kas' && (
        <div className="space-y-4">
          {/* Sub-mode switcher: 1A Harian / 1B Bulanan / 1C Tahunan */}
          <div className="rt-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'harian', label: 'Buku Transaksi Harian' },
                  { id: 'bulanan', label: 'Laporan Kas Bulanan' },
                  { id: 'tahunan', label: 'Laporan Kas Tahunan (12 Bln)' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setCashMode(m.id);
                    setExportMenuOpen(false);
                  }}
                  className={`btn-3d-tab ${cashMode === m.id ? 'btn-3d-tab-active' : ''}`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {renderExportDropdown(true)}
          </div>

          {/* -----------------------------------------------------------------
           * MODE 1A: BUKU TRANSAKSI HARIAN
           * --------------------------------------------------------------- */}
          {cashMode === 'harian' && (
            <div className="space-y-4">
              {/* 3 Kartu KPI */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Saldo Bersih Total (All-Time)
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-sky-600 dark:text-sky-400">
                    {formatRupiah(overallSummary.netBalance)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Total {overallSummary.transactionCount} transaksi tercatat di IndexedDB
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Pemasukan Periode ({dailyFilterTitle})
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    + {formatRupiah(dailyPeriodSummary.totalIncome)}
                  </p>
                  <p
                    className={`mt-1 text-[11px] font-medium ${
                      dailyPeriodSummary.netBalance >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    Selisih periode: {formatRupiah(dailyPeriodSummary.netBalance)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Pengeluaran Periode ({dailyFilterTitle})
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                    - {formatRupiah(dailyPeriodSummary.totalExpense)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {filteredDailyTransactions.length} mutasi sesuai filter aktif
                  </p>
                </div>
              </div>

              {/* Panel Filter Harian */}
              <div className="rt-glass-panel space-y-3 rounded-2xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'MONTH', label: 'Per Bulan' },
                      { id: 'YEAR', label: 'Per Tahun' },
                      { id: 'RANGE', label: 'Rentang Kustom' },
                    ] as const
                  ).map((fm) => (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => setDailyFilterMode(fm.id)}
                      className={`btn-3d-tab ${dailyFilterMode === fm.id ? 'btn-3d-tab-active' : ''}`}
                    >
                      {fm.label}
                    </button>
                  ))}

                  {dailyFilterMode === 'MONTH' && (
                    <>
                      <select
                        aria-label="Pilih bulan harian"
                        value={dailyMonth}
                        onChange={(e) => setDailyMonth(e.target.value)}
                        className="rt-hud-input px-3 py-1.5 text-xs font-semibold"
                      >
                        {INDONESIAN_MONTHS.map((name, idx) => (
                          <option key={name} value={String(idx + 1).padStart(2, '0')}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Pilih tahun harian"
                        value={dailyYear}
                        onChange={(e) => setDailyYear(e.target.value)}
                        className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
                      >
                        {YEAR_OPTIONS.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </>
                  )}

                  {dailyFilterMode === 'YEAR' && (
                    <select
                      aria-label="Pilih tahun anggaran harian"
                      value={dailyYear}
                      onChange={(e) => setDailyYear(e.target.value)}
                      className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
                    >
                      {YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          Tahun {yr}
                        </option>
                      ))}
                    </select>
                  )}

                  {dailyFilterMode === 'RANGE' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="date"
                        aria-label="Tanggal awal kas harian"
                        value={dailyStartDate}
                        onChange={(e) => setDailyStartDate(e.target.value)}
                        className="rt-hud-input px-2.5 py-1.5 font-mono text-xs"
                      />
                      <span className="text-xs text-slate-500">s/d</span>
                      <input
                        type="date"
                        aria-label="Tanggal akhir kas harian"
                        value={dailyEndDate}
                        onChange={(e) => setDailyEndDate(e.target.value)}
                        className="rt-hud-input px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <select
                    aria-label="Filter tipe transaksi"
                    value={dailyTipe}
                    onChange={(e) =>
                      setDailyTipe(e.target.value as 'ALL' | 'Pemasukan' | 'Pengeluaran')
                    }
                    className="rt-hud-input px-3 py-2 text-xs font-semibold"
                  >
                    <option value="ALL">Semua Tipe (Masuk &amp; Keluar)</option>
                    <option value="Pemasukan">Pemasukan (Debet)</option>
                    <option value="Pengeluaran">Pengeluaran (Kredit)</option>
                  </select>

                  <select
                    aria-label="Filter kategori transaksi"
                    value={dailyKategori}
                    onChange={(e) => setDailyKategori(e.target.value)}
                    className="rt-hud-input px-3 py-2 text-xs font-semibold"
                  >
                    <option value="ALL">Semua Kategori Transaksi</option>
                    {ALL_FINANCE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={dailyQuery}
                      onChange={(e) => setDailyQuery(e.target.value)}
                      placeholder="Cari uraian, pembayar, no. kwitansi..."
                      className="rt-hud-input w-full py-2 pr-3 pl-8 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Tabel 8 Kolom Mutasi Harian */}
              <div className="rt-glass-panel overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="rt-matrix-table w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                        <th className="px-3.5 py-3">Tanggal</th>
                        <th className="px-3.5 py-3">No. Kwitansi</th>
                        <th className="px-3.5 py-3">Kategori</th>
                        <th className="px-3.5 py-3">Uraian / Keterangan</th>
                        <th className="px-3.5 py-3">Pembayar / Terkait</th>
                        <th className="px-3.5 py-3 text-right">Nominal (Rp)</th>
                        <th className="px-3.5 py-3 text-center">Bukti Nota</th>
                        <th className="px-3.5 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {filteredDailyTransactions.map((trx) => {
                        const isIncome = trx.tipe === 'Pemasukan';
                        const linkedRes = trx.wargaId
                          ? db.residents.find((r) => r.id === trx.wargaId)
                          : undefined;
                        const waUrl = buildWhatsAppUrl(
                          linkedRes?.noHp || db.profile.hpBendahara || '',
                          buildReceiptWhatsAppText(db.profile, trx)
                        );
                        return (
                          <tr
                            key={trx.id}
                            className="transition hover:bg-sky-500/5"
                          >
                            <td className="px-3.5 py-3 font-mono whitespace-nowrap text-slate-700 dark:text-slate-300">
                              {formatShortDateDDMMYYYY(trx.tanggal)}
                            </td>
                            <td className="px-3.5 py-3 font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                              {trx.nomorKwitansi ?? '-'}
                            </td>
                            <td className="px-3.5 py-3">
                              <span
                                className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                                  isIncome
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {trx.kategori}
                              </span>
                            </td>
                            <td className="px-3.5 py-3">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {trx.keterangan}
                              </p>
                              {trx.periodeIuran && (
                                <p className="text-[11px] text-sky-600 dark:text-sky-400">
                                  Periode: {trx.periodeIuran}
                                </p>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-slate-600 dark:text-slate-300">
                              {trx.namaPembayar || '-'}
                            </td>
                            <td
                              className={`px-3.5 py-3 text-right font-mono font-bold whitespace-nowrap ${
                                isIncome
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isIncome ? '+ ' : '- '}
                              {formatRupiah(trx.jumlah)}
                            </td>
                            <td className="px-3.5 py-3 text-center">
                              {trx.buktiFotoBukuKas ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNotePreview({
                                      src: trx.buktiFotoBukuKas!,
                                      title: trx.nomorKwitansi ?? trx.keterangan,
                                    })
                                  }
                                  className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                                >
                                  <ImageIcon className="h-3 w-3 text-sky-500" />
                                  <span>Lihat Foto</span>
                                </button>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void exportOfficialReceiptPDF(db.profile, trx)}
                                  title="Cetak Kwitansi PDF"
                                  aria-label={`Cetak kwitansi ${trx.nomorKwitansi ?? trx.keterangan}`}
                                  className="btn-3d-icon text-sky-600 dark:text-sky-400"
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                </button>
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Kirim Kwitansi via WhatsApp"
                                  aria-label={`Kirim WA ${trx.nomorKwitansi ?? trx.keterangan}`}
                                  className="btn-3d-icon text-emerald-600 dark:text-emerald-400"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                </a>
                                {!transparentMode && (
                                  <button
                                    type="button"
                                    onClick={() => onRequestDeleteTransaction(trx)}
                                    title="Hapus Transaksi (PIN)"
                                    aria-label={`Hapus transaksi ${trx.keterangan}`}
                                    className="btn-3d-icon text-rose-600 dark:text-rose-400"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredDailyTransactions.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                            Belum ada transaksi pada periode {dailyFilterTitle}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
           * MODE 1B: LAPORAN KAS BULANAN (SALDO AWAL + DEBET/KREDIT/SALDO)
           * --------------------------------------------------------------- */}
          {cashMode === 'bulanan' && (
            <div className="space-y-4">
              <div className="rt-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-sky-500" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Periode Laporan Bulanan:
                  </span>
                  <select
                    aria-label="Pilih bulan laporan kas"
                    value={monthlyIndex}
                    onChange={(e) => setMonthlyIndex(Number(e.target.value))}
                    className="rt-hud-input px-3 py-1.5 text-xs font-semibold"
                  >
                    {INDONESIAN_MONTHS.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Pilih tahun laporan kas"
                    value={monthlyYear}
                    onChange={(e) => setMonthlyYear(e.target.value)}
                    className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
                  >
                    {YEAR_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void exportMonthlyCashPDF(db.profile, monthlyCashReport)}
                  className="btn-3d btn-3d-primary px-4 py-2 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Unduh Laporan PDF Bulanan Resmi</span>
                </button>
              </div>

              {/* 4 Kartu KPI Bulanan */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Saldo Awal (01/{monthlyCashReport.monthNum}/{monthlyYear})
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                    {formatRupiah(monthlyCashReport.initialBalance)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total Debet (+)
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    + {formatRupiah(monthlyCashReport.totalDebet)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total Kredit (-)
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-rose-600 dark:text-rose-400">
                    - {formatRupiah(monthlyCashReport.totalKredit)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Saldo Akhir Bulan
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-sky-600 dark:text-sky-400">
                    {formatRupiah(monthlyCashReport.endingBalance)}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] font-semibold ${
                      monthlyCashReport.netChange >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {monthlyCashReport.netChange >= 0 ? 'Surplus' : 'Defisit'}:{' '}
                    {formatRupiah(Math.abs(monthlyCashReport.netChange))}
                  </p>
                </div>
              </div>

              {/* Tabel 8 Kolom Rekap Kas Bulanan */}
              <div className="rt-glass-panel overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="rt-matrix-table w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                        <th className="px-3 py-3 text-center">No</th>
                        <th className="px-3 py-3">Tanggal</th>
                        <th className="px-3 py-3">No. Bukti</th>
                        <th className="px-3 py-3">Kategori</th>
                        <th className="px-3 py-3">Uraian / Keterangan</th>
                        <th className="px-3 py-3 text-right">Pemasukan (Debet)</th>
                        <th className="px-3 py-3 text-right">Pengeluaran (Kredit)</th>
                        <th className="px-3 py-3 text-right">Saldo Kas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {/* Baris SALDO AWAL */}
                      <tr className="bg-sky-500/10 font-semibold">
                        <td className="px-3 py-3 text-center">-</td>
                        <td className="px-3 py-3 font-mono">
                          {formatShortDateDDMMYYYY(monthlyCashReport.startDateISO)}
                        </td>
                        <td className="px-3 py-3">-</td>
                        <td className="px-3 py-3 text-sky-700 dark:text-sky-300">[SALDO AWAL]</td>
                        <td className="px-3 py-3 text-slate-900 dark:text-white">
                          Saldo Kas Awal per 1 {monthlyCashReport.monthName} {monthlyYear}
                        </td>
                        <td className="px-3 py-3 text-right">-</td>
                        <td className="px-3 py-3 text-right">-</td>
                        <td className="px-3 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {formatRupiah(monthlyCashReport.initialBalance)}
                        </td>
                      </tr>

                      {monthlyCashReport.rows.map((row, idx) => (
                        <tr key={row.transaction.id} className="hover:bg-sky-500/5">
                          <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                            {formatShortDateDDMMYYYY(row.transaction.tanggal)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-sky-700 dark:text-sky-300">
                            {row.transaction.nomorKwitansi ?? '-'}
                          </td>
                          <td className="px-3 py-2.5 font-medium">{row.transaction.kategori}</td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {row.transaction.keterangan}
                            </p>
                            {row.transaction.namaPembayar && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {row.transaction.namaPembayar}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {row.debet > 0 ? formatRupiah(row.debet) : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                            {row.kredit > 0 ? formatRupiah(row.kredit) : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatRupiah(row.runningBalance)}
                          </td>
                        </tr>
                      ))}

                      {monthlyCashReport.rows.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">
                            Tidak ada mutasi kas pada {monthlyCashReport.monthName} {monthlyYear}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold dark:border-sky-500/30 dark:bg-slate-900/90">
                        <td colSpan={5} className="px-3 py-3 text-slate-900 dark:text-white">
                          TOTAL MUTASI &amp; SALDO AKHIR ({monthlyCashReport.monthName} {monthlyYear})
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(monthlyCashReport.totalDebet)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-rose-600 dark:text-rose-400">
                          {formatRupiah(monthlyCashReport.totalKredit)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sky-600 dark:text-sky-400">
                          {formatRupiah(monthlyCashReport.endingBalance)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Ringkasan Per Kategori Bulan Ini */}
              {(monthlyCashReport.incomeByCategory.length > 0 ||
                monthlyCashReport.expenseByCategory.length > 0) && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rt-glass-panel rounded-2xl p-4">
                    <h3 className="font-display text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Rekap Debet per Kategori ({monthlyCashReport.monthName})
                    </h3>
                    <div className="mt-2.5 space-y-1.5 text-xs">
                      {monthlyCashReport.incomeByCategory.map((c) => (
                        <div key={c.kategori} className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300">{c.kategori}</span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {formatRupiah(c.total)}
                          </span>
                        </div>
                      ))}
                      {monthlyCashReport.incomeByCategory.length === 0 && (
                        <p className="text-[11px] text-slate-500">Belum ada pemasukan bulan ini.</p>
                      )}
                    </div>
                  </div>
                  <div className="rt-glass-panel rounded-2xl p-4">
                    <h3 className="font-display text-xs font-bold text-rose-700 dark:text-rose-300">
                      Rekap Kredit per Kategori ({monthlyCashReport.monthName})
                    </h3>
                    <div className="mt-2.5 space-y-1.5 text-xs">
                      {monthlyCashReport.expenseByCategory.map((c) => (
                        <div key={c.kategori} className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300">{c.kategori}</span>
                          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                            {formatRupiah(c.total)}
                          </span>
                        </div>
                      ))}
                      {monthlyCashReport.expenseByCategory.length === 0 && (
                        <p className="text-[11px] text-slate-500">Belum ada pengeluaran bulan ini.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* -----------------------------------------------------------------
           * MODE 1C: LAPORAN KAS TAHUNAN (12 BULAN)
           * --------------------------------------------------------------- */}
          {cashMode === 'tahunan' && (
            <div className="space-y-4">
              <div className="rt-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-sky-500" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Tahun Anggaran:
                  </span>
                  <select
                    aria-label="Pilih tahun anggaran kas"
                    value={annualYear}
                    onChange={(e) => setAnnualYear(e.target.value)}
                    className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
                  >
                    {YEAR_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void exportAnnualCashPDF(db.profile, annualCashReport)}
                  className="btn-3d btn-3d-primary px-4 py-2 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Unduh PDF Tahunan ({annualYear})</span>
                </button>
              </div>

              {/* 4 Kartu KPI Tahunan */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Saldo Awal Tahun {annualYear}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                    {formatRupiah(annualCashReport.initialYearBalance)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total Debet 1 Tahun
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    + {formatRupiah(annualCashReport.grandTotalDebet)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total Kredit 1 Tahun
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-rose-600 dark:text-rose-400">
                    - {formatRupiah(annualCashReport.grandTotalKredit)}
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Saldo Akhir Tahun {annualYear}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-sky-600 dark:text-sky-400">
                    {formatRupiah(annualCashReport.finalBalance)}
                  </p>
                </div>
              </div>

              {/* Tabel 12 Bulan */}
              <div className="rt-glass-panel overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="rt-matrix-table w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                        <th className="px-3.5 py-3">Bulan</th>
                        <th className="px-3.5 py-3 text-right">Saldo Awal</th>
                        <th className="px-3.5 py-3 text-right">Debet (+)</th>
                        <th className="px-3.5 py-3 text-right">Kredit (-)</th>
                        <th className="px-3.5 py-3 text-right">Surplus / Defisit</th>
                        <th className="px-3.5 py-3 text-right">Saldo Akhir</th>
                        <th className="px-3.5 py-3 text-center">Trx</th>
                        <th className="px-3.5 py-3 text-right">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {annualCashReport.months.map((m) => (
                        <tr key={m.monthNum} className="hover:bg-sky-500/5">
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {m.monthName} {annualYear}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono">
                            {formatRupiah(m.initialBalance)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatRupiah(m.totalDebet)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                            {formatRupiah(m.totalKredit)}
                          </td>
                          <td
                            className={`px-3.5 py-2.5 text-right font-mono font-semibold ${
                              m.netChange >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {m.netChange >= 0 ? '+' : '-'}
                            {formatRupiah(Math.abs(m.netChange))}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                            {formatRupiah(m.endingBalance)}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-mono text-slate-500">
                            {m.transactionCount}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setMonthlyYear(annualYear);
                                setMonthlyIndex(m.monthIndex);
                                setCashMode('bulanan');
                              }}
                              className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                            >
                              <span>Rincian</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold dark:border-sky-500/30 dark:bg-slate-900/90">
                        <td className="px-3.5 py-3 text-slate-900 dark:text-white">
                          TOTAL TAHUN {annualYear}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono">
                          {formatRupiah(annualCashReport.initialYearBalance)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(annualCashReport.grandTotalDebet)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-rose-600 dark:text-rose-400">
                          {formatRupiah(annualCashReport.grandTotalKredit)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-sky-600 dark:text-sky-400">
                          {annualCashReport.grandNetGrowth >= 0 ? '+' : '-'}
                          {formatRupiah(Math.abs(annualCashReport.grandNetGrowth))}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-sky-600 dark:text-sky-400">
                          {formatRupiah(annualCashReport.finalBalance)}
                        </td>
                        <td className="px-3.5 py-3 text-center font-mono">
                          {annualCashReport.totalTransactions}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
       * SUBTAB 2: KARTU IURAN BULANAN WARGA (MATRIKS 12 BULAN & REKAPITULASI)
       * =================================================================== */}
      {mainTab === 'iuran' && (
        <div className="space-y-4">
          {/* Bilah Kontrol Atas Subtab 2 */}
          <div className="rt-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDuesMode('matriks');
                  setExportMenuOpen(false);
                }}
                className={`btn-3d-tab ${duesMode === 'matriks' ? 'btn-3d-tab-active' : ''}`}
              >
                Matriks Kartu Iuran 12 Bulan
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuesMode('rekap');
                  setExportMenuOpen(false);
                }}
                className={`btn-3d-tab ${duesMode === 'rekap' ? 'btn-3d-tab-active' : ''}`}
              >
                Rekapitulasi Bulanan / Tahunan
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                Tarif: {formatRupiah(nominalPerBulan)} / KK / Bln
              </span>
              {!transparentMode && (
                <button
                  type="button"
                  onClick={() => setShowTariffModal(true)}
                  className="btn-3d btn-3d-surface px-3 py-2 text-xs"
                >
                  <Settings2 className="h-3.5 w-3.5 text-sky-500" />
                  <span>Atur Tarif Iuran</span>
                </button>
              )}
              {renderExportDropdown(false)}
            </div>
          </div>

          {/* -----------------------------------------------------------------
           * MODE 2A: MATRIKS KARTU IURAN 12 BULAN PER KK (17 KOLOM)
           * --------------------------------------------------------------- */}
          {duesMode === 'matriks' && (
            <div className="space-y-4">
              {/* 4 Kartu KPI Iuran */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total KK Aktif Wajib Iuran
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                    {duesMatrixKpis.totalKK} KK
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Lunas 1 Tahun ({duesYear})
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {duesMatrixKpis.fullYearPaid} KK
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Lunas s/d Bulan Berjalan
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-sky-600 dark:text-sky-400">
                    {duesMatrixKpis.paidToCurrent} KK
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Ada Tunggakan
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                    {duesMatrixKpis.arrearsCount} KK
                  </p>
                </div>
              </div>

              {/* Panel Filter Matriks */}
              <div className="rt-glass-panel flex flex-wrap items-center gap-2.5 rounded-2xl p-4">
                <select
                  aria-label="Tahun buku kartu iuran"
                  value={duesYear}
                  onChange={(e) => setDuesYear(e.target.value)}
                  className="rt-hud-input px-3 py-2 font-mono text-xs font-semibold"
                >
                  {YEAR_OPTIONS.map((yr) => (
                    <option key={yr} value={yr}>
                      Tahun {yr}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter status pembayaran KK"
                  value={duesStatusFilter}
                  onChange={(e) => setDuesStatusFilter(e.target.value as DuesMatrixStatusFilter)}
                  className="rt-hud-input px-3 py-2 text-xs font-semibold"
                >
                  <option value="ALL">Semua Status KK</option>
                  <option value="LUNAS">Lunas 1 Tahun</option>
                  <option value="BELUM">Belum Lunas 1 Tahun</option>
                  <option value="TUNGGAKAN">Ada Tunggakan s/d Bulan Ini</option>
                </select>

                <select
                  aria-label="Urutkan daftar KK"
                  value={duesSortBy}
                  onChange={(e) => setDuesSortBy(e.target.value as DuesMatrixSortBy)}
                  className="rt-hud-input px-3 py-2 text-xs font-semibold"
                >
                  <option value="blok">Urut: Blok / No. Rumah</option>
                  <option value="nama">Urut: Nama Kepala Keluarga</option>
                </select>

                <button
                  type="button"
                  onClick={() => setDuesSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="btn-3d btn-3d-surface px-3 py-2 text-xs"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                  <span>{duesSortDir === 'asc' ? 'Naik (A–Z)' : 'Turun (Z–A)'}</span>
                </button>

                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={duesQuery}
                    onChange={(e) => setDuesQuery(e.target.value)}
                    placeholder="Cari nama KK, blok, No. KK..."
                    className="rt-hud-input w-full py-2 pr-3 pl-8 text-xs"
                  />
                </div>
              </div>

              {/* Tabel Matriks 17 Kolom */}
              <div className="rt-glass-panel overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="rt-matrix-table w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100/85 text-slate-600 dark:border-slate-800 dark:bg-slate-900/75 dark:text-slate-300">
                        <th className="px-2.5 py-3 text-center">No</th>
                        <th className="px-3 py-3">Kepala Keluarga</th>
                        <th className="px-3 py-3">Blok / Alamat</th>
                        {SHORT_MONTHS.map((m) => (
                          <th key={m} className="px-1.5 py-3 text-center">
                            {m}
                          </th>
                        ))}
                        <th className="px-2.5 py-3 text-center">Status Thn</th>
                        <th className="px-3 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {filteredKKMatrix.map((item, idx) => (
                        <tr key={item.resident.id} className="hover:bg-sky-500/5">
                          <td className="px-2.5 py-2.5 text-center font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold whitespace-nowrap text-slate-900 dark:text-white">
                              {item.resident.nama}
                            </p>
                            <p className="font-mono text-[10px] text-slate-500">
                              {item.resident.noKK}
                            </p>
                          </td>
                          <td className="max-w-[160px] truncate px-3 py-2.5 text-slate-600 dark:text-slate-300">
                            {getResidentBlockAddress(item.resident)}
                          </td>
                          {SHORT_MONTHS.map((mLabel, mIdx) => {
                            const isBebas = item.arrays.bebas[mIdx];
                            const isPaid = item.arrays.paid[mIdx];
                            const dateBadge = formatDayMonthBadge(item.arrays.tanggal[mIdx]);
                            const isArrearsCell =
                              !isBebas &&
                              !isPaid &&
                              (Number(duesYear) < currentYearNum ||
                                (Number(duesYear) === currentYearNum && mIdx <= defaultMonthIdx));

                            return (
                              <td key={mLabel} className="px-1 py-2 text-center">
                                {isBebas ? (
                                  <span
                                    title="Bebas Kewajiban (Warga baru/pindahan)"
                                    className="inline-block rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                                  >
                                    BBS
                                  </span>
                                ) : isPaid ? (
                                  <span
                                    title={`Lunas (${formatShortDateDDMMYYYY(item.arrays.tanggal[mIdx])})`}
                                    className="inline-flex flex-col items-center rounded-md border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300"
                                  >
                                    <Check className="h-2.5 w-2.5" />
                                    <span className="font-mono text-[8px]">{dateBadge || 'OK'}</span>
                                  </span>
                                ) : (
                                  <span
                                    title={isArrearsCell ? 'Tunggakan' : 'Belum jatuh tempo'}
                                    className={`inline-block rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                                      isArrearsCell
                                        ? 'border border-rose-500/35 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                        : 'border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500'
                                    }`}
                                  >
                                    —
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-block rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${
                                item.isFullYearPaid
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : item.hasArrears
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              }`}
                            >
                              {item.paidCount}/{item.wajibCount}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            {transparentMode ? (
                              <span className="text-[10px] text-slate-400">Hanya Lihat</span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={item.isFullYearPaid}
                                  onClick={() =>
                                    setPayModalTarget({
                                      resident: item.resident,
                                      arrays: item.arrays,
                                    })
                                  }
                                  className="btn-3d btn-3d-emerald px-2.5 py-1 text-[11px]"
                                >
                                  Bayar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditStatusTarget({
                                      resident: item.resident,
                                      arrays: item.arrays,
                                    })
                                  }
                                  title="Atur Status & Bebas Kewajiban"
                                  aria-label={`Ubah status iuran ${item.resident.nama}`}
                                  className="btn-3d-icon"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredKKMatrix.length === 0 && (
                        <tr>
                          <td colSpan={17} className="px-4 py-8 text-center text-xs text-slate-500">
                            Tidak ada Kepala Keluarga aktif yang cocok dengan filter pencarian.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    <strong className="text-emerald-600 dark:text-emerald-400">✓ dd/mm</strong> = Lunas &amp; tanggal bayar
                  </span>
                  <span>
                    <strong className="text-rose-600 dark:text-rose-400">—</strong> = Belum Bayar / Tunggakan
                  </span>
                  <span>
                    <strong className="text-slate-600 dark:text-slate-300">BBS</strong> = Bebas Kewajiban (tidak masuk tunggakan)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
           * MODE 2B: REKAPITULASI IURAN BULANAN & AKUMULASI TAHUNAN
           * --------------------------------------------------------------- */}
          {duesMode === 'rekap' && (
            <div className="space-y-4">
              {/* 4 Kartu KPI Realisasi */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Target Iuran Tahunan ({duesYear})
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                    {formatRupiah(duesRecap.grandTargetTahunan)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {duesRecap.grandTargetKkMonths} KK-Bulan wajib
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total Terkumpul
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatRupiah(duesRecap.grandTotalDiterima)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    {duesRecap.grandTotalPaidMonths} KK-Bulan lunas
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total Tertunggak / Belum
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-amber-600 dark:text-amber-400">
                    {formatRupiah(duesRecap.grandTotalBelumDiterima)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                    {duesRecap.grandTotalUnpaidMonths} KK-Bulan belum bayar
                  </p>
                </div>
                <div className="btn-3d-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Persentase Realisasi
                  </p>
                  <p
                    className={`mt-1 font-mono text-2xl font-extrabold ${
                      duesRecap.overallPercent >= 80
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : duesRecap.overallPercent >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {duesRecap.overallPercent}%
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Bebas kewajiban: {duesRecap.grandTotalExemptMonths} KK-Bln
                  </p>
                </div>
              </div>

              {/* Pemilih Tahun & Tombol Cetak Rekap */}
              <div className="rt-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-sky-500" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Tahun Rekapitulasi Iuran:
                  </span>
                  <select
                    aria-label="Tahun rekapitulasi iuran"
                    value={duesYear}
                    onChange={(e) => setDuesYear(e.target.value)}
                    className="rt-hud-input px-3 py-1.5 font-mono text-xs font-semibold"
                  >
                    {YEAR_OPTIONS.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void exportDuesRecapPDF(db.profile, duesRecap)}
                  className="btn-3d btn-3d-primary px-4 py-2 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Unduh PDF Rekap Iuran ({duesYear})</span>
                </button>
              </div>

              {/* Tabel Rekap 12 Bulan */}
              <div className="rt-glass-panel overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="rt-matrix-table w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100/80 text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
                        <th className="px-3.5 py-3">Bulan</th>
                        <th className="px-3 py-3 text-center">Target KK</th>
                        <th className="px-3 py-3 text-center">Lunas</th>
                        <th className="px-3 py-3 text-center">Belum</th>
                        <th className="px-3 py-3 text-center">Bebas</th>
                        <th className="px-3.5 py-3 text-right">Diterima (Rp)</th>
                        <th className="px-3.5 py-3 text-right">Tertunggak (Rp)</th>
                        <th className="px-3.5 py-3 text-center">Realisasi %</th>
                        <th className="px-3.5 py-3 text-right">Rincian KK</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {duesRecap.months.map((m) => {
                        const badgeCls =
                          m.realisasiPercent >= 80
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : m.realisasiPercent >= 50
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
                        return (
                          <tr key={m.monthNum} className="hover:bg-sky-500/5">
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                              {m.monthName} {duesYear}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono">{m.targetKk}</td>
                            <td className="px-3 py-2.5 text-center font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                              {m.paidCount}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-semibold text-amber-600 dark:text-amber-400">
                              {m.unpaidCount}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                              {m.exemptCount}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                              {formatRupiah(m.diterima)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                              {formatRupiah(m.belumDiterima)}
                            </td>
                            <td className="px-3.5 py-2.5 text-center">
                              <span
                                className={`inline-block rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold ${badgeCls}`}
                              >
                                {m.realisasiPercent}%
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setRecapDetailRow(m)}
                                className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                              >
                                Rincian KK
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold dark:border-sky-500/30 dark:bg-slate-900/90">
                        <td className="px-3.5 py-3 text-slate-900 dark:text-white">
                          AKUMULASI 12 BULAN
                        </td>
                        <td className="px-3 py-3 text-center font-mono">
                          {duesRecap.grandTargetKkMonths}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-emerald-600 dark:text-emerald-400">
                          {duesRecap.grandTotalPaidMonths}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-amber-600 dark:text-amber-400">
                          {duesRecap.grandTotalUnpaidMonths}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-slate-500">
                          {duesRecap.grandTotalExemptMonths}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(duesRecap.grandTotalDiterima)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono text-amber-600 dark:text-amber-400">
                          {formatRupiah(duesRecap.grandTotalBelumDiterima)}
                        </td>
                        <td className="px-3.5 py-3 text-center font-mono text-sky-600 dark:text-sky-400">
                          {duesRecap.overallPercent}%
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
       * MODALS (RENDERED VIA MODALPORTAL)
       * =================================================================== */}
      {showAddTrxModal && (
        <TransactionFormModal
          profile={db.profile}
          residents={db.residents}
          existingTransactions={transactions}
          onClose={() => setShowAddTrxModal(false)}
          onSave={handleSaveNewTransaction}
        />
      )}

      {receiptSuccess && (
        <ReceiptSuccessModal
          profile={db.profile}
          transaction={receiptSuccess.trx}
          phone={receiptSuccess.phone}
          onClose={() => setReceiptSuccess(null)}
        />
      )}

      {notePreview && (
        <NoteImageModal
          src={notePreview.src}
          title={notePreview.title}
          onClose={() => setNotePreview(null)}
        />
      )}

      {payModalTarget && (
        <PayDuesModal
          resident={payModalTarget.resident}
          year={duesYear}
          arrays={payModalTarget.arrays}
          nominalPerBulan={nominalPerBulan}
          onClose={() => setPayModalTarget(null)}
          onConfirmPay={handleConfirmKKPay}
        />
      )}

      {editStatusTarget && (
        <EditDuesStatusModal
          resident={editStatusTarget.resident}
          year={duesYear}
          arrays={editStatusTarget.arrays}
          onClose={() => setEditStatusTarget(null)}
          onSaveStatus={(res, yr, nextArr) => {
            onUpdateKKDuesStatus(res, yr, nextArr);
            setEditStatusTarget(null);
          }}
        />
      )}

      {showTariffModal && (
        <TariffSettingModal
          currentNominal={nominalPerBulan}
          onClose={() => setShowTariffModal(false)}
          onSave={(nominal) => {
            onUpdateIuranTariff(nominal);
            setShowTariffModal(false);
          }}
        />
      )}

      {recapDetailRow && (
        <MonthDuesDetailModal
          row={recapDetailRow}
          year={duesYear}
          onClose={() => setRecapDetailRow(null)}
        />
      )}
    </div>
  );
};
