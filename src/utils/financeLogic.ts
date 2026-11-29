import type {
  AnnualMonthSummary,
  FinanceTransaction,
  FinanceTransactionType,
  PaymentRecord,
  Resident,
  RTDatabase,
  RTProfileSettings,
} from '../types/rt';
import { formatRupiah } from './rtLogic';

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agt',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const INCOME_CATEGORIES = [
  'Iuran Warga',
  'Sumbangan / Donatur',
  'Kas Sosial / Kematian',
  'Dana RW / Kelurahan',
  'Swadaya Kegiatan',
  'Saldo Awal / Penyesuaian',
  'Lain-lain Pemasukan',
] as const;

export const EXPENSE_CATEGORIES = [
  'Kebersihan & Sampah',
  'Keamanan & Ronda',
  'Pemeliharaan Sarana / PJU',
  'Kegiatan Warga & Sosial',
  'Santunan / Duka Cita',
  'ATK & Administrasi RT',
  'Konsumsi Rapat & Kerja Bakti',
  'Lain-lain Pengeluaran',
] as const;

export const ALL_FINANCE_CATEGORIES = [
  ...INCOME_CATEGORIES,
  ...EXPENSE_CATEGORIES,
] as const;

export type DailyFilterMode = 'MONTH' | 'YEAR' | 'RANGE';

export interface DailyTransactionFilter {
  mode: DailyFilterMode;
  year: string; // YYYY
  month: string; // '01'..'12'
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  tipe: 'ALL' | FinanceTransactionType;
  kategori: string; // 'ALL' or exact category
  query: string;
}

export interface OverallCashSummary {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  transactionCount: number;
}

export interface MonthlyCashRow {
  transaction: FinanceTransaction;
  debet: number;
  kredit: number;
  runningBalance: number;
}

export interface MonthlyCashReport {
  year: string;
  monthIndex: number; // 0..11
  monthNum: string; // '01'..'12'
  monthName: string;
  startDateISO: string; // YYYY-MM-01
  initialBalance: number;
  rows: MonthlyCashRow[];
  totalDebet: number;
  totalKredit: number;
  netChange: number;
  endingBalance: number;
  incomeByCategory: { kategori: string; total: number }[];
  expenseByCategory: { kategori: string; total: number }[];
}

export interface AnnualCashReport {
  year: string;
  initialYearBalance: number;
  months: AnnualMonthSummary[];
  grandTotalDebet: number;
  grandTotalKredit: number;
  grandNetGrowth: number;
  finalBalance: number;
  totalTransactions: number;
}

export type DuesMatrixStatusFilter = 'ALL' | 'LUNAS' | 'BELUM' | 'TUNGGAKAN';
export type DuesMatrixSortBy = 'blok' | 'nama';
export type DuesMatrixSortDir = 'asc' | 'desc';

export interface KKDuesArrays {
  paid: boolean[];
  tanggal: (string | null)[];
  bebas: boolean[];
}

export interface KKAnnualDuesStatus {
  resident: Resident;
  arrays: KKDuesArrays;
  paidCount: number;
  bebasCount: number;
  wajibCount: number;
  unpaidCount: number;
  arrearsCount: number;
  hasArrears: boolean;
  isFullYearPaid: boolean;
  isPaidUpToCurrentMonth: boolean;
}

export interface MonthlyDuesRecapRow {
  monthIndex: number;
  monthNum: string;
  monthName: string;
  paidCount: number;
  unpaidCount: number;
  exemptCount: number;
  targetKk: number;
  targetKas: number;
  diterima: number;
  belumDiterima: number;
  realisasiPercent: number;
  paidResidents: { resident: Resident; tanggalBayar: string | null }[];
  unpaidResidents: Resident[];
  exemptResidents: Resident[];
}

