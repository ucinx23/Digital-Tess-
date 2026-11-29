import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, UserMinus } from 'lucide-react';
import { assetUrl } from '../utils/assetUrl';
import type { MutationRecord, RTDatabase } from '../types/rt';
import {
  createDefaultReportPeriod,
  formatPeriodLabel,
  isDateInReportPeriod,
  type ReportPeriodFilter,
} from '../utils/rtLogic';
import { exportPeriodReportPDF, exportPeriodReportSheet } from '../services/exporters';
import { ReportPeriodBar } from './ReportPeriodBar';
import { SearchableDropboxInput } from './FuturisticDropbox';

interface MutationsViewProps {
  db: RTDatabase;
  onRecordMutation: (record: MutationRecord) => void;
}

export const MutationsView: React.FC<MutationsViewProps> = ({ db, onRecordMutation }) => {
  const [subTab, setSubTab] = useState<'keluar' | 'masuk' | 'semua'>('keluar');
  const [period, setPeriod] = useState<ReportPeriodFilter>(() => createDefaultReportPeriod());
  const [filterByPeriod, setFilterByPeriod] = useState(false);

  const [residentId, setResidentId] = useState(db.residents[0]?.id ?? '');
  const [residentQuery, setResidentQuery] = useState(
    db.residents[0] ? `${db.residents[0].nama} — ${db.residents[0].alamatDomisili || db.residents[0].alamatKtp}` : ''
  );
  const [jenis, setJenis] = useState<'Masuk' | 'Keluar'>('Keluar');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [alasan, setAlasan] = useState('Pindah Domisili Permanen');
  const [alamatAsalTujuan, setAlamatAsalTujuan] = useState('');
  const [nomorSuratPindah, setNomorSuratPindah] = useState('');

  const residentSuggestions = useMemo(
    () =>
      db.residents.map((r) => ({
        value: r.id,
        label: r.nama,
        sublabel: `${r.alamatDomisili || r.alamatKtp} · NIK ${r.nik} (${r.statusWarga})`,
      })),
    [db.residents]
  );

  const wargaKeluar = useMemo(
    () => db.residents.filter((r) => r.statusWarga === 'Mutasi Keluar'),
    [db.residents]
  );

  const filteredMutations = useMemo(() => {
    return db.mutations.filter((m) => {
      if (subTab === 'keluar' && m.jenis !== 'Keluar') return false;
      if (subTab === 'masuk' && m.jenis !== 'Masuk') return false;
      if (filterByPeriod && !isDateInReportPeriod(m.tanggal, period)) return false;
      return true;
    });
  }, [db.mutations, subTab, filterByPeriod, period]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = db.residents.find((r) => r.id === residentId) ?? db.residents[0];
    if (!res) return;
    onRecordMutation({
      id: `mut-${Date.now()}`,
      residentId: res.id,
      nik: res.nik,
      noKK: res.noKK,
      nama: res.nama,
      jenis,
      tanggal,
      alasan: alasan.trim() || 'Perubahan domisili',
      alamatAsalTujuan: alamatAsalTujuan.trim() || '-',
      nomorSuratPindah: nomorSuratPindah.trim() || undefined,
    });
    setAlamatAsalTujuan('');
    setNomorSuratPindah('');
  };

  return (
    <div className="space-y-5">
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-warga.png')}
            alt="Ikon Mutasi Warga"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(14,165,233,0.32)]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Mutasi Warga Masuk &amp; Khusus Warga Keluar
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Warga Telah Keluar:{' '}
              <strong className="font-mono text-red-600 dark:text-red-400">
                {wargaKeluar.length}
              </strong>{' '}
              · Total Catatan Mutasi: <strong className="font-mono">{db.mutations.length}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'keluar', label: 'Mutasi Khusus Warga Keluar' },
              { id: 'masuk', label: 'Mutasi Masuk' },
              { id: 'semua', label: 'Semua Mutasi' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`btn-3d-tab ${subTab === t.id ? 'btn-3d-tab-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Filter & Export Bar */}
      <ReportPeriodBar
        value={period}
        onChange={(next) => {
          setPeriod(next);
          setFilterByPeriod(true);
        }}
        onExportPDF={() => void exportPeriodReportPDF(db, period, 'mutasi')}
        onExportSheet={() => exportPeriodReportSheet(db, period, 'mutasi')}
        pdfLabel="Laporan Mutasi PDF"
        sheetLabel="Laporan Sheet"
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="rt-glass-panel space-y-3.5 rounded-2xl p-5 xl:col-span-4"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Catat Peristiwa Mutasi
          </h2>
          <div>
            <label className="mb-1 block text-xs font-semibold">Pilih Warga (Search &amp; Dropbox)</label>
            <SearchableDropboxInput
              value={residentQuery}
              onChange={setResidentQuery}
              onSelectSuggestion={(item) => {
                setResidentId(item.value);
                setResidentQuery(item.label);
              }}
              suggestions={residentSuggestions}
              ariaLabel="Cari dan pilih warga untuk mutasi"
              headerLabel="Dropbox Data Warga"
              placeholder="Ketik nama / alamat / NIK warga..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis Mutasi</label>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value as 'Masuk' | 'Keluar')}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              >
                <option value="Keluar">Mutasi Keluar</option>
                <option value="Masuk">Mutasi Masuk</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Alasan Mutasi</label>
            <input
              type="text"
              required
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Pindah rumah / Meninggal dunia / Kontrak selesai"
              className="rt-hud-input w-full px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">
              {jenis === 'Keluar' ? 'Alamat Tujuan Pindah' : 'Alamat Asal Sebelumnya'}
            </label>
            <input
              type="text"
              required
              value={alamatAsalTujuan}
              onChange={(e) => setAlamatAsalTujuan(e.target.value)}
              placeholder="Alamat lengkap asal/tujuan..."
              className="rt-hud-input w-full px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">No. Surat Pindah (Opsional)</label>
            <input
              type="text"
              value={nomorSuratPindah}
              onChange={(e) => setNomorSuratPindah(e.target.value)}
              placeholder="SKPWNI / Surat Pengantar RT..."
              className="rt-hud-input w-full px-3 py-2 font-mono text-xs"
            />
          </div>

          <button type="submit" className="btn-3d btn-3d-primary w-full py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            <span>Simpan &amp; Perbarui Status Warga</span>
          </button>
        </form>

        <div className="space-y-4 xl:col-span-8">
          {subTab === 'keluar' && (
            <div className="rounded-2xl border border-red-200/80 bg-red-50/70 p-5 dark:border-red-900/60 dark:bg-red-950/25">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
                <UserMinus className="h-5 w-5" />
                <h3 className="font-display text-base font-bold">
                  Daftar Khusus Warga Telah Keluar ({wargaKeluar.length} Jiwa)
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Warga yang berstatus Mutasi Keluar diarsipkan terpisah agar tidak terhitung dalam iuran aktif.
              </p>
              <div className="mt-3 divide-y divide-red-200/70 dark:divide-red-900/50">
                {wargaKeluar.length === 0 ? (
                  <p className="py-3 text-xs text-slate-500">Belum ada warga berstatus keluar.</p>
                ) : (
                  wargaKeluar.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{w.nama}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          NIK {w.nik} · KK {w.noKK}
                        </p>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{w.alamatDomisili}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="rt-glass-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Log Arsip Mutasi ({filteredMutations.length})
              </h3>
              <button
                type="button"
                onClick={() => setFilterByPeriod((v) => !v)}
                className={`btn-3d-tab ${filterByPeriod ? 'btn-3d-tab-active' : ''}`}
              >
                {filterByPeriod ? `Filter: ${formatPeriodLabel(period)}` : 'Tampilkan Semua Periode'}
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-200/80 dark:divide-slate-800">
              {filteredMutations.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Belum ada log mutasi pada kategori/periode ini.
                </p>
              ) : (
                filteredMutations.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-4 py-3 text-xs">
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          m.jenis === 'Keluar'
                            ? 'bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                            : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                        }`}
                      >
                        {m.jenis === 'Keluar' ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {m.nama}{' '}
                          <span className="font-normal text-slate-500">· Mutasi {m.jenis}</span>
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          Alasan: {m.alasan} · Alamat: {m.alamatAsalTujuan}
                        </p>
                        {m.nomorSuratPindah && (
                          <p className="font-mono mt-0.5 text-[11px] text-slate-500">
                            No. Surat: {m.nomorSuratPindah}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="font-mono shrink-0 text-[11px] text-slate-500">
                      {m.tanggal}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
