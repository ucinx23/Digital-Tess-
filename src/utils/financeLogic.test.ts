import test from 'node:test';
import assert from 'node:assert/strict';
import type { FinanceTransaction, Resident } from '../types/rt';
import {
  computeAnnualCashReport,
  computeKKAnnualDuesStatus,
  computeMonthlyCashReport,
  computeMonthlyDuesRecap,
  computeOverallCashSummary,
  filterAndSortKKDues,
  filterDailyTransactions,
  formatPaidMonthsLabel,
  generateReceiptNumber,
  getKKIuranArrays,
  normalizeKKDuesMutation,
} from './financeLogic';

const sampleTrx: FinanceTransaction[] = [
  {
    id: 't1',
    tanggal: '2025-12-20',
    tipe: 'Pemasukan',
    kategori: 'Saldo Awal / Penyesuaian',
    jumlah: 1000000,
    keterangan: 'Saldo kas akhir tahun 2025',
    nomorKwitansi: 'KW-RT04/2025/12/001',
    createdAt: '2025-12-20T08:00:00Z',
  },
  {
    id: 't2',
    tanggal: '2026-01-05',
    tipe: 'Pemasukan',
    kategori: 'Iuran Warga',
    jumlah: 300000,
    keterangan: 'Iuran Januari 2026',
    namaPembayar: 'Ahmad Fauzi (Blok A No. 04)',
    nomorKwitansi: 'KW-RT04/2026/01/001',
    createdAt: '2026-01-05T09:00:00Z',
  },
  {
    id: 't3',
    tanggal: '2026-01-18',
    tipe: 'Pengeluaran',
    kategori: 'Kebersihan & Sampah',
    jumlah: 150000,
    keterangan: 'Retribusi sampah Januari',
    nomorKwitansi: 'NOTA-01',
    createdAt: '2026-01-18T10:00:00Z',
  },
  {
    id: 't4',
    tanggal: '2026-03-04',
    tipe: 'Pemasukan',
    kategori: 'Iuran Warga',
    jumlah: 600000,
    keterangan: 'Iuran Lunas 1 Tahun',
    namaPembayar: 'Dedi Kurniawan (Blok B No. 11)',
    nomorKwitansi: 'KW-RT04/2026/03/001',
    createdAt: '2026-03-04T09:00:00Z',
  },
  {
    id: 't5',
    tanggal: '2026-03-10',
    tipe: 'Pengeluaran',
    kategori: 'Pemeliharaan Sarana / PJU',
    jumlah: 240000,
    keterangan: 'Pembelian 4 lampu LED Gang Blok B',
    nomorKwitansi: 'NOTA-PJL-0305',
    createdAt: '2026-03-10T11:00:00Z',
  },
];

const sampleKK: Resident[] = [
  {
    id: 'kk-1',
    nik: '3275010000000001',
    noKK: '3275010101010001',
    nama: 'Budi Santoso',
    tempatLahir: 'Bandung',
    tanggalLahir: '1980-01-01',
    jenisKelamin: 'Laki-laki',
    agama: 'Islam',
    pendidikan: 'S1',
    pekerjaan: 'Swasta',
    statusPerkawinan: 'Kawin',
    hubunganKeluarga: 'Kepala Keluarga',
    alamatKtp: 'Blok A No. 10',
    domisiliBerbeda: false,
    alamatDomisili: 'Blok A No. 10',
    ktpStatus: 'Terverifikasi',
    statusWarga: 'Aktif',
    noHp: '081200000001',
    bansosPrograms: [],
    mbgRecipient: false,
    desil: 6,
    iuranTahunan: {
      '2026': [true, true, true, true, true, true, true, true, true, true, true, true],
    },
    iuranTahunanTanggal: {
      '2026': Array(12).fill('2026-01-05'),
    },
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'kk-2',
    nik: '3275010000000002',
    noKK: '3275010101010002',
    nama: 'Asep Saepuloh',
    tempatLahir: 'Bandung',
    tanggalLahir: '1985-02-02',
    jenisKelamin: 'Laki-laki',
    agama: 'Islam',
    pendidikan: 'SMA',
    pekerjaan: 'Wiraswasta',
    statusPerkawinan: 'Kawin',
    hubunganKeluarga: 'Kepala Keluarga',
    alamatKtp: 'Blok A No. 2',
    domisiliBerbeda: false,
    alamatDomisili: 'Blok A No. 2',
    ktpStatus: 'Terverifikasi',
    statusWarga: 'Aktif',
    noHp: '081200000002',
    bansosPrograms: [],
    mbgRecipient: false,
    desil: 5,
    iuranTahunan: {
      // Intentionally set true on month 0 while bebas is true to verify invariant
      '2026': [true, false, true, false, false, false, false, false, false, false, false, false],
    },
    iuranTahunanTanggal: {
      '2026': ['2026-01-01', null, '2026-03-04', null, null, null, null, null, null, null, null, null],
    },
    iuranBebasKewajiban: {
      '2026': [true, true, false, false, false, false, false, false, false, false, false, false],
    },
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  },
];

