import React, { useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  BellRing,
  CheckCircle2,
  MessageCircle,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { PaymentRecord, RTDatabase } from '../types/rt';
import {
  buildWhatsAppUrl,
  createDefaultReportPeriod,
  formatPeriodLabel,
  formatRupiah,
  groupResidentsByKK,
  isDateInReportPeriod,
  type ReportPeriodFilter,
} from '../utils/rtLogic';
import { exportPeriodReportPDF, exportPeriodReportSheet } from '../services/exporters';
import { ReportPeriodBar } from './ReportPeriodBar';

interface DuesViewProps {
  db: RTDatabase;
  currentMonth: string;
  onAddPayment: (payment: PaymentRecord) => void;
  onTogglePaid: (payment: PaymentRecord) => void;
  onRequestDeletePayment: (payment: PaymentRecord) => void;
}

export const DuesView: React.FC<DuesViewProps> = ({
  db,
  currentMonth,
  onAddPayment,
  onTogglePaid,
  onRequestDeletePayment,
}) => {
  const [period, setPeriod] = useState<ReportPeriodFilter>(() => {
    const def = createDefaultReportPeriod();
    return { ...def, month: currentMonth, year: currentMonth.slice(0, 4) };
  });
  const [selectedKK, setSelectedKK] = useState('');
  const [jenisIuran, setJenisIuran] = useState<PaymentRecord['jenisIuran']>('Iuran Wajib Bulanan');
  const [nominal, setNominal] = useState(String(db.profile.nominalIuranDefault || 50000));
  const [metode, setMetode] = useState<PaymentRecord['metode']>('Tunai');
  const [status, setStatus] = useState<PaymentRecord['status']>('Lunas');
  const [catatan, setCatatan] = useState('');

  const activeGroups = useMemo(() => {
    const activeResidents = db.residents.filter((r) => r.statusWarga !== 'Mutasi Keluar');
    return groupResidentsByKK(activeResidents, db.familyCards, db.profile.nomorRT, db.profile.nomorRW);
  }, [db.residents, db.familyCards, db.profile.nomorRT, db.profile.nomorRW]);

  // Payments matching the selected Monthly / Yearly / Custom period
  const periodPayments = useMemo(
    () =>
      db.payments.filter(
        (p) =>
          isDateInReportPeriod(p.tanggalBayar || p.bulan, period) ||
          isDateInReportPeriod(p.bulan, period)
      ),
    [db.payments, period]
  );

  // Active billing check for period.month
  const activeBillingMonth = period.month;
  const monthPayments = useMemo(
    () => db.payments.filter((p) => p.bulan === activeBillingMonth),
    [db.payments, activeBillingMonth]
  );

  const paidKKSet = useMemo(
    () => new Set(monthPayments.filter((p) => p.status === 'Lunas').map((p) => p.noKK)),
    [monthPayments]
  );

  const unpaidGroups = useMemo(
    () => activeGroups.filter((g) => !paidKKSet.has(g.noKK)),
    [activeGroups, paidKKSet]
  );

  const totalCollectedPeriod = periodPayments
    .filter((p) => p.status === 'Lunas')
    .reduce((sum, p) => sum + p.nominal, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const target = activeGroups.find((g) => g.noKK === selectedKK) ?? activeGroups[0];
    if (!target) return;
    const record: PaymentRecord = {
      id: `pay-${Date.now()}`,
      noKK: target.noKK,
      namaKepalaKeluarga: target.kepalaKeluarga?.nama ?? 'Kepala Keluarga',
      bulan: activeBillingMonth,
      jenisIuran,
      nominal: Math.max(0, Number(nominal) || db.profile.nominalIuranDefault),
      status,
      tanggalBayar: status === 'Lunas' ? new Date().toISOString().slice(0, 10) : undefined,
      metode,
      catatan: catatan.trim() || undefined,
    };
    onAddPayment(record);
    setCatatan('');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-iuran.png')}
            alt="Ikon Iuran RT"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(245,158,11,0.32)]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Pencatatan Iuran &amp; Laporan Kas Periode
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Total Kas Masuk ({formatPeriodLabel(period)}):{' '}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                {formatRupiah(totalCollectedPeriod)}
              </strong>{' '}
              · {periodPayments.filter((p) => p.status === 'Lunas').length} Transaksi Lunas
            </p>
          </div>
        </div>
      </div>

      {/* Monthly / Yearly / Custom Period Report Bar */}
      <ReportPeriodBar
        value={period}
        onChange={setPeriod}
        onExportPDF={() => void exportPeriodReportPDF(db, period, 'iuran')}
        onExportSheet={() => exportPeriodReportSheet(db, period, 'iuran')}
        pdfLabel="Laporan Iuran PDF"
        sheetLabel="Laporan Sheet"
      />

      {/* Automatic Unpaid Dues Billing Notification Panel */}
      <div className="rounded-2xl border border-amber-300/80 bg-amber-50/85 p-5 backdrop-blur-md dark:border-amber-800/70 dark:bg-amber-950/35">
        <div className="flex items-center gap-2.5">
          <BellRing className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          <h2 className="font-display text-base font-bold text-amber-950 dark:text-amber-200">
            Notifikasi Tagihan Otomatis Kepala Keluarga — Bulan {activeBillingMonth} (
            {unpaidGroups.length} KK Belum Lunas)
          </h2>
        </div>

        {unpaidGroups.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            Seluruh Kepala Keluarga aktif sudah melunasi iuran bulan {activeBillingMonth}.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {unpaidGroups.map((g) => {
              const head = g.kepalaKeluarga;
              const waMsg = `Yth. Bapak/Ibu ${head?.nama ?? 'Kepala Keluarga'},\n\nMengingatkan tagihan Iuran Wajib RT ${db.profile.nomorRT}/RW ${db.profile.nomorRW} bulan ${activeBillingMonth} sebesar ${formatRupiah(db.profile.nominalIuranDefault)}.\n\nPembayaran dapat melalui Bendahara (${db.profile.namaBendahara} - ${db.profile.hpBendahara}). Terima kasih.`;
              return (
                <div
                  key={g.noKK}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white/90 p-3.5 dark:border-amber-900/60 dark:bg-slate-900/90"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {head?.nama ?? 'Kepala Keluarga'}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">KK {g.noKK}</p>
                    <p className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Tagihan: {formatRupiah(db.profile.nominalIuranDefault)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <a
                      href={buildWhatsAppUrl(head?.noHp ?? '', waMsg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-3d btn-3d-emerald px-2.5 py-1.5 text-[11px]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Tagih WA</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onAddPayment({
                          id: `pay-${Date.now()}`,
                          noKK: g.noKK,
                          namaKepalaKeluarga: head?.nama ?? 'Kepala Keluarga',
                          bulan: activeBillingMonth,
                          jenisIuran: 'Iuran Wajib Bulanan',
                          nominal: db.profile.nominalIuranDefault,
                          status: 'Lunas',
                          tanggalBayar: new Date().toISOString().slice(0, 10),
                          metode: 'Tunai',
                          catatan: 'Pelunasan cepat dari notifikasi tagihan',
                        })
                      }
                      className="btn-3d btn-3d-primary px-2.5 py-1.5 text-[11px]"
                    >
                      Tandai Lunas
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Record Payment Form + Period Payment History Table */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="rt-glass-panel space-y-3.5 rounded-2xl p-5 xl:col-span-4"
        >
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-sky-500" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Catat Pembayaran Baru
            </h3>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Pilih Kartu Keluarga (KK)</label>
            <select
              value={selectedKK || activeGroups[0]?.noKK || ''}
              onChange={(e) => setSelectedKK(e.target.value)}
              className="rt-hud-input w-full px-3 py-2 text-xs"
            >
              {activeGroups.map((g) => (
                <option key={g.noKK} value={g.noKK}>
                  {g.kepalaKeluarga?.nama ?? 'KK'} ({g.noKK})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Jenis Iuran</label>
            <select
              value={jenisIuran}
              onChange={(e) => setJenisIuran(e.target.value as PaymentRecord['jenisIuran'])}
              className="rt-hud-input w-full px-3 py-2 text-xs"
            >
              <option value="Iuran Wajib Bulanan">Iuran Wajib Bulanan</option>
              <option value="Keamanan & Kebersihan">Keamanan &amp; Kebersihan</option>
              <option value="Dana Sosial">Dana Sosial</option>
              <option value="Lainnya">Lainnya</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Nominal (Rp)</label>
              <input
                type="number"
                min={0}
                required
                value={nominal}
                onChange={(e) => setNominal(e.target.value)}
                className="rt-hud-input w-full px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Metode</label>
              <select
                value={metode}
                onChange={(e) => setMetode(e.target.value as PaymentRecord['metode'])}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              >
                <option value="Tunai">Tunai</option>
                <option value="Transfer">Transfer</option>
                <option value="QRIS">QRIS</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Status Pembayaran</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PaymentRecord['status'])}
              className="rt-hud-input w-full px-3 py-2 text-xs"
            >
              <option value="Lunas">Lunas</option>
              <option value="Belum Lunas">Belum Lunas</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Catatan</label>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Opsional..."
              className="rt-hud-input w-full px-3 py-2 text-xs"
            />
          </div>

          <button type="submit" className="btn-3d btn-3d-primary w-full py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            <span>Simpan Catatan Iuran</span>
          </button>
        </form>

        <div className="rt-glass-panel overflow-hidden rounded-2xl xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Riwayat Pembayaran ({periodPayments.length} Transaksi · {formatPeriodLabel(period)})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="rt-matrix-table w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5 font-semibold">Bulan</th>
                  <th className="px-4 py-2.5 font-semibold">Kepala Keluarga / KK</th>
                  <th className="px-4 py-2.5 font-semibold">Jenis &amp; Metode</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Nominal</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                {periodPayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Belum ada transaksi iuran pada periode {formatPeriodLabel(period)}.
                    </td>
                  </tr>
                ) : (
                  periodPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold">{p.bulan}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {p.namaKepalaKeluarga}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">{p.noKK}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{p.jenisIuran}</p>
                        <p className="text-[11px] text-slate-500">
                          {p.metode} {p.tanggalBayar ? `· ${p.tanggalBayar}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">
                        {formatRupiah(p.nominal)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onTogglePaid(p)}
                          className={`btn-3d px-2.5 py-1 text-[11px] ${
                            p.status === 'Lunas' ? 'btn-3d-emerald' : 'btn-3d-amber'
                          }`}
                        >
                          {p.status}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Hapus transaksi ${p.namaKepalaKeluarga}`}
                          onClick={() => onRequestDeletePayment(p)}
                          className="btn-3d-icon text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
