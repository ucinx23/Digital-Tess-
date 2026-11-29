import React, { useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { ModalPortal } from './ModalPortal';
import { SearchableDropboxInput } from './FuturisticDropbox';
import { ResidentFormModal, type LockedKKContext } from './ResidentFormModal';
import { KKAnnualDuesReadOnlyTable } from './KKAnnualDuesReadOnlyTable';
import {
  Camera,
  Eye,
  FileDown,
  Home,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Printer,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { FamilyGroup, Resident, RTDatabase } from '../types/rt';
import {
  buildWhatsAppUrl,
  calculateAge,
  deriveDesilStatus,
  formatISOToDDMMYYYY,
  getKepalaKeluargaKKOptions,
  groupResidentsByKK,
  maskNik,
} from '../utils/rtLogic';
import {
  exportFamilyCardPDF,
  exportPublicFamilyCardsPDF,
  exportSinglePublicFamilyCardPDF,
} from '../services/exporters';

interface FamilyCardsViewProps {
  db: RTDatabase;
  onUploadKKPhoto: (noKK: string, dataUrl: string, fileName: string) => void;
  onAddMemberToKK: (resident: Resident) => void;
}

export const FamilyCardsView: React.FC<FamilyCardsViewProps> = ({
  db,
  onUploadKKPhoto,
  onAddMemberToKK,
}) => {
  const [searchField, setSearchField] = useState<'all' | 'noKK' | 'kepala' | 'alamat'>('all');
  const [query, setQuery] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<{ noKK: string; src: string } | null>(null);
  const [detailGroupKK, setDetailGroupKK] = useState<string | null>(null);
  const [addTargetKK, setAddTargetKK] = useState<LockedKKContext | null>(null);

  const groups = useMemo(
    () => groupResidentsByKK(db.residents, db.familyCards, db.profile.nomorRT, db.profile.nomorRW),
    [db.residents, db.familyCards, db.profile.nomorRT, db.profile.nomorRW]
  );

  const detailGroup = useMemo(
    () => (detailGroupKK ? groups.find((g) => g.noKK === detailGroupKK) ?? null : null),
    [detailGroupKK, groups]
  );

  // Pilihan otomatis Dropbox khusus Kepala Keluarga
  const kepalaKeluargaSuggestions = useMemo(() => {
    return getKepalaKeluargaKKOptions(db.residents).map((opt) => {
      const addr = db.familyCards[opt.noKK]?.alamatRumah || opt.alamat || '-';
      return {
        value: searchField === 'kepala' ? opt.kepalaNama : opt.noKK,
        label: opt.kepalaNama,
        sublabel: `No. KK ${opt.noKK} · ${opt.memberCount} anggota · ${addr}`,
      };
    });
  }, [db.residents, db.familyCards, searchField]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => {
      if (searchField === 'noKK') {
        return g.noKK.includes(q) || (g.kepalaKeluarga?.nama ?? '').toLowerCase().includes(q);
      }
      if (searchField === 'kepala') return (g.kepalaKeluarga?.nama ?? '').toLowerCase().includes(q);
      if (searchField === 'alamat') return g.meta.alamatRumah.toLowerCase().includes(q);
      return (
        g.noKK.includes(q) ||
        g.meta.alamatRumah.toLowerCase().includes(q) ||
        g.members.some((m) => m.nama.toLowerCase().includes(q) || m.nik.includes(q))
      );
    });
  }, [groups, query, searchField]);

  const handleFileChange = (noKK: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadKKPhoto(noKK, reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openAddMemberModal = (g: FamilyGroup) => {
    setAddTargetKK({
      noKK: g.noKK,
      kepalaNama: g.kepalaKeluarga?.nama,
      alamatRumah: g.meta.alamatRumah || g.kepalaKeluarga?.alamatKtp || db.profile.alamatLingkungan,
      agama: g.kepalaKeluarga?.agama ?? 'Islam',
      desil: g.kepalaKeluarga?.desil ?? 5,
      statusDesil: g.kepalaKeluarga ? deriveDesilStatus(g.kepalaKeluarga) : 'Belum Cek Desil',
    });
  };

  const buildKKWhatsAppMessage = (g: FamilyGroup): string => {
    const lines = [
      `*DATA KARTU KELUARGA — RT ${db.profile.nomorRT} / RW ${db.profile.nomorRW}*`,
      `${db.profile.namaLingkungan}`,
      `No. KK: ${g.noKK}`,
      `Kepala Keluarga: ${g.kepalaKeluarga?.nama ?? '-'}`,
      `Alamat: ${g.meta.alamatRumah || g.kepalaKeluarga?.alamatKtp || '-'}`,
      ``,
      `*Daftar Anggota Keluarga (${g.members.length} Jiwa):*`,
      ...g.members.map(
        (m, i) =>
          `${i + 1}. ${m.nama} (${m.hubunganKeluarga}) — ${calculateAge(m.tanggalLahir)} th · KTP: ${m.ktpStatus}${m.domisiliBerbeda ? ' [Alamat KK Berbeda]' : ''}`
      ),
      ``,
      `Dikirim via Aplikasi RT Digital`,
    ];
    return lines.join('\n');
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="rt-glass-panel relative z-20 flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-kk.png')}
            alt="Ikon Kartu Keluarga"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(16,185,129,0.32)]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Kartu Keluarga (KK) Digital
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Domisili wilayah RT {db.profile.nomorRT} / RW {db.profile.nomorRW} · Total{' '}
              <strong className="font-mono text-sky-600 dark:text-sky-400">{groups.length}</strong>{' '}
              Kartu Keluarga · Mode Lihat Data &amp; Cetak Umum
            </p>
          </div>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center lg:w-auto">
          <select
            aria-label="Kriteria pencarian KK"
            value={searchField}
            onChange={(e) => setSearchField(e.target.value as 'all' | 'noKK' | 'kepala' | 'alamat')}
            className="rt-hud-input shrink-0 px-3 py-2.5 text-xs font-semibold"
          >
            <option value="all">Cari di: Semua</option>
            <option value="noKK">Cari di: Nomor KK</option>
            <option value="kepala">Cari di: Kepala Keluarga</option>
            <option value="alamat">Cari di: Alamat Rumah</option>
          </select>
          <div className="w-full sm:w-72">
            <SearchableDropboxInput
              value={query}
              onChange={setQuery}
              suggestions={kepalaKeluargaSuggestions}
              ariaLabel="Cari KK dengan Dropbox khusus Kepala Keluarga"
              headerLabel="Dropbox Khusus Kepala Keluarga"
              placeholder="Ketik No. KK / pilih Kepala Keluarga..."
            />
          </div>
          <button
            type="button"
            onClick={() => void exportPublicFamilyCardsPDF(filtered, db.profile)}
            title="Cetak daftar KK untuk umum: hanya Nama, Gender, Alamat Domisili & Alamat KK jika berbeda"
            className="btn-3d btn-3d-amber shrink-0 px-3.5 py-2.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak Umum</span>
          </button>
        </div>
      </div>

      {/* Family Card Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {filtered.length === 0 ? (
          <div className="rt-glass-panel rounded-2xl p-10 text-center text-sm text-slate-500 xl:col-span-2">
            Belum ada Kartu Keluarga yang sesuai dengan pencarian.
          </div>
        ) : (
          filtered.map((g) => (
            <div
              key={g.noKK}
              className="rt-glass-panel flex flex-col justify-between rounded-2xl p-5"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-3.5 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-sky-500" />
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {g.kepalaKeluarga?.nama ?? 'Kepala Keluarga Belum Ditentukan'}
                      </h2>
                    </div>
                    <p className="font-mono mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      No. KK:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{g.noKK}</strong> ·{' '}
                      <strong className="text-sky-600 dark:text-sky-400">{g.members.length}</strong>{' '}
                      Anggota
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {g.meta.alamatRumah || g.kepalaKeluarga?.alamatKtp || '-'}
                      {g.hasDomisiliBerbeda && (
                        <span className="ml-2 inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                          <MapPin className="h-3 w-3" />
                          {g.domisiliBerbedaCount} Alamat KK Berbeda
                        </span>
                      )}
                    </p>
                  </div>

                  {/* KK Photo Thumbnail / Upload */}
                  <div className="flex items-center gap-2">
                    {g.meta.fotoKKDataUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPhoto({ noKK: g.noKK, src: g.meta.fotoKKDataUrl! })
                        }
                        className="group relative h-14 w-20 overflow-hidden rounded-xl border border-emerald-400/60"
                        title="Lihat Foto KK"
                      >
                        <img
                          src={g.meta.fotoKKDataUrl}
                          alt={`Foto KK ${g.noKK}`}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      </button>
                    ) : (
                      <div className="flex h-14 w-20 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 text-[10px] text-slate-400 dark:border-slate-700">
                        <ImageIcon className="h-4 w-4" />
                        <span>Belum ada</span>
                      </div>
                    )}
                    <label className="btn-3d btn-3d-surface cursor-pointer px-2.5 py-2 text-[11px]">
                      <Camera className="h-3.5 w-3.5 text-sky-500" />
                      <span>Upload KK</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleFileChange(g.noKK, e)}
                      />
                    </label>
                  </div>
                </div>

                {/* Members Compact List */}
                <div className="mt-3 divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {g.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {m.nama}{' '}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            · {m.hubunganKeluarga}
                          </span>
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          NIK {maskNik(m.nik, db.syncPrivacy.maskNikInTable)} ·{' '}
                          {calculateAge(m.tanggalLahir)} th
                          {m.domisiliBerbeda ? ` · Domisili: ${m.alamatDomisili}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-semibold ${
                          m.statusWarga === 'Mutasi Keluar'
                            ? 'text-red-600 dark:text-red-400'
                            : m.ktpStatus === 'Terverifikasi'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {m.statusWarga === 'Mutasi Keluar' ? 'Mutasi Keluar' : m.ktpStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card Action Footer — All 3D Futuristic Buttons */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailGroupKK(g.noKK)}
                    className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
                  >
                    <Eye className="h-3.5 w-3.5 text-sky-500" />
                    <span>Lihat Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddMemberModal(g)}
                    className="btn-3d btn-3d-primary px-3 py-1.5 text-[11px]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Tambah Anggota</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={buildWhatsAppUrl(
                      g.kepalaKeluarga?.noHp ?? '',
                      buildKKWhatsAppMessage(g)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-3d btn-3d-emerald px-3 py-1.5 text-[11px]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Kirim WA</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void exportFamilyCardPDF(g, db.profile)}
                    className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
                  >
                    <FileDown className="h-3.5 w-3.5 text-red-500" />
                    <span>PDF KK</span>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* MODE LIHAT DATA KARTU KELUARGA (Full Detail Modal) */}
      <ModalPortal
        open={Boolean(detailGroup)}
        ariaLabel="Mode Lihat Data Kartu Keluarga"
        onClose={() => setDetailGroupKK(null)}
      >
        {detailGroup && (
          <div className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-sky-500/30 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <img
                  src={assetUrl('assets/png/icon-kk.png')}
                  alt=""
                  aria-hidden="true"
                  className="h-11 w-11 shrink-0 object-contain"
                />
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Detail Kartu Keluarga — {detailGroup.kepalaKeluarga?.nama ?? 'Tanpa Kepala'}
                  </h2>
                  <p className="font-mono mt-0.5 text-xs text-sky-600 dark:text-sky-400">
                    No. KK: {detailGroup.noKK} · RT {detailGroup.meta.rt} / RW {detailGroup.meta.rw} ·{' '}
                    {detailGroup.members.length} Anggota Keluarga
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Tutup mode lihat data KK"
                onClick={() => setDetailGroupKK(null)}
                className="btn-3d-icon"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* KK Metadata Columns & Photo */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:col-span-8">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Kepala Keluarga</p>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {detailGroup.kepalaKeluarga?.nama ?? '-'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Jumlah Anggota</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-sky-600 dark:text-sky-400">
                    {detailGroup.members.length} Jiwa
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Status Desil KK</p>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {detailGroup.kepalaKeluarga
                      ? deriveDesilStatus(detailGroup.kepalaKeluarga)
                      : 'Belum Cek Desil'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Alamat KK Berbeda</p>
                  <p className="mt-0.5 font-mono font-bold text-amber-600 dark:text-amber-400">
                    {detailGroup.domisiliBerbedaCount} Orang
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 sm:col-span-4">
                  <p className="text-[11px] text-slate-500">Alamat Rumah / Sekretariat KK</p>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {detailGroup.meta.alamatRumah || detailGroup.kepalaKeluarga?.alamatKtp || '-'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 lg:col-span-4">
                {detailGroup.meta.fotoKKDataUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPhoto({
                        noKK: detailGroup.noKK,
                        src: detailGroup.meta.fotoKKDataUrl!,
                      })
                    }
                    className="group relative h-28 w-full overflow-hidden rounded-xl border border-emerald-400/60"
                  >
                    <img
                      src={detailGroup.meta.fotoKKDataUrl}
                      alt={`Foto KK ${detailGroup.noKK}`}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  </button>
                ) : (
                  <div className="flex h-24 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400 dark:border-slate-700">
                    <ImageIcon className="mb-1 h-5 w-5" />
                    <span>Belum ada foto KK diunggah</span>
                  </div>
                )}
              </div>
            </div>

            {/* Detailed Members Matrix Table (Kolom & Baris) */}
            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Users className="h-4 w-4 text-sky-500" />
                  <span>Tabel Rincian Anggota Keluarga (26 Kolom Database)</span>
                </div>
                <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                  Total: {detailGroup.members.length}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="rt-matrix-table w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900">
                      <th className="px-3 py-2.5">No</th>
                      <th className="px-3 py-2.5">Nama &amp; NIK</th>
                      <th className="px-3 py-2.5">TTL / Umur / JK</th>
                      <th className="px-3 py-2.5">Hubungan &amp; Nikah</th>
                      <th className="px-3 py-2.5">Pekerjaan &amp; Pendidikan</th>
                      <th className="px-3 py-2.5">Domisili &amp; HP</th>
                      <th className="px-3 py-2.5">Bansos / MBG / Bina</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                    {detailGroup.members.map((m, idx) => {
                      const bina = [
                        m.bkb ? 'BKB' : null,
                        m.bkr ? 'BKR' : null,
                        m.bkl ? 'BKL' : null,
                        m.ibuHamil ? 'Ibu Hamil' : null,
                      ]
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5 font-mono">{idx + 1}</td>
                          <td className="px-3 py-2.5">
                            <p className="font-bold text-slate-900 dark:text-white">{m.nama}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {maskNik(m.nik, db.syncPrivacy.maskNikInTable)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p>
                              {m.tempatLahir || '-'}, {formatISOToDDMMYYYY(m.tanggalLahir)}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {calculateAge(m.tanggalLahir)} thn · {m.jenisKelamin}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-sky-700 dark:text-sky-300">
                              {m.hubunganKeluarga}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {m.statusPerkawinan} · {m.agama}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p>{m.pekerjaan || '-'}</p>
                            <p className="text-[11px] text-slate-500">{m.pendidikan || '-'}</p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium">
                              {m.statusDomisili ?? (m.domisiliBerbeda ? 'Non Permanen' : 'Permanen')}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              HP: {m.noHp || '-'}
                              {m.noDarurat ? ` · Darurat: ${m.noDarurat}` : ''}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">
                              {deriveDesilStatus(m)}
                              {m.bansosPrograms.length > 0 ? ` · ${m.bansosPrograms.join(', ')}` : ''}
                            </p>
                            <p className="text-[11px] text-cyan-600 dark:text-cyan-400">
                              {m.mbgRecipient
                                ? `MBG (${m.tempatMbg || m.mbgKategori || 'Aktif'})`
                                : 'Non-MBG'}
                              {bina ? ` · ${bina}` : ''}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabel Iuran Bulanan Periode 1 Tahun (Hanya Lihat — Kepala Keluarga) */}
            {detailGroup.kepalaKeluarga && (
              <KKAnnualDuesReadOnlyTable
                resident={detailGroup.kepalaKeluarga}
                payments={db.payments}
                nominalPerBulan={db.profile.nominalIuranDefault || 50000}
              />
            )}

            <div className="mt-5 flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailGroup;
                  setDetailGroupKK(null);
                  openAddMemberModal(target);
                }}
                className="btn-3d btn-3d-primary px-4 py-2 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Tambah Anggota ke KK Ini (Form 26 Kolom)</span>
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void exportSinglePublicFamilyCardPDF(detailGroup, db.profile)}
                  title="Cetak data keluarga versi umum (hanya Nama, Gender, Alamat Domisili & Alamat KK jika berbeda)"
                  className="btn-3d btn-3d-amber px-4 py-2 text-xs"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak Umum</span>
                </button>
                <button
                  type="button"
                  onClick={() => void exportFamilyCardPDF(detailGroup, db.profile)}
                  className="btn-3d btn-3d-emerald px-4 py-2 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Cetak PDF KK Resmi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailGroupKK(null)}
                  className="btn-3d btn-3d-surface px-4 py-2 text-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Shared Complete 26-Column Resident Form Modal for Adding Member to KK */}
      <ResidentFormModal
        open={Boolean(addTargetKK)}
        db={db}
        editingResident={null}
        lockedKK={addTargetKK}
        onClose={() => setAddTargetKK(null)}
        onSave={(resident) => {
          onAddMemberToKK(resident);
        }}
      />

      {/* Photo KK Lightbox Preview */}
      <ModalPortal
        open={Boolean(previewPhoto)}
        ariaLabel="Pratinjau Foto Kartu Keluarga"
        backdropClassName="bg-slate-950/85"
        onClose={() => setPreviewPhoto(null)}
      >
        {previewPhoto && (
          <div className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <div className="mb-3 flex items-center justify-between text-white">
              <span className="font-mono text-sm font-semibold">Foto KK {previewPhoto.noKK}</span>
              <button
                type="button"
                aria-label="Tutup pratinjau foto KK"
                onClick={() => setPreviewPhoto(null)}
                className="btn-3d-icon"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewPhoto.src}
              alt={`Foto Kartu Keluarga ${previewPhoto.noKK}`}
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