test('computeOverallCashSummary calculates total income, expense, and net balance', () => {
  const summary = computeOverallCashSummary(sampleTrx);
  assert.equal(summary.totalIncome, 1900000);
  assert.equal(summary.totalExpense, 390000);
  assert.equal(summary.netBalance, 1510000);
  assert.equal(summary.transactionCount, 5);
});

test('computeMonthlyCashReport computes prior initialBalance and chronological running balance', () => {
  // March 2026: initial balance = 1,000,000 + 300,000 - 150,000 = 1,150,000
  const march = computeMonthlyCashReport(sampleTrx, '2026', 2);
  assert.equal(march.initialBalance, 1150000);
  assert.equal(march.rows.length, 2);
  assert.equal(march.rows[0].debet, 600000);
  assert.equal(march.rows[0].runningBalance, 1750000);
  assert.equal(march.rows[1].kredit, 240000);
  assert.equal(march.rows[1].runningBalance, 1510000);
  assert.equal(march.totalDebet, 600000);
  assert.equal(march.totalKredit, 240000);
  assert.equal(march.netChange, 360000);
  assert.equal(march.endingBalance, 1510000);
});

test('computeAnnualCashReport maintains 12-month continuity and finalBalance invariant', () => {
  const annual = computeAnnualCashReport(sampleTrx, '2026');
  assert.equal(annual.initialYearBalance, 1000000);
  assert.equal(annual.months.length, 12);
  assert.equal(annual.months[0].endingBalance, 1150000); // Jan
  assert.equal(annual.months[1].initialBalance, 1150000); // Feb carry-over
  assert.equal(annual.months[2].endingBalance, 1510000); // Mar
  assert.equal(annual.grandTotalDebet, 900000);
  assert.equal(annual.grandTotalKredit, 390000);
  assert.equal(annual.grandNetGrowth, 510000);
  assert.equal(annual.finalBalance, annual.initialYearBalance + annual.grandNetGrowth);
  assert.equal(annual.finalBalance, 1510000);
});

test('filterDailyTransactions supports MONTH, YEAR, RANGE, type, category, and keyword search', () => {
  const marchOnly = filterDailyTransactions(sampleTrx, {
    mode: 'MONTH',
    year: '2026',
    month: '03',
    startDate: '',
    endDate: '',
    tipe: 'ALL',
    kategori: 'ALL',
    query: '',
  });
  assert.equal(marchOnly.length, 2);
  assert.equal(marchOnly[0].id, 't5'); // newest first

  const searchPju = filterDailyTransactions(sampleTrx, {
    mode: 'YEAR',
    year: '2026',
    month: '03',
    startDate: '',
    endDate: '',
    tipe: 'Pengeluaran',
    kategori: 'ALL',
    query: 'pjl-0305',
  });
  assert.equal(searchPju.length, 1);
  assert.equal(searchPju[0].id, 't5');
});

