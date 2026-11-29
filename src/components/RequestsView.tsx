import React, { useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  AlarmClock,
  BellRing,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { RequestCategory, RequestRecord, RequestStatus, RTDatabase } from '../types/rt';
import { buildWhatsAppUrl } from '../utils/rtLogic';
import { SearchableDropboxInput } from './FuturisticDropbox';

interface RequestsViewProps {
  db: RTDatabase;
  onAddRequest: (req: RequestRecord) => void;
  onUpdateRequestStatus: (req: RequestRecord, status: RequestStatus) => void;
  onToggleAlarm: (req: RequestRecord) => void;
  onRequestDelete: (req: RequestRecord) => void;
  onPlayAlarmSound: () => void;
}

const DOC_OPTIONS = ['KK', 'KTP', 'Foto', 'Surat Pengantar', 'Lainnya'] as const;

export const RequestsView: React.FC<RequestsViewProps> = ({
  db,
  onAddRequest,
  onUpdateRequestStatus,
  onToggleAlarm,
  onRequestDelete,
  onPlayAlarmSound,
}) => {
  const [filterCat, setFilterCat] = useState<'ALL' | RequestCategory>('ALL');
  const [kategori, setKategori] = useState<RequestCategory>('Pemenuhan Data Warga');
  const [arah, setArah] = useState<RequestRecord['arah']>('Ketua RT ke Warga');
  const [pemohonNama, setPemohonNama] = useState('');
  const [pemohonHp, setPemohonHp] = useState('');
  const [judul, setJudul] = useState('');
  const [detail, setDetail] = useState('');
  const [dokumenDiminta, setDokumenDiminta] = useState<RequestRecord['dokumenDiminta']>([
    'KK',
    'KTP',
    'Foto',
  ]);
  const [desilSaatIni, setDesilSaatIni] = useState(4);
  const [desilUsulan, setDesilUsulan] = useState(2);
  const [programUsulan, setProgramUsulan] = useState('');
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [alarmAt, setAlarmAt] = useState(
    new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 16)
  );
  const [alarmIntervalMenit, setAlarmIntervalMenit] = useState(60);

  const filtered = useMemo(() => {
    if (filterCat === 'ALL') return db.requests;
    return db.requests.filter((r) => r.kategori === filterCat);
  }, [db.requests, filterCat]);

  const toggleDoc = (doc: (typeof DOC_OPTIONS)[number]) => {
    setDokumenDiminta((prev) =>
      prev.includes(doc) ? prev.filter((d) => d !== doc) : [...prev, doc]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pemohonNama.trim() || !judul.trim()) return;
    const now = new Date().toISOString();
    onAddRequest({
      id: `req-${Date.now()}`,
      kategori,
      arah,
      pemohonNama: pemohonNama.trim(),
      pemohonHp: pemohonHp.trim() || undefined,
      dokumenDiminta,
      judul: judul.trim(),
      detail: detail.trim() || '-',
      desilSaatIni: kategori === 'Pengajuan Sanggah Desil' ? desilSaatIni : undefined,
      desilUsulan: kategori === 'Pengajuan Sanggah Desil' ? desilUsulan : undefined,
      programUsulan:
        kategori === 'Pengajuan Bansos' || kategori === 'Pengajuan MBG'
          ? programUsulan.trim() || undefined
          : undefined,
      status: 'Sedang Diproses',
      alarmEnabled,
      alarmAt: alarmEnabled ? alarmAt : undefined,
      alarmIntervalMenit,
      createdAt: now,
      updatedAt: now,
    });
    setPemohonNama('');
    setPemohonHp('');
    setJudul('');
    setDetail('');
  };

  return (
    <div className="space-y-5">
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-bansos.png')}
            alt="Ikon Permintaan & Pengajuan"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(14,165,233,0.32)]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Permintaan Data, Pengajuan Bansos/MBG &amp; Sanggah Desil
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Pantau status Sedang Diproses / Sudah Beres beserta pengingat alarm yang dapat disesuaikan
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onPlayAlarmSound}
          className="btn-3d btn-3d-amber px-3.5 py-2 text-xs"
        >
          <Volume2 className="h-4 w-4" />
          <span>Uji Bunyi Alarm</span>
        </button>
      </div>

      {/* Category Filter Tabs (3D) */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            'ALL',
            'Pemenuhan Data Warga',
            'Pengajuan Bansos',
            'Pengajuan MBG',
            'Pengajuan Sanggah Desil',
          ] as const
        ).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`btn-3d-tab ${filterCat === cat ? 'btn-3d-tab-active' : ''}`}
          >
            {cat === 'ALL' ? `Semua (${db.requests.length})` : cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Create Request / Pengajuan Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white/90 p-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 xl:col-span-5"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Buat Permintaan / Pengajuan Baru
          </h2>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis Pengajuan</label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as RequestCategory)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Pemenuhan Data Warga">Pemenuhan Data (KK/KTP/Foto)</option>
                <option value="Pengajuan Bansos">Pengajuan Bansos</option>
                <option value="Pengajuan MBG">Pengajuan MBG</option>
                <option value="Pengajuan Sanggah Desil">Pengajuan Sanggah Desil</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Arah Permintaan</label>
              <select
                value={arah}
                onChange={(e) => setArah(e.target.value as RequestRecord['arah'])}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Ketua RT ke Warga">Ketua RT ke Warga</option>
                <option value="Warga ke Ketua RT">Warga ke Ketua RT</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="req-nama" className="mb-1 block text-xs font-semibold">
                Nama Warga / Pemohon (Search &amp; Dropbox) *
              </label>
              <SearchableDropboxInput
                inputId="req-nama"
                value={pemohonNama}
                onChange={(val) => {
                  setPemohonNama(val);
                  const found = db.residents.find((r) => r.nama.toLowerCase() === val.trim().toLowerCase());
                  if (found?.noHp) setPemohonHp(found.noHp);
                }}
                onSelectSuggestion={(item) => {
                  const found = db.residents.find((r) => r.id === item.value);
                  if (found) {
                    setPemohonNama(found.nama);
                    if (found.noHp) setPemohonHp(found.noHp);
                  } else {
                    setPemohonNama(item.label);
                  }
                }}
                suggestions={db.residents.map((r) => ({
                  value: r.id,
                  label: r.nama,
                  sublabel: `${r.alamatDomisili || r.alamatKtp}${r.noHp ? ` · ${r.noHp}` : ''}`,
                }))}
                ariaLabel="Cari dan pilih nama warga pemohon"
                headerLabel="Dropbox Data Warga"
                placeholder="Ketik atau pilih nama warga..."
              />
            </div>
            <div>
              <label htmlFor="req-hp" className="mb-1 block text-xs font-semibold">
                No. WhatsApp Warga
              </label>
              <input
                id="req-hp"
                type="tel"
                value={pemohonHp}
                onChange={(e) => setPemohonHp(e.target.value)}
                placeholder="0812..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-judul" className="mb-1 block text-xs font-semibold">
              Judul Permintaan / Pengajuan *
            </label>
            <input
              id="req-judul"
              type="text"
              required
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Pemenuhan Scan KK & KTP untuk Update DTKS"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold">Dokumen / Berkas Terkait</p>
            <div className="flex flex-wrap gap-1.5">
              {DOC_OPTIONS.map((doc) => {
                const active = dokumenDiminta.includes(doc);
                return (
                  <button
                    key={doc}
                    type="button"
                    onClick={() => toggleDoc(doc)}
                    className={`btn-3d-tab px-2.5 py-1 text-[11px] ${
                      active ? 'btn-3d-tab-active' : ''
                    }`}
                  >
                    {doc}
                  </button>
                );
              })}
            </div>
          </div>

          {kategori === 'Pengajuan Sanggah Desil' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold">Desil Saat Ini</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={desilSaatIni}
                  onChange={(e) => setDesilSaatIni(Number(e.target.value) || 4)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Usulan Desil Baru</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={desilUsulan}
                  onChange={(e) => setDesilUsulan(Number(e.target.value) || 2)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
          )}

          {(kategori === 'Pengajuan Bansos' || kategori === 'Pengajuan MBG') && (
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Program {kategori === 'Pengajuan Bansos' ? 'Bansos' : 'MBG'} yang Diajukan
              </label>
              <select
                value={programUsulan}
                onChange={(e) => setProgramUsulan(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Pilih program...</option>
                {(kategori === 'Pengajuan Bansos' ? db.bansosCriteria : db.mbgCriteria).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="req-detail" className="mb-1 block text-xs font-semibold">
              Keterangan / Alasan Lengkap
            </label>
            <textarea
              id="req-detail"
              rows={2}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Detail kebutuhan dokumen atau kondisi sosial..."
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          {/* Customizable Alarm Reminder */}
          <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-3 dark:border-amber-800/60 dark:bg-amber-950/25">
            <label className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <input
                type="checkbox"
                checked={alarmEnabled}
                onChange={(e) => setAlarmEnabled(e.target.checked)}
              />
              <AlarmClock className="h-4 w-4" />
              <span>Aktifkan Pengingat Alarm Disesuaikan</span>
            </label>
            {alarmEnabled && (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Waktu Alarm</label>
                  <input
                    type="datetime-local"
                    value={alarmAt}
                    onChange={(e) => setAlarmAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Ulangi (Menit)</label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={alarmIntervalMenit}
                    onChange={(e) => setAlarmIntervalMenit(Number(e.target.value) || 60)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
            )}
          </div>

          <button type="submit" className="btn-3d btn-3d-primary w-full py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            <span>Simpan Permintaan &amp; Jadwalkan</span>
          </button>
        </form>

        {/* Requests List */}
        <div className="space-y-3 xl:col-span-7">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white/85 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
              Belum ada permintaan atau pengajuan pada kategori ini.
            </div>
          ) : (
            filtered.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                      {req.kategori} · {req.arah}
                    </p>
                    <h3 className="font-display mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                      {req.judul}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Pemohon/Warga: <strong>{req.pemohonNama}</strong>
                      {req.dokumenDiminta.length > 0
                        ? ` · Berkas: ${req.dokumenDiminta.join(', ')}`
                        : ''}
                    </p>
                    {req.kategori === 'Pengajuan Sanggah Desil' && (
                      <p className="font-mono mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        Sanggah Desil {req.desilSaatIni} → Usulan Desil {req.desilUsulan}
                      </p>
                    )}
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{req.detail}</p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        req.status === 'Sudah Beres'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : req.status === 'Ditolak'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {req.status === 'Sudah Beres' ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Clock className="h-4 w-4" />
                      )}
                      <span>{req.status}</span>
                    </span>

                    {req.alarmEnabled && (
                      <span className="font-mono inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                        <BellRing className="h-3.5 w-3.5" />
                        <span>{req.alarmAt ? req.alarmAt.replace('T', ' ') : 'Alarm Aktif'}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateRequestStatus(req, 'Sedang Diproses')}
                      className={`btn-3d px-3 py-1.5 text-[11px] ${
                        req.status === 'Sedang Diproses' ? 'btn-3d-amber' : 'btn-3d-surface'
                      }`}
                    >
                      Sedang Diproses
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateRequestStatus(req, 'Sudah Beres')}
                      className={`btn-3d px-3 py-1.5 text-[11px] ${
                        req.status === 'Sudah Beres' ? 'btn-3d-emerald' : 'btn-3d-surface'
                      }`}
                    >
                      Sudah Beres
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleAlarm(req)}
                      className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
                    >
                      <AlarmClock className="h-3.5 w-3.5 text-amber-500" />
                      <span>{req.alarmEnabled ? 'Matikan Alarm' : 'Aktifkan Alarm'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={buildWhatsAppUrl(
                        req.pemohonHp ?? '',
                        `Halo ${req.pemohonNama}, terkait "${req.judul}" (${req.kategori}), status saat ini: *${req.status}*. Mohon koordinasi kelengkapan berkas (${req.dokumenDiminta.join(', ')}). — Pengurus RT ${db.profile.nomorRT}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-3d btn-3d-emerald px-2.5 py-1.5 text-[11px]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WA</span>
                    </a>
                    <button
                      type="button"
                      aria-label={`Hapus permintaan ${req.judul}`}
                      onClick={() => onRequestDelete(req)}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
