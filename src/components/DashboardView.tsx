import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  CheckCircle2,
} from 'lucide-react';
import type { RTDatabase } from '../types/rt';
import { assetUrl } from '../utils/assetUrl';
import {
  AGE_CATEGORIES,
  computeDemographics,
  createDefaultReportPeriod,
  filterReportDataByPeriod,
  formatPeriodLabel,
  formatRupiah,
  type ReportPeriodFilter,
} from '../utils/rtLogic';
import {
  computeOverallCashSummary,
  getEffectiveFinanceTransactions,
} from '../utils/financeLogic';
import { exportPeriodReportPDF, exportPeriodReportSheet } from '../services/exporters';
import { ReportPeriodBar } from './ReportPeriodBar';

interface DashboardViewProps {
  db: RTDatabase;
  currentMonth: string;
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  currentMonth,
  onNavigate,
}) => {
  const [period, setPeriod] = useState<ReportPeriodFilter>(() => {
    const def = createDefaultReportPeriod();
    return { ...def, month: currentMonth, year: currentMonth.slice(0, 4) };
  });

  const stats = useMemo(
    () => computeDemographics(db.residents, db.payments, period.month),
    [db.residents, db.payments, period.month]
  );

  const periodStats = useMemo(() => filterReportDataByPeriod(db, period), [db, period]);

  const cashSummary = useMemo(
    () => computeOverallCashSummary(getEffectiveFinanceTransactions(db)),
    [db]
  );

  const activeAlarms = useMemo(
    () => db.requests.filter((r) => r.status === 'Sedang Diproses'),
    [db.requests]
  );

  const ktpPercent =
    stats.totalAktif > 0 ? Math.round((stats.ktpVerifiedCount / stats.totalAktif) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Top Hero Header Strip */}
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-4">
          <img
            src={assetUrl('assets/png/logo-rt-transparent.png')}
            alt="Logo RT Digital"
            className="h-14 w-14 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(14,165,233,0.4)]"
          />
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
              RT {db.profile.nomorRT} / RW {db.profile.nomorRW} · {db.profile.namaLingkungan}
            </p>
            <h1 className="font-display mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Dasbor Kependudukan Real-Time
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Ketua RT: {db.profile.namaKetuaRT} · Sekretaris: {db.profile.namaSekretaris} ·
              Bendahara: {db.profile.namaBendahara}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('warga')}
            className="btn-3d btn-3d-surface px-3.5 py-2 text-xs"
          >
            <img
              src={assetUrl('assets/png/icon-warga.png')}
              alt=""
              aria-hidden="true"
              className="h-4 w-4 object-contain"
            />
            <span>Data Warga</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('iuran')}
            className="btn-3d btn-3d-primary px-4 py-2 text-xs"
          >
            <img
              src={assetUrl('assets/png/icon-iuran.png')}
              alt=""
              aria-hidden="true"
              className="h-4 w-4 object-contain"
            />
            <span>Keuangan RT</span>
          </button>
        </div>
      </div>

      {/* Period Report Selector Bar (Bulanan / Tahunan / Periode Kustom) */}
      <ReportPeriodBar
        value={period}
        onChange={setPeriod}
        onExportPDF={() => void exportPeriodReportPDF(db, period, 'lengkap')}
        onExportSheet={() => exportPeriodReportSheet(db, period, 'lengkap')}
        pdfLabel="Unduh Laporan PDF"
        sheetLabel="Unduh Sheet"
      />

      {/* Row 1: 4-Column Summary Strip with Transparent 3D PNG Icons */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('warga')}
          className="btn-3d-surface flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5"
        >
          <img
            src={assetUrl('assets/png/icon-warga.png')}
            alt="Ikon Warga"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(14,165,233,0.32)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Warga Aktif</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {stats.totalAktif}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {stats.maleCount} L · {stats.femaleCount} P · {stats.domisiliBerbedaCount} Alamat KK Berbeda
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kk')}
          className="btn-3d-surface flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5"
        >
          <img
            src={assetUrl('assets/png/icon-kk.png')}
            alt="Ikon Kartu Keluarga"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(16,185,129,0.3)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Kartu Keluarga
            </p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {stats.totalKK}
            </p>
            <p className="truncate text-[11px] text-emerald-600 dark:text-emerald-400">
              KTP Terverifikasi: {ktpPercent}% ({stats.ktpVerifiedCount}/{stats.totalAktif})
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('iuran')}
          className="btn-3d-surface flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5"
        >
          <img
            src={assetUrl('assets/png/icon-iuran.png')}
            alt="Ikon Keuangan"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(245,158,11,0.3)]"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Saldo Kas &amp; Keuangan
            </p>
            <p className="font-mono text-xl font-bold text-slate-900 dark:text-white">
              {formatRupiah(cashSummary.netBalance)}
            </p>
            <p className="truncate text-[11px] text-amber-600 dark:text-amber-400">
              Iuran {period.type === 'yearly' ? period.year : period.type === 'monthly' ? period.month : 'Periode'}:{' '}
              {formatRupiah(periodStats.totalIuranMasuk)}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bansos')}
          className="btn-3d-surface flex items-center gap-3.5 rounded-2xl p-4 text-left transition hover:-translate-y-0.5"
        >
          <img
            src={assetUrl('assets/png/icon-bansos.png')}
            alt="Ikon Bansos & MBG"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(6,182,212,0.32)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Bansos &amp; MBG
            </p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {stats.bansosCount} / {stats.mbgCount}
            </p>
            <p className="truncate text-[11px] text-sky-600 dark:text-sky-400">
              {stats.bansosCount} Bansos · {stats.mbgCount} MBG Aktif
            </p>
          </div>
        </button>
      </div>

      {/* Row 2: Simple Column & Row Matrix Tables (Demografi & Rekap Periode) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Column 1: Tabel Ringkasan Demografi Kategori Umur */}
        <div className="rt-glass-panel overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tabel Demografi Warga (Kolom &amp; Baris)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Distribusi kelompok umur dan jenis kelamin warga aktif
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('warga')}
              className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
            >
              <span>Kelola</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="rt-matrix-table w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5">Kategori Umur</th>
                  <th className="px-4 py-2.5 text-right">Jumlah</th>
                  <th className="px-4 py-2.5 text-right">Persentase</th>
                  <th className="px-4 py-2.5">Proporsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {AGE_CATEGORIES.map((cat) => {
                  const count = stats.ageDist[cat];
                  const pct =
                    stats.totalAktif > 0 ? Math.round((count / stats.totalAktif) * 100) : 0;
                  return (
                    <tr key={cat} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                        {cat}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-sky-600 dark:text-sky-400">
                        {count} jiwa
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">
                        {pct}%
                      </td>
                      <td className="w-36 px-4 py-2.5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400"
                            style={{ width: `${Math.max(count > 0 ? 8 : 0, pct)}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50/80 font-semibold dark:bg-slate-950/50">
                  <td className="px-4 py-2.5 text-slate-900 dark:text-white">
                    Total Warga Aktif (L: {stats.maleCount} / P: {stats.femaleCount})
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                    {stats.totalAktif} jiwa
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">100%</td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-500">
                    {stats.mutasiKeluarCount} keluar
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Column 2: Tabel Rekapitulasi Aktivitas Berdasarkan Periode */}
        <div className="rt-glass-panel overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tabel Rekap Laporan Periode
              </h2>
              <p className="text-[11px] text-sky-600 dark:text-sky-400">
                {formatPeriodLabel(period)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('surat')}
              className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
            >
              <span>Surat</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="rt-matrix-table w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5">Modul / Indikator</th>
                  <th className="px-4 py-2.5 text-right">Capaian Periode</th>
                  <th className="px-4 py-2.5 text-right">Menu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                    Pemasukan Kas Iuran (Lunas)
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatRupiah(periodStats.totalIuranMasuk)} ({periodStats.paidCount} trx)
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate('iuran')}
                      className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                    >
                      Buka
                    </button>
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                    Mutasi Warga Masuk / Keluar
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                    +{periodStats.mutasiMasukCount} Masuk / -{periodStats.mutasiKeluarCount} Keluar
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate('mutasi')}
                      className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                    >
                      Buka
                    </button>
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                    Arsip Surat Pengantar Terbit
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-sky-600 dark:text-sky-400">
                    {periodStats.lettersCount} Surat
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate('surat')}
                      className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                    >
                      Buka
                    </button>
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                    Pengajuan Penerima MBG
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-cyan-600 dark:text-cyan-400">
                    {periodStats.mbgAppsCount} Pengajuan
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate('mbg')}
                      className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                    >
                      Buka
                    </button>
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                    Permintaan Data &amp; Sanggah Desil
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                    {periodStats.requestsCount} Baru · {activeAlarms.length} Diproses
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate('pengajuan')}
                      className="btn-3d btn-3d-surface px-2.5 py-1 text-[11px]"
                    >
                      Buka
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Actionable Column & Row Tables (Tagihan & Alarm) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Unpaid Dues Table */}
        <div className="rt-glass-panel overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Tagihan Iuran Belum Lunas ({period.month})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('iuran')}
              className="btn-3d btn-3d-amber px-3 py-1 text-[11px]"
            >
              <span>Buka Keuangan</span>
            </button>
          </div>
          {stats.unpaidKKList.length === 0 ? (
            <div className="flex items-center gap-2 p-5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>Seluruh KK aktif sudah melunasi iuran bulan {period.month}.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="rt-matrix-table w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-4 py-2">Kepala Keluarga</th>
                    <th className="px-4 py-2">Nomor KK</th>
                    <th className="px-4 py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {stats.unpaidKKList.slice(0, 5).map((noKK) => {
                    const head = db.residents.find(
                      (r) => r.noKK === noKK && r.hubunganKeluarga === 'Kepala Keluarga'
                    );
                    return (
                      <tr key={noKK}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                          {head?.nama ?? 'Kepala Keluarga'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{noKK}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                          Belum Lunas
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Active Requests & Alarms Table */}
        <div className="rt-glass-panel overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-sky-500" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Permintaan &amp; Alarm Aktif ({activeAlarms.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pengajuan')}
              className="btn-3d btn-3d-primary px-3 py-1 text-[11px]"
            >
              <span>Kelola Alarm</span>
            </button>
          </div>
          {activeAlarms.length === 0 ? (
            <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
              Tidak ada pengajuan atau permintaan data yang sedang tertunda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="rt-matrix-table w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-4 py-2">Judul &amp; Kategori</th>
                    <th className="px-4 py-2">Pemohon</th>
                    <th className="px-4 py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {activeAlarms.slice(0, 5).map((req) => (
                    <tr key={req.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{req.judul}</p>
                        <p className="text-[11px] text-slate-500">{req.kategori}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                        {req.pemohonNama}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-sky-600 dark:text-sky-400">
                        {req.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