test('getKKIuranArrays & normalizeKKDuesMutation enforce Bebas Kewajiban invariant (paid=false, tanggal=null)', () => {
  const arrays = getKKIuranArrays(sampleKK[1], '2026');
  assert.equal(arrays.bebas[0], true);
  assert.equal(arrays.paid[0], false); // forced false even though input had true
  assert.equal(arrays.tanggal[0], null);
  assert.equal(arrays.paid[2], true);

  const normalized = normalizeKKDuesMutation(
    [true, true, false, false, false, false, false, false, false, false, false, false],
    ['2026-01-02', '2026-02-02', null, null, null, null, null, null, null, null, null, null],
    [true, false, false, false, false, false, false, false, false, false, false, false]
  );
  assert.equal(normalized.paid[0], false);
  assert.equal(normalized.tanggal[0], null);
  assert.equal(normalized.paid[1], true);
});

test('filterAndSortKKDues sorts Blok A No. 2 before Blok A No. 10 numerically and detects arrears accurately', () => {
  const sorted = filterAndSortKKDues(
    sampleKK,
    '2026',
    { statusFilter: 'ALL', sortBy: 'blok', sortDir: 'asc', query: '' },
    2026,
    4 // May (index 4)
  );
  assert.equal(sorted[0].resident.id, 'kk-2'); // Blok A No. 2 first!
  assert.equal(sorted[1].resident.id, 'kk-1'); // Blok A No. 10 second!

  // kk-2 has Jan & Feb bebas, Mar paid, Apr & May unpaid => 2 arrears (not counting Jan & Feb!)
  const st = computeKKAnnualDuesStatus(sampleKK[1], '2026', 2026, 4);
  assert.equal(st.bebasCount, 2);
  assert.equal(st.wajibCount, 10);
  assert.equal(st.paidCount, 1);
  assert.equal(st.arrearsCount, 2);
  assert.equal(st.hasArrears, true);
});

test('computeMonthlyDuesRecap excludes exempt KK from targetKk and aggregates 12-month realization', () => {
  const recap = computeMonthlyDuesRecap(sampleKK, '2026', 50000);
  // Jan (mIdx 0): kk-1 paid, kk-2 bebas => targetKk = 1, paid = 1, exempt = 1, realisasi = 100%
  assert.equal(recap.months[0].targetKk, 1);
  assert.equal(recap.months[0].paidCount, 1);
  assert.equal(recap.months[0].exemptCount, 1);
  assert.equal(recap.months[0].realisasiPercent, 100);
  assert.equal(recap.months[0].diterima, 50000);

  // Apr (mIdx 3): kk-1 paid, kk-2 unpaid => targetKk = 2, paid = 1, unpaid = 1, realisasi = 50%
  assert.equal(recap.months[3].targetKk, 2);
  assert.equal(recap.months[3].realisasiPercent, 50);

  // Annual: 12 (kk-1) + 10 (kk-2 wajib) = 22 KK-bulan target, 13 paid, 9 unpaid
  assert.equal(recap.grandTargetKkMonths, 22);
  assert.equal(recap.grandTotalPaidMonths, 13);
  assert.equal(recap.grandTotalUnpaidMonths, 9);
  assert.equal(recap.grandTotalExemptMonths, 2);
  assert.equal(recap.grandTotalDiterima, 650000);
  assert.equal(recap.grandTotalBelumDiterima, 450000);
  assert.equal(recap.overallPercent, 59);
});

test('generateReceiptNumber increments monthly sequence and formatPaidMonthsLabel formats cleanly', () => {
  assert.equal(generateReceiptNumber('004', '2026-03-15', sampleTrx), 'KW-RT004/2026/03/001');
  assert.equal(generateReceiptNumber('04', '2026-03-15', sampleTrx), 'KW-RT04/2026/03/002');
  assert.equal(
    formatPaidMonthsLabel([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], '2026'),
    'Tahun 2026 (Lunas 12 Bulan)'
  );
  assert.equal(formatPaidMonthsLabel([2, 0, 1], '2026'), 'Jan, Feb, Mar 2026');
});
