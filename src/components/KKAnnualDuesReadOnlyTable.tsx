import React, { useMemo, useState } from 'react';
import { Lock, Wallet } from 'lucide-react';
import type { PaymentRecord, Resident } from '../types/rt';
import { formatRupiah } from '../utils/rtLogic';
import {
  computeKKAnnualDuesStatus,
  formatDayMonthBadge,
  SHORT_MONTHS,
} from '../utils/financeLogic';

interface KKAnnualDuesReadOnlyTableProps {
  resident: Resident;
  payments: PaymentRecord[];
  nominalPerBulan: number;
}

/**
 * Tabel Iuran Bulanan Periode 1 Tahun (Jan–Des) dalam format kolom & baris ukuran kecil,
 * khusus mode baca saja (Hanya Lihat / Read-Only) untuk tampilan Detail Kepala Keluarga.
 */
export const KKAnnualDuesReadOnlyTable: React.FC<KKAnnualDuesReadOnlyTableProps> = ({
  resident,
  payments,
  nominalPerBulan,
}) => {
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();

  const yearOptions = useMemo(() => {
    const years = new Set<string>([
      String(currentYear - 2),
      String(currentYear - 1),
      String(currentYear),
      String(currentYear + 1),
    ]);
    if (resident.iuranTahunan) {
      Object.keys(resident.iuranTahunan).forEach((y) => years.add(y));
    }
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [currentYear, resident.iuranTahunan]);

  const [selectedYear, setSelectedYear] = useState<string>(String(currentYear));

  const status = useMemo(
    () =>
      computeKKAnnualDuesStatus(
        resident,
        selectedYear,
        currentYear,
        currentMonthIdx,
        payments
      ),
    [resident, selectedYear, currentYear, currentMonthIdx, payments]
  );

  const selectedYearNum = parseInt(selectedYear, 10) || currentYear;
  const maxArrearsIdx =
    selectedYearNum < currentYear
      ? 11
      : selectedYearNum > currentYear
        ? -1
        : currentMonthIdx;

  const totalPaidRupiah = status.paidCount * nominalPerBulan;

  return (
    <section
      aria-label={`Tabel Iuran Bulanan 1 Tahun ${resident.nama}`}
      className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60"
    >
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center gap-1.5">
          <Wallet className="h-3.5 w-3.5 text-amber-500" />
          <h3 className="text-[11px] font-bold text-slate-900 dark:text-white">
            Tabel Iuran Bulanan (Periode 1 Tahun)
          </h3>
          <span className="inline-flex items-center gap-1 rounded border border-slate-300/80 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-2.5 w-2.5 text-slate-400" />
            Hanya Lihat
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10px]">
          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
            Lunas {status.paidCount}/{status.wajibCount}
          </span>
          {status.arrearsCount > 0 && (
            <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
              · Tunggak {status.arrearsCount}
            </span>
          )}
          <select
            aria-label="Pilih tahun periode iuran"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rt-hud-input px-2 py-0.5 font-mono text-[10px] font-semibold"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ultra-Compact Column & Row Matrix Table (Jan–Des) */}
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-center text-[10px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100/60 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <th className="w-12 border-r border-slate-200 px-1.5 py-1 text-left font-bold dark:border-slate-800">
                Ket
              </th>
              {SHORT_MONTHS.map((m) => (
                <th
                  key={m}
                  className="border-r border-slate-200/70 px-0.5 py-1 font-mono font-bold last:border-r-0 dark:border-slate-800/80"
                >
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {/* Baris 1: Status */}
            <tr className="bg-white/70 dark:bg-slate-950/30">
              <td className="border-r border-slate-200 px-1.5 py-1.5 text-left font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-400">
                Status
              </td>
              {SHORT_MONTHS.map((m, idx) => {
                const isBebas = status.arrays.bebas[idx];
                const isPaid = status.arrays.paid[idx];
                const isOverdue = !isBebas && !isPaid && idx <= maxArrearsIdx;

                if (isBebas) {
                  return (
                    <td
                      key={m}
                      title={`${m} ${selectedYear}: Bebas Kewajiban`}
                      className="border-r border-slate-200/70 px-0.5 py-1.5 last:border-r-0 dark:border-slate-800/80"
                    >
                      <span className="inline-block rounded bg-slate-200/90 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        BBS
                      </span>
                    </td>
                  );
                }

                if (isPaid) {
                  return (
                    <td
                      key={m}
                      title={`${m} ${selectedYear}: Lunas`}
                      className="border-r border-slate-200/70 px-0.5 py-1.5 last:border-r-0 dark:border-slate-800/80"
                    >
                      <span className="inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        ✓
                      </span>
                    </td>
                  );
                }

                if (isOverdue) {
                  return (
                    <td
                      key={m}
                      title={`${m} ${selectedYear}: Tunggakan / Belum Bayar`}
                      className="border-r border-slate-200/70 px-0.5 py-1.5 last:border-r-0 dark:border-slate-800/80"
                    >
                      <span className="inline-block rounded bg-rose-500/15 px-1.5 py-0.5 font-bold text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
                        ✕
                      </span>
                    </td>
                  );
                }

                return (
                  <td
                    key={m}
                    title={`${m} ${selectedYear}: Belum Jatuh Tempo`}
                    className="border-r border-slate-200/70 px-0.5 py-1.5 text-slate-400 last:border-r-0 dark:border-slate-800/80 dark:text-slate-600"
                  >
                    –
                  </td>
                );
              })}
            </tr>

            {/* Baris 2: Tanggal Bayar (dd/mm) */}
            <tr className="bg-slate-50/60 dark:bg-slate-900/35">
              <td className="border-r border-slate-200 px-1.5 py-1 text-left font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Tgl
              </td>
              {SHORT_MONTHS.map((m, idx) => {
                const isBebas = status.arrays.bebas[idx];
                const isPaid = status.arrays.paid[idx];
                const tgl = status.arrays.tanggal[idx];
                const shortDate = isPaid && !isBebas ? formatDayMonthBadge(tgl) : '';

                return (
                  <td
                    key={m}
                    className="border-r border-slate-200/70 px-0.5 py-1 font-mono text-[9px] text-slate-500 last:border-r-0 dark:border-slate-800/80 dark:text-slate-400"
                  >
                    {shortDate || '-'}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Compact Legend & Annual Summary Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-slate-100/50 px-3 py-1.5 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>
            <strong className="text-emerald-600 dark:text-emerald-400">✓</strong> Lunas
          </span>
          <span>
            <strong className="text-rose-600 dark:text-rose-400">✕</strong> Tunggakan
          </span>
          <span>
            <strong>–</strong> Belum
          </span>
          <span>
            <strong className="font-mono">BBS</strong> Bebas
          </span>
        </div>
        <div className="font-mono font-semibold text-slate-700 dark:text-slate-300">
          Terbayar {selectedYear}: {formatRupiah(totalPaidRupiah)}
        </div>
      </div>
    </section>
  );
};