export interface AnnualDuesRecap {
  year: string;
  nominalPerBulan: number;
  months: MonthlyDuesRecapRow[];
  grandTargetKkMonths: number;
  grandTotalPaidMonths: number;
  grandTotalUnpaidMonths: number;
  grandTotalExemptMonths: number;
  grandTargetTahunan: number;
  grandTotalDiterima: number;
  grandTotalBelumDiterima: number;
  overallPercent: number;
}

export function formatShortDateDDMMYYYY(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDayMonthBadge(dateValue?: string | null): string {
  if (!dateValue) return '';
  if (/^\d{2}\/\d{2}$/.test(dateValue)) return dateValue;
  const clean = dateValue.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return dateValue;
}

export function generateReceiptNumber(
  nomorRT: string,
  dateISO: string,
  existing: FinanceTransaction[]
): string {
  const cleanRT = (nomorRT || '01').replace(/\D/g, '').padStart(2, '0');
  const yr = (dateISO || new Date().toISOString().slice(0, 10)).slice(0, 4);
  const mo = (dateISO || new Date().toISOString().slice(0, 10)).slice(5, 7);
  const prefix = `KW-RT${cleanRT}/${yr}/${mo}/`;
  let maxSeq = 0;
  for (const t of existing) {
    if (t.nomorKwitansi && t.nomorKwitansi.startsWith(prefix)) {
      const num = parseInt(t.nomorKwitansi.slice(prefix.length), 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(3, '0');
  return `${prefix}${nextSeq}`;
}

export function formatPaidMonthsLabel(monthIndices: number[], year: string): string {
  const sorted = [...new Set(monthIndices)]
    .filter((i) => i >= 0 && i <= 11)
    .sort((a, b) => a - b);
  if (sorted.length === 12) {
    return `Tahun ${year} (Lunas 12 Bulan)`;
  }
  return `${sorted.map((i) => SHORT_MONTHS[i]).join(', ')} ${year}`;
}

/**
 * Mengambil seluruh transaksi buku kas, termasuk fallback migrasi aman dari legacy db.payments
 * bila database lama belum memiliki array financeTransactions.
 */
export function getEffectiveFinanceTransactions(db: RTDatabase): FinanceTransaction[] {
  if (Array.isArray(db.financeTransactions) && db.financeTransactions.length > 0) {
    return db.financeTransactions;
  }
  const cleanRT = (db.profile.nomorRT || '01').replace(/\D/g, '').padStart(2, '0');
  return db.payments
    .filter((p) => p.status === 'Lunas')
    .map((p, idx) => {
      const tgl = p.tanggalBayar || `${p.bulan}-05`;
      const yr = tgl.slice(0, 4);
      const mo = tgl.slice(5, 7);
      const mIdx = Math.max(0, Math.min(11, parseInt(p.bulan.slice(5, 7), 10) - 1));
      return {
        id: `trx-legacy-${p.id}`,
        tanggal: tgl,
        tipe: 'Pemasukan' as const,
        kategori: 'Iuran Warga',
        jumlah: p.nominal,
        keterangan: `${p.jenisIuran} (${SHORT_MONTHS[mIdx]} ${p.bulan.slice(0, 4)})`,
        namaPembayar: p.namaKepalaKeluarga,
        periodeIuran: `${SHORT_MONTHS[mIdx]} ${p.bulan.slice(0, 4)}`,
        nomorKwitansi: `KW-RT${cleanRT}/${yr}/${mo}/${String(idx + 1).padStart(3, '0')}`,
        createdAt: `${tgl}T08:00:00.000Z`,
      };
    });
}

export function computeOverallCashSummary(
  transactions: FinanceTransaction[]
): OverallCashSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  for (const t of transactions) {
    const val = Number(t.jumlah) || 0;
    if (t.tipe === 'Pemasukan') totalIncome += val;
    else totalExpense += val;
  }
  return {
    totalIncome,
    totalExpense,
    netBalance: totalIncome - totalExpense,
    transactionCount: transactions.length,
  };
}

export function filterDailyTransactions(
  transactions: FinanceTransaction[],
  filter: DailyTransactionFilter
): FinanceTransaction[] {
  const q = filter.query.trim().toLowerCase();

  return transactions
    .filter((t) => {
      const dateStr = (t.tanggal || '').slice(0, 10);
      const tYear = dateStr.slice(0, 4);
      const tMonth = dateStr.slice(5, 7);

      if (filter.mode === 'MONTH') {
        if (tYear !== filter.year || tMonth !== filter.month) return false;
      } else if (filter.mode === 'YEAR') {
        if (tYear !== filter.year) return false;
      } else {
        if (filter.startDate && dateStr < filter.startDate) return false;
        if (filter.endDate && dateStr > filter.endDate) return false;
      }

      if (filter.tipe !== 'ALL' && t.tipe !== filter.tipe) return false;
      if (filter.kategori !== 'ALL' && t.kategori !== filter.kategori) return false;

      if (q) {
        const hay = `${t.keterangan} ${t.namaPembayar ?? ''} ${t.nomorKwitansi ?? ''} ${t.kategori} ${t.periodeIuran ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      // Harian: terbaru di atas
      if (b.tanggal !== a.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
}

export function formatDailyFilterTitle(filter: DailyTransactionFilter): string {
  if (filter.mode === 'MONTH') {
    const mIdx = Math.max(0, Math.min(11, parseInt(filter.month, 10) - 1));
    return `Bulan ${INDONESIAN_MONTHS[mIdx]} ${filter.year}`;
  }
  if (filter.mode === 'YEAR') {
    return `Tahun Anggaran ${filter.year}`;
  }
  return `${formatShortDateDDMMYYYY(filter.startDate)} s/d ${formatShortDateDDMMYYYY(filter.endDate)}`;
}

/**
 * BAB 3.1.C — Laporan Kas Bulanan (Saldo Awal, Debet, Kredit, Saldo Berjalan, Rekap Kategori)
 */
export function computeMonthlyCashReport(
  transactions: FinanceTransaction[],
  year: string,
  monthIndex: number
): MonthlyCashReport {
  const safeMonthIdx = Math.max(0, Math.min(11, monthIndex));
  const monthNum = String(safeMonthIdx + 1).padStart(2, '0');
  const prefix = `${year}-${monthNum}`;
  const startDateISO = `${prefix}-01`;

  let initialBalance = 0;
  const inMonth: FinanceTransaction[] = [];

  for (const t of transactions) {
    const tDate = (t.tanggal || '').slice(0, 10);
    const amount = Number(t.jumlah) || 0;
    if (tDate < startDateISO) {
      if (t.tipe === 'Pemasukan') initialBalance += amount;
      else initialBalance -= amount;
    } else if (tDate.startsWith(prefix)) {
      inMonth.push(t);
    }
  }

  // Urutkan kronologis (tanggal terlama ke terbaru)
  inMonth.sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  let runningBalance = initialBalance;
  let totalDebet = 0;
  let totalKredit = 0;
  const incomeMap = new Map<string, number>();
  const expenseMap = new Map<string, number>();

  const rows: MonthlyCashRow[] = inMonth.map((t) => {
    const amount = Number(t.jumlah) || 0;
    const debet = t.tipe === 'Pemasukan' ? amount : 0;
    const kredit = t.tipe === 'Pengeluaran' ? amount : 0;
    totalDebet += debet;
    totalKredit += kredit;
    runningBalance += debet - kredit;

    if (debet > 0) {
      incomeMap.set(t.kategori, (incomeMap.get(t.kategori) ?? 0) + debet);
    }
    if (kredit > 0) {
      expenseMap.set(t.kategori, (expenseMap.get(t.kategori) ?? 0) + kredit);
    }

    return {
      transaction: t,
      debet,
      kredit,
      runningBalance,
    };
  });

  const netChange = totalDebet - totalKredit;
  const endingBalance = initialBalance + netChange;

  return {
    year,
    monthIndex: safeMonthIdx,
    monthNum,
    monthName: INDONESIAN_MONTHS[safeMonthIdx],
    startDateISO,
    initialBalance,
    rows,
    totalDebet,
    totalKredit,
    netChange,
    endingBalance,
    incomeByCategory: Array.from(incomeMap.entries())
      .map(([kategori, total]) => ({ kategori, total }))
      .sort((a, b) => b.total - a.total),
    expenseByCategory: Array.from(expenseMap.entries())
      .map(([kategori, total]) => ({ kategori, total }))
      .sort((a, b) => b.total - a.total),
  };
}

/**
 * BAB 3.1.D — Laporan Kas Tahunan 12 Bulan
 */
export function computeAnnualCashReport(
  transactions: FinanceTransaction[],
  year: string
): AnnualCashReport {
  const yearStart = `${year}-01-01`;
  let initialYearBalance = 0;

  const monthlyBuckets: { debet: number; kredit: number; count: number }[] = Array.from(
    { length: 12 },
    () => ({ debet: 0, kredit: 0, count: 0 })
  );

  for (const t of transactions) {
    const tDate = (t.tanggal || '').slice(0, 10);
    const amount = Number(t.jumlah) || 0;
    if (tDate < yearStart) {
      if (t.tipe === 'Pemasukan') initialYearBalance += amount;
      else initialYearBalance -= amount;
    } else if (tDate.startsWith(`${year}-`)) {
      const mIdx = parseInt(tDate.slice(5, 7), 10) - 1;
      if (mIdx >= 0 && mIdx <= 11) {
        if (t.tipe === 'Pemasukan') monthlyBuckets[mIdx].debet += amount;
        else monthlyBuckets[mIdx].kredit += amount;
        monthlyBuckets[mIdx].count += 1;
      }
    }
  }

  let runningBalance = initialYearBalance;
  let grandTotalDebet = 0;
  let grandTotalKredit = 0;
  let totalTransactions = 0;

  const months: AnnualMonthSummary[] = monthlyBuckets.map((bucket, mIdx) => {
    const startBal = runningBalance;
    const net = bucket.debet - bucket.kredit;
    runningBalance += net;
    grandTotalDebet += bucket.debet;
    grandTotalKredit += bucket.kredit;
    totalTransactions += bucket.count;

    return {
      monthIndex: mIdx,
      monthNum: String(mIdx + 1).padStart(2, '0'),
      monthName: INDONESIAN_MONTHS[mIdx],
      initialBalance: startBal,
      totalDebet: bucket.debet,
      totalKredit: bucket.kredit,
      netChange: net,
      endingBalance: runningBalance,
      transactionCount: bucket.count,
    };
  });

  const grandNetGrowth = grandTotalDebet - grandTotalKredit;

  return {
    year,
    initialYearBalance,
    months,
    grandTotalDebet,
    grandTotalKredit,
    grandNetGrowth,
    finalBalance: runningBalance,
    totalTransactions,
  };
}

/**
 * BAB 3.2.A — Kriteria Wajib Iuran (Kepala Keluarga Aktif, tidak keluar)
 */
export function getActiveKKCitizens(residents: Resident[]): Resident[] {
  return residents.filter(
    (r) =>
      r.hubunganKeluarga === 'Kepala Keluarga' &&
      r.statusWarga !== 'Mutasi Keluar' &&
      !r.tanggalKeluar
  );
}

/**
 * Normalisasi 12 bulan untuk 1 KK + enforce aturan Bebas Kewajiban (paid=false, tanggal=null)
 * serta fallback membaca legacy PaymentRecord jika iuranTahunan belum ada.
 */
export function getKKIuranArrays(
  resident: Resident,
  year: string,
  legacyPayments?: PaymentRecord[]
): KKDuesArrays {
  const rawBebas = resident.iuranBebasKewajiban?.[year];
  const rawPaid = resident.iuranTahunan?.[year];
  const rawTanggal = resident.iuranTahunanTanggal?.[year];

  const bebas: boolean[] = Array.from({ length: 12 }, (_, i) => Boolean(rawBebas?.[i]));
  const paid: boolean[] = Array.from({ length: 12 }, (_, i) => Boolean(rawPaid?.[i]));
  const tanggal: (string | null)[] = Array.from({ length: 12 }, (_, i) => rawTanggal?.[i] ?? null);

  // Bridge legacy paid payments if iuranTahunan for this year wasn't explicitly set
  if (!rawPaid && legacyPayments && legacyPayments.length > 0) {
    for (const p of legacyPayments) {
      if (p.noKK === resident.noKK && p.status === 'Lunas' && p.bulan.startsWith(`${year}-`)) {
        const mIdx = parseInt(p.bulan.slice(5, 7), 10) - 1;
        if (mIdx >= 0 && mIdx <= 11) {
          paid[mIdx] = true;
          tanggal[mIdx] = p.tanggalBayar ?? `${p.bulan}-05`;
        }
      }
    }
  }

  // Aturan wajib: Jika bebas = true, paid WAJIB false dan tanggal = null
  for (let i = 0; i < 12; i++) {
    if (bebas[i]) {
      paid[i] = false;
      tanggal[i] = null;
    } else if (!paid[i]) {
      tanggal[i] = null;
    }
  }

  return { paid, tanggal, bebas };
}

export function normalizeKKDuesMutation(
  paidInput: boolean[],
  tanggalInput: (string | null)[],
  bebasInput: boolean[]
): KKDuesArrays {
  const bebas = Array.from({ length: 12 }, (_, i) => Boolean(bebasInput[i]));
  const paid = Array.from({ length: 12 }, (_, i) => (bebas[i] ? false : Boolean(paidInput[i])));
  const tanggal = Array.from({ length: 12 }, (_, i) =>
    bebas[i] || !paid[i] ? null : tanggalInput[i] ?? new Date().toISOString().slice(0, 10)
  );
  return { paid, tanggal, bebas };
}

export function computeKKAnnualDuesStatus(
  resident: Resident,
  year: string,
  currentYear: number,
  currentMonthIdx: number,
  legacyPayments?: PaymentRecord[]
): KKAnnualDuesStatus {
  const arrays = getKKIuranArrays(resident, year, legacyPayments);
  let paidCount = 0;
  let bebasCount = 0;
  let arrearsCount = 0;

  const yearNum = parseInt(year, 10) || currentYear;
  const maxArrearsMonthIdx =
    yearNum < currentYear ? 11 : yearNum > currentYear ? -1 : currentMonthIdx;

  for (let i = 0; i < 12; i++) {
    if (arrays.bebas[i]) {
      bebasCount++;
    } else if (arrays.paid[i]) {
      paidCount++;
    } else if (i <= maxArrearsMonthIdx) {
      arrearsCount++;
    }
  }

  const wajibCount = Math.max(0, 12 - bebasCount);
  const unpaidCount = Math.max(0, wajibCount - paidCount);
  const isFullYearPaid = paidCount >= wajibCount;
  const hasArrears = arrearsCount > 0;
  const isPaidUpToCurrentMonth = !hasArrears;

  return {
    resident,
    arrays,
    paidCount,
    bebasCount,
    wajibCount,
    unpaidCount,
    arrearsCount,
    hasArrears,
    isFullYearPaid,
    isPaidUpToCurrentMonth,
  };
}

export function getResidentBlockAddress(resident: Resident): string {
  return resident.domisiliBerbeda && resident.alamatDomisili
    ? resident.alamatDomisili
    : resident.alamatKtp || '-';
}

export function filterAndSortKKDues(
  kkList: Resident[],
  year: string,
  options: {
    statusFilter: DuesMatrixStatusFilter;
    sortBy: DuesMatrixSortBy;
    sortDir: DuesMatrixSortDir;
    query: string;
  },
  currentYear: number,
  currentMonthIdx: number,
  legacyPayments?: PaymentRecord[]
): KKAnnualDuesStatus[] {
  const q = options.query.trim().toLowerCase();

  const evaluated = kkList
    .map((r) => computeKKAnnualDuesStatus(r, year, currentYear, currentMonthIdx, legacyPayments))
    .filter((item) => {
      if (options.statusFilter === 'LUNAS' && !item.isFullYearPaid) return false;
      if (options.statusFilter === 'BELUM' && item.isFullYearPaid) return false;
      if (options.statusFilter === 'TUNGGAKAN' && !item.hasArrears) return false;

      if (q) {
        const hay = `${item.resident.nama} ${item.resident.noKK} ${getResidentBlockAddress(item.resident)} ${item.resident.noHp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const dir = options.sortDir === 'asc' ? 1 : -1;
  evaluated.sort((a, b) => {
    const addrA = getResidentBlockAddress(a.resident);
    const addrB = getResidentBlockAddress(b.resident);
    if (options.sortBy === 'blok') {
      const cmp = addrA.localeCompare(addrB, 'id-ID', { numeric: true, sensitivity: 'base' });
      if (cmp !== 0) return cmp * dir;
      return a.resident.nama.localeCompare(b.resident.nama, 'id-ID') * dir;
    }
    const cmp = a.resident.nama.localeCompare(b.resident.nama, 'id-ID', { sensitivity: 'base' });
    if (cmp !== 0) return cmp * dir;
    return addrA.localeCompare(addrB, 'id-ID', { numeric: true, sensitivity: 'base' }) * dir;
  });

  return evaluated;
}

/**
 * BAB 3.2.E — Rumus Rekapitulasi Iuran Bulanan & Akumulasi Tahunan
 */
export function computeMonthlyDuesRecap(
  kkList: Resident[],
  year: string,
  nominalPerBulan: number,
  legacyPayments?: PaymentRecord[]
): AnnualDuesRecap {
  const safeNominal = Math.max(0, Math.round(nominalPerBulan || 50000));
  const arraysByKK = kkList.map((r) => ({
    resident: r,
    arrays: getKKIuranArrays(r, year, legacyPayments),
  }));

  let grandTargetKkMonths = 0;
  let grandTotalPaidMonths = 0;
  let grandTotalUnpaidMonths = 0;
  let grandTotalExemptMonths = 0;
  let grandTargetTahunan = 0;
  let grandTotalDiterima = 0;
  let grandTotalBelumDiterima = 0;

  const months: MonthlyDuesRecapRow[] = INDONESIAN_MONTHS.map((monthName, mIdx) => {
    const paidResidents: { resident: Resident; tanggalBayar: string | null }[] = [];
    const unpaidResidents: Resident[] = [];
    const exemptResidents: Resident[] = [];

    for (const item of arraysByKK) {
      if (item.arrays.bebas[mIdx]) {
        exemptResidents.push(item.resident);
      } else if (item.arrays.paid[mIdx]) {
        paidResidents.push({
          resident: item.resident,
          tanggalBayar: item.arrays.tanggal[mIdx],
        });
      } else {
        unpaidResidents.push(item.resident);
      }
    }

    const paidCount = paidResidents.length;
    const unpaidCount = unpaidResidents.length;
    const exemptCount = exemptResidents.length;
    const targetKk = paidCount + unpaidCount;
    const targetKas = targetKk * safeNominal;
    const diterima = paidCount * safeNominal;
    const belumDiterima = unpaidCount * safeNominal;
    const realisasiPercent = targetKk > 0 ? Math.round((paidCount / targetKk) * 100) : 100;

    grandTargetKkMonths += targetKk;
    grandTotalPaidMonths += paidCount;
    grandTotalUnpaidMonths += unpaidCount;
    grandTotalExemptMonths += exemptCount;
    grandTargetTahunan += targetKas;
    grandTotalDiterima += diterima;
    grandTotalBelumDiterima += belumDiterima;

    return {
      monthIndex: mIdx,
      monthNum: String(mIdx + 1).padStart(2, '0'),
      monthName,
      paidCount,
      unpaidCount,
      exemptCount,
      targetKk,
      targetKas,
      diterima,
      belumDiterima,
      realisasiPercent,
      paidResidents,
      unpaidResidents,
      exemptResidents,
    };
  });

  const overallPercent =
    grandTargetTahunan > 0
      ? Math.round((grandTotalDiterima / grandTargetTahunan) * 100)
      : 100;

  return {
    year,
    nominalPerBulan: safeNominal,
    months,
    grandTargetKkMonths,
    grandTotalPaidMonths,
    grandTotalUnpaidMonths,
    grandTotalExemptMonths,
    grandTargetTahunan,
    grandTotalDiterima,
    grandTotalBelumDiterima,
    overallPercent,
  };
}

export function buildTransparentCashWhatsAppText(
  profile: RTProfileSettings,
  overall: OverallCashSummary,
  monthlyReport: MonthlyCashReport
): string {
  const surplusSign = monthlyReport.netChange >= 0 ? '+' : '-';
  const lines = [
    `*LAPORAN TRANSPARANSI KAS RT ${profile.nomorRT} / RW ${profile.nomorRW}*`,
    `${profile.namaLingkungan}`,
    `Periode: *${monthlyReport.monthName} ${monthlyReport.year}*`,
    ``,
    `• Saldo Awal (01/${monthlyReport.monthNum}/${monthlyReport.year}): ${formatRupiah(monthlyReport.initialBalance)}`,
    `• Total Pemasukan (Debet): +${formatRupiah(monthlyReport.totalDebet)}`,
    `• Total Pengeluaran (Kredit): -${formatRupiah(monthlyReport.totalKredit)}`,
    `• Surplus / Defisit Bulan Ini: ${surplusSign}${formatRupiah(Math.abs(monthlyReport.netChange))}`,
    `• *Saldo Akhir Bulan*: *${formatRupiah(monthlyReport.endingBalance)}*`,
    ``,
    `Total Saldo Kas RT Keseluruhan: *${formatRupiah(overall.netBalance)}*`,
    `Bendahara: ${profile.namaBendahara} | Ketua RT: ${profile.namaKetuaRT}`,
    `_Dilaporkan transparan melalui RT Digital_`,
  ];
  return lines.join('\n');
}

export function buildReceiptWhatsAppText(
  profile: RTProfileSettings,
  trx: FinanceTransaction
): string {
  const lines = [
    `*KWITANSI RESMI KAS RT ${profile.nomorRT} / RW ${profile.nomorRW}*`,
    `${profile.namaLingkungan}`,
    ``,
    `• No. Kwitansi : ${trx.nomorKwitansi ?? '-'}`,
    `• Tanggal      : ${formatShortDateDDMMYYYY(trx.tanggal)}`,
    `• Tipe         : ${trx.tipe} (${trx.kategori})`,
    `• Pembayar     : ${trx.namaPembayar ?? '-'}`,
    ...(trx.periodeIuran ? [`• Periode Iuran: ${trx.periodeIuran}`] : []),
    `• Uraian       : ${trx.keterangan}`,
    `• *Nominal*    : *${formatRupiah(trx.jumlah)}*`,
    ``,
    `Terima kasih atas partisipasi warga.`,
    `Bendahara RT ${profile.nomorRT} (${profile.namaBendahara})`,
  ];
  return lines.join('\n');
}
