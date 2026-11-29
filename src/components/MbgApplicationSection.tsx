import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Baby,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileDown,
  FileSpreadsheet,
  HeartHandshake,
  Lock,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  MBGApplicationRecord,
  MbgApplicationStatus,
  MbgIdentityType,
  Resident,
  RTDatabase,
} from '../types/rt';
import {
  calculateAgeInMonths,
  formatISOToDDMMYYYY,
  MBG_CATEGORY_SUBCATEGORIES,
  parseDDMMYYYYToISO,
  validateMBGApplication,
} from '../utils/rtLogic';
import { exportMBGApplicationsPDF, exportMBGApplicationsSheet } from '../services/exporters';
import { ModalPortal } from './ModalPortal';
import { SearchableDropboxInput } from './FuturisticDropbox';

interface MbgApplicationSectionProps {
  db: RTDatabase;
  onSaveApplication: (record: MBGApplicationRecord, isNew: boolean) => void;
  onUpdateStatus: (record: MBGApplicationRecord, status: MbgApplicationStatus) => void;
  onRequestDelete: (record: MBGApplicationRecord) => void;
}

interface MbgDraftState {
  namaPenerima: string;
  tanggalLahir: string;
  gender: '' | 'L' | 'P';
  tipeIdentitas: '' | MbgIdentityType;
  nomorIdentitas: string;
  kategori: string;
  subKategori: string;
  hpht: string;
  namaAnak: string;
  tipeIdentitasAnak: '' | MbgIdentityType;
  nomorIdentitasAnak: string;
  tanggalLahirAnak: string;
  namaIbu: string;
  tipeIdentitasIbu: '' | MbgIdentityType;
  nomorIdentitasIbu: string;
  residentId?: string;
  status: MbgApplicationStatus;
  catatanVerifikasi: string;
}

const EMPTY_DRAFT: MbgDraftState = {
  namaPenerima: '',
  tanggalLahir: '',
  gender: '',
  tipeIdentitas: 'nik',
  nomorIdentitas: '',
  kategori: '',
  subKategori: '',
  hpht: '',
  namaAnak: '',
  tipeIdentitasAnak: 'nik',
  nomorIdentitasAnak: '',
  tanggalLahirAnak: '',
  namaIbu: '',
  tipeIdentitasIbu: 'nik',
  nomorIdentitasIbu: '',
  residentId: undefined,
  status: 'Diajukan',
  catatanVerifikasi: '',
};

const CATEGORY_LIST = Object.keys(MBG_CATEGORY_SUBCATEGORIES);

function formatDateTyping(raw: string): string {
  const cleaned = raw.replace(/[^\d/]/g, '');
  if (cleaned.includes('/')) {
    return cleaned.slice(0, 10);
  }
  const digits = cleaned.slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export const MbgApplicationSection: React.FC<MbgApplicationSectionProps> = ({
  db,
  onSaveApplication,
  onUpdateStatus,
  onRequestDelete,
}) => {
  const applications = db.mbgApplications ?? [];
  const [filterSub, setFilterSub] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MbgDraftState>(EMPTY_DRAFT);
  const [quickPickQuery, setQuickPickQuery] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const residentSuggestions = useMemo(() => {
    return db.residents
      .filter((r) => r.statusWarga !== 'Mutasi Keluar')
      .map((r) => ({
        value: r.id,
        label: r.nama.toUpperCase(),
        sublabel: `NIK ${r.nik} · ${formatISOToDDMMYYYY(r.tanggalLahir)} · ${
          r.jenisKelamin === 'Perempuan' ? 'P' : 'L'
        }`,
      }));
  }, [db.residents]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((a) => {
      if (filterSub !== 'ALL' && a.subKategori !== filterSub) return false;
      if (!q) return true;
      return (
        a.namaPenerima.toLowerCase().includes(q) ||
        a.nomorIdentitas.includes(q) ||
        a.subKategori.toLowerCase().includes(q) ||
        (a.namaAnak ?? '').toLowerCase().includes(q) ||
        (a.namaIbu ?? '').toLowerCase().includes(q)
      );
    });
  }, [applications, filterSub, searchQuery]);

  const counts = useMemo(() => {
    return {
      total: applications.length,
      ibuHamil: applications.filter((a) => a.subKategori === 'Ibu Hamil').length,
      ibuMenyusui: applications.filter((a) => a.subKategori === 'Ibu Menyusui').length,
      balita: applications.filter((a) => a.subKategori === 'Balita').length,
    };
  }, [applications]);

  // Prerequisite flags per user specification
  const isTanggalLahirValidFormat = useMemo(() => {
    return /^\d{2}\/\d{2}\/\d{4}$/.test(draft.tanggalLahir.trim()) &&
      Boolean(parseDDMMYYYYToISO(draft.tanggalLahir.trim()));
  }, [draft.tanggalLahir]);

  const recipientAgeMonths = useMemo(() => {
    if (!isTanggalLahirValidFormat) return null;
    return calculateAgeInMonths(draft.tanggalLahir.trim());
  }, [draft.tanggalLahir, isTanggalLahirValidFormat]);

  const canFillNomorIdentitas = Boolean(
    isTanggalLahirValidFormat && draft.gender && draft.tipeIdentitas
  );

  const canSelectSubKategori = Boolean(
    isTanggalLahirValidFormat && draft.gender && draft.kategori
  );

  const availableSubCategories = useMemo(() => {
    if (!draft.kategori) return [];
    const base = MBG_CATEGORY_SUBCATEGORIES[draft.kategori] ?? [];
    if (draft.gender === 'L') {
      return base.filter((sub) => sub !== 'Ibu Hamil' && sub !== 'Ibu Menyusui');
    }
    return base;
  }, [draft.kategori, draft.gender]);

  const openCreateModal = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setQuickPickQuery('');
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (rec: MBGApplicationRecord) => {
    setEditingId(rec.id);
    setDraft({
      namaPenerima: rec.namaPenerima,
      tanggalLahir: rec.tanggalLahir,
      gender: rec.gender,
      tipeIdentitas: rec.tipeIdentitas,
      nomorIdentitas: rec.nomorIdentitas,
      kategori: rec.kategori,
      subKategori: rec.subKategori,
      hpht: rec.hpht ?? '',
      namaAnak: rec.namaAnak ?? '',
      tipeIdentitasAnak: rec.tipeIdentitasAnak ?? '',
      nomorIdentitasAnak: rec.nomorIdentitasAnak ?? '',
      tanggalLahirAnak: rec.tanggalLahirAnak ?? '',
      namaIbu: rec.namaIbu ?? '',
      tipeIdentitasIbu: rec.tipeIdentitasIbu ?? '',
      nomorIdentitasIbu: rec.nomorIdentitasIbu ?? '',
      residentId: rec.residentId,
      status: rec.status,
      catatanVerifikasi: rec.catatanVerifikasi ?? '',
    });
    setQuickPickQuery('');
    setFormErrors({});
    setModalOpen(true);
  };

  const handleQuickFillResident = (residentId: string) => {
    const r: Resident | undefined = db.residents.find((item) => item.id === residentId);
    if (!r) return;
    const tglDmy = formatISOToDDMMYYYY(r.tanggalLahir);
    const gender: 'L' | 'P' = r.jenisKelamin === 'Perempuan' ? 'P' : 'L';
    const ageMonths = calculateAgeInMonths(r.tanggalLahir);
    const sameKK = db.residents.filter((m) => m.noKK === r.noKK && m.id !== r.id);

    // Smart auto-category detection based on resident profile
    let kategori = '3B (Ibu Hamil, Ibu Menyusui, Balita)';
    let subKategori = '';
    if (ageMonths !== null && ageMonths >= 6 && ageMonths <= 59) {
      subKategori = 'Balita';
    } else if (gender === 'P' && (r.ibuHamil || r.mbgKategori === 'Ibu Hamil')) {
      subKategori = 'Ibu Hamil';
    } else if (gender === 'P' && r.mbgKategori === 'Ibu Menyusui') {
      subKategori = 'Ibu Menyusui';
    } else if (ageMonths !== null && ageMonths >= 60 && ageMonths <= 216) {
      kategori = 'Peserta Didik';
      subKategori = ageMonths <= 144 ? 'SD / MI' : ageMonths <= 180 ? 'SMP / MTs' : 'SMA / SMK / MA';
    }

    // Auto-detect Ibu in same KK for Balita
    const motherCandidate = sameKK.find(
      (m) =>
        m.jenisKelamin === 'Perempuan' &&
        (m.hubunganKeluarga === 'Istri' || m.hubunganKeluarga === 'Kepala Keluarga')
    );

    // Auto-detect Anak (<24 bulan) in same KK for Ibu Menyusui
    const babyCandidate = sameKK.find((m) => {
      const mAge = calculateAgeInMonths(m.tanggalLahir);
      return m.hubunganKeluarga === 'Anak' && mAge !== null && mAge >= 0 && mAge <= 24;
    });

    setDraft((prev) => ({
      ...prev,
      residentId: r.id,
      namaPenerima: r.nama.toUpperCase(),
      tanggalLahir: tglDmy,
      gender,
      tipeIdentitas: 'nik',
      nomorIdentitas: r.nik,
      kategori,
      subKategori,
      namaIbu: subKategori === 'Balita' && motherCandidate ? motherCandidate.nama.toUpperCase() : prev.namaIbu,
      tipeIdentitasIbu: subKategori === 'Balita' && motherCandidate ? 'nik' : prev.tipeIdentitasIbu,
      nomorIdentitasIbu: subKategori === 'Balita' && motherCandidate ? motherCandidate.nik : prev.nomorIdentitasIbu,
      namaAnak: subKategori === 'Ibu Menyusui' && babyCandidate ? babyCandidate.nama.toUpperCase() : prev.namaAnak,
      tipeIdentitasAnak: subKategori === 'Ibu Menyusui' && babyCandidate ? 'nik' : prev.tipeIdentitasAnak,
      nomorIdentitasAnak: subKategori === 'Ibu Menyusui' && babyCandidate ? babyCandidate.nik : prev.nomorIdentitasAnak,
      tanggalLahirAnak:
        subKategori === 'Ibu Menyusui' && babyCandidate
          ? formatISOToDDMMYYYY(babyCandidate.tanggalLahir)
          : prev.tanggalLahirAnak,
    }));
    setQuickPickQuery(`${r.nama.toUpperCase()} (${r.nik})`);
    setFormErrors({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payloadToValidate: Partial<MBGApplicationRecord> = {
      namaPenerima: draft.namaPenerima.trim().toUpperCase(),
      tanggalLahir: draft.tanggalLahir.trim(),
      gender: draft.gender || undefined,
      tipeIdentitas: draft.tipeIdentitas || undefined,
      nomorIdentitas: draft.nomorIdentitas.trim(),
      kategori: draft.kategori.trim(),
      subKategori: draft.subKategori.trim(),
      hpht: draft.subKategori === 'Ibu Hamil' ? draft.hpht.trim() : undefined,
      namaAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.namaAnak.trim().toUpperCase() : undefined,
      tipeIdentitasAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.tipeIdentitasAnak || '' : undefined,
      nomorIdentitasAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.nomorIdentitasAnak.trim() : undefined,
      tanggalLahirAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.tanggalLahirAnak.trim() : undefined,
      namaIbu: draft.subKategori === 'Balita' ? draft.namaIbu.trim().toUpperCase() : undefined,
      tipeIdentitasIbu: draft.subKategori === 'Balita' ? draft.tipeIdentitasIbu || '' : undefined,
      nomorIdentitasIbu:
        draft.subKategori === 'Balita' ? draft.nomorIdentitasIbu.trim() : undefined,
    };

    const validation = validateMBGApplication(payloadToValidate);
    if (!validation.ok) {
      setFormErrors(validation.errors);
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? applications.find((a) => a.id === editingId) : undefined;
    const finalRecord: MBGApplicationRecord = {
      id: editingId ?? `mbg-app-${Date.now()}`,
      namaPenerima: draft.namaPenerima.trim().toUpperCase(),
      tanggalLahir: draft.tanggalLahir.trim(),
      gender: draft.gender as 'L' | 'P',
      tipeIdentitas: draft.tipeIdentitas as MbgIdentityType,
      nomorIdentitas: draft.nomorIdentitas.trim(),
      kategori: draft.kategori.trim(),
      subKategori: draft.subKategori.trim(),
      hpht: draft.subKategori === 'Ibu Hamil' ? draft.hpht.trim() : undefined,
      namaAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.namaAnak.trim().toUpperCase() : undefined,
      tipeIdentitasAnak:
        draft.subKategori === 'Ibu Menyusui' ? (draft.tipeIdentitasAnak as MbgIdentityType) : undefined,
      nomorIdentitasAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.nomorIdentitasAnak.trim() : undefined,
      tanggalLahirAnak:
        draft.subKategori === 'Ibu Menyusui' ? draft.tanggalLahirAnak.trim() : undefined,
      namaIbu: draft.subKategori === 'Balita' ? draft.namaIbu.trim().toUpperCase() : undefined,
      tipeIdentitasIbu:
        draft.subKategori === 'Balita' ? (draft.tipeIdentitasIbu as MbgIdentityType) : undefined,
      nomorIdentitasIbu:
        draft.subKategori === 'Balita' ? draft.nomorIdentitasIbu.trim() : undefined,
      residentId: draft.residentId,
      status: draft.status,
      catatanVerifikasi: draft.catatanVerifikasi.trim() || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    onSaveApplication(finalRecord, !editingId);
    setModalOpen(false);
    setFormErrors({});
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary & Action Bar */}
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-500">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Daftar Pengajuan Penerima MBG (Format Resmi 15 Kolom)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total <strong className="font-mono text-emerald-600 dark:text-emerald-400">{counts.total}</strong> pengajuan ·{' '}
                Ibu Hamil: <strong>{counts.ibuHamil}</strong> · Ibu Menyusui:{' '}
                <strong>{counts.ibuMenyusui}</strong> · Balita: <strong>{counts.balita}</strong>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-3d btn-3d-emerald px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Pengajuan MBG</span>
          </button>
          <button
            type="button"
            onClick={() => exportMBGApplicationsSheet(filteredApps, db.profile)}
            className="btn-3d btn-3d-surface px-3.5 py-2 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            <span>Unduh Sheet 15 Kolom</span>
          </button>
          <button
            type="button"
            onClick={() => exportMBGApplicationsPDF(filteredApps, db.profile)}
            className="btn-3d btn-3d-primary px-3.5 py-2 text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Unduh PDF</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rt-glass-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'Ibu Hamil', 'Ibu Menyusui', 'Balita'].map((sub) => {
            const active = filterSub === sub;
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setFilterSub(sub)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                    : 'border-slate-300 bg-white/80 text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-300'
                }`}
              >
                {sub === 'ALL' ? `Semua (${counts.total})` : sub}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          aria-label="Cari pengajuan MBG"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama penerima, NIK, nama ibu/anak..."
          className="rt-hud-input w-full px-3.5 py-2 text-xs sm:w-72"
        />
      </div>

      {/* Table of 15-Column MBG Applications */}
      <div className="rt-glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/90 dark:border-sky-500/15 dark:bg-slate-950/70">
                <th className="px-4 py-3 font-semibold">Nama Penerima (KAPITAL)</th>
                <th className="px-3 py-3 font-semibold">Tgl Lahir &amp; Gender</th>
                <th className="px-3 py-3 font-semibold">Identitas (NIK)</th>
                <th className="px-3 py-3 font-semibold">Kategori &amp; Sub-Kategori</th>
                <th className="px-3 py-3 font-semibold">Data Khusus (HPHT / Anak / Ibu)</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    Belum ada data pengajuan penerima MBG yang sesuai filter. Klik{' '}
                    <strong>Tambah Pengajuan MBG</strong> untuk mendaftarkan penerima manfaat baru.
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => {
                  const ageMonths = calculateAgeInMonths(app.tanggalLahir);
                  return (
                    <tr
                      key={app.id}
                      className="transition hover:bg-sky-50/50 dark:hover:bg-sky-950/20"
                    >
                      <td className="px-4 py-3">
                        <p className="font-bold tracking-wide text-slate-900 dark:text-white">
                          {app.namaPenerima}
                        </p>
                        {app.catatanVerifikasi && (
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {app.catatanVerifikasi}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {app.tanggalLahir}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {app.gender}
                          {ageMonths !== null && ageMonths >= 0
                            ? ageMonths < 60
                              ? ` · ${ageMonths} bln`
                              : ` · ${Math.floor(ageMonths / 12)} thn`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {app.tipeIdentitas}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-800 dark:text-slate-200">
                          {app.nomorIdentitas}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          {app.subKategori}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {app.kategori}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[11px]">
                        {app.subKategori === 'Ibu Hamil' && (
                          <div className="space-y-0.5 text-rose-700 dark:text-rose-300">
                            <p className="font-semibold">HPHT: {app.hpht || '-'}</p>
                          </div>
                        )}
                        {app.subKategori === 'Ibu Menyusui' && (
                          <div className="space-y-0.5 text-sky-700 dark:text-sky-300">
                            <p className="font-semibold">Anak: {app.namaAnak || '-'}</p>
                            <p className="font-mono text-[10px]">
                              {(app.tipeIdentitasAnak || 'nik').toUpperCase()}:{' '}
                              {app.nomorIdentitasAnak || '-'}
                            </p>
                            <p className="font-mono text-[10px]">
                              Lahir Anak: {app.tanggalLahirAnak || '-'}
                            </p>
                          </div>
                        )}
                        {app.subKategori === 'Balita' && (
                          <div className="space-y-0.5 text-amber-700 dark:text-amber-300">
                            <p className="font-semibold">Ibu: {app.namaIbu || '-'}</p>
                            <p className="font-mono text-[10px]">
                              {(app.tipeIdentitasIbu || 'nik').toUpperCase()}:{' '}
                              {app.nomorIdentitasIbu || '-'}
                            </p>
                          </div>
                        )}
                        {app.subKategori !== 'Ibu Hamil' &&
                          app.subKategori !== 'Ibu Menyusui' &&
                          app.subKategori !== 'Balita' && (
                            <span className="text-slate-400">—</span>
                          )}
                      </td>
                      <td className="px-3 py-3">
                        <select
                          aria-label={`Status pengajuan ${app.namaPenerima}`}
                          value={app.status}
                          onChange={(e) =>
                            onUpdateStatus(app, e.target.value as MbgApplicationStatus)
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                            app.status === 'Terverifikasi'
                              ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : app.status === 'Perlu Perbaikan'
                                ? 'border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                : 'border-sky-400/50 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          <option value="Diajukan">Diajukan</option>
                          <option value="Terverifikasi">Terverifikasi</option>
                          <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Sunting pengajuan ${app.namaPenerima}`}
                            onClick={() => openEditModal(app)}
                            className="rounded-lg border border-slate-300 p-1.5 text-sky-600 hover:bg-sky-50 dark:border-slate-700 dark:text-sky-400 dark:hover:bg-sky-950/50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus pengajuan ${app.namaPenerima}`}
                            onClick={() => onRequestDelete(app)}
                            className="rounded-lg border border-slate-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form Modal: Daftar Pengajuan Penerima MBG (Portal z-[9999]) */}
      <ModalPortal
        open={modalOpen}
        ariaLabel={editingId ? 'Sunting Pengajuan Penerima MBG' : 'Tambah Pengajuan Penerima MBG'}
        onClose={() => setModalOpen(false)}
      >
        <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-sky-500/30 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 dark:border-slate-800">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingId
                  ? 'Sunting Pengajuan Penerima MBG'
                  : 'Form Pengajuan Penerima Manfaat MBG (15 Kolom Resmi)'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Ikuti urutan pengisian: Tanggal Lahir, Gender &amp; Tipe Identitas wajib terisi
                sebelum Nomor Identitas dan Sub-Kategori.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup form pengajuan MBG"
              onClick={() => setModalOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-5">
            {/* Optional Quick Pick from Resident DB */}
            {!editingId && (
              <div className="rounded-xl border border-sky-400/30 bg-sky-500/5 p-3.5">
                <label
                  htmlFor="mbg-quick-resident"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Opsional — Isi Otomatis dari Database Warga RT</span>
                </label>
                <SearchableDropboxInput
                  inputId="mbg-quick-resident"
                  value={quickPickQuery}
                  onChange={setQuickPickQuery}
                  onSelectSuggestion={(item) => handleQuickFillResident(item.value)}
                  suggestions={residentSuggestions}
                  headerLabel="Pilih warga untuk mengisi otomatis data MBG"
                  placeholder="Ketik nama / NIK warga dari database RT, atau isi manual di bawah..."
                  ariaLabel="Pilih warga dari database RT untuk pengajuan MBG"
                />
              </div>
            )}

            {/* Section 1: Data Utama Penerima Manfaat (Kolom 1 - 7) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* 1. Nama Penerima Manfaat */}
              <div className="sm:col-span-2">
                <label htmlFor="mbg-nama" className="mb-1 block text-xs font-semibold">
                  1. Nama Penerima Manfaat (HURUF KAPITAL) *
                </label>
                <input
                  id="mbg-nama"
                  type="text"
                  required
                  value={draft.namaPenerima}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, namaPenerima: e.target.value.toUpperCase() }))
                  }
                  placeholder="Contoh: SRI WAHYUNI"
                  className="rt-hud-input w-full px-3 py-2 text-sm font-semibold uppercase tracking-wide"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Tuliskan nama penerima manfaat dengan menggunakan huruf kapital (Contoh: SRI WAHYUNI) · WAJIB DIISI
                </p>
                {formErrors.namaPenerima && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {formErrors.namaPenerima}
                  </p>
                )}
              </div>

              {/* 2. Tanggal Lahir DD/MM/YYYY */}
              <div>
                <label htmlFor="mbg-tgl-lahir" className="mb-1 block text-xs font-semibold">
                  2. Tanggal Lahir (DD/MM/YYYY) *
                </label>
                <input
                  id="mbg-tgl-lahir"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={draft.tanggalLahir}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, tanggalLahir: formatDateTyping(e.target.value) }))
                  }
                  placeholder="Contoh: 01/01/2000"
                  className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Format DD/MM/YYYY, usia min. 6 bulan, untuk &quot;Balita&quot; max. 59 bulan.
                  {recipientAgeMonths !== null && recipientAgeMonths >= 0 && (
                    <span className="ml-1 font-mono font-semibold text-sky-600 dark:text-sky-400">
                      (Terdeteksi: {recipientAgeMonths} bln / {Math.floor(recipientAgeMonths / 12)} thn)
                    </span>
                  )}
                </p>
                {formErrors.tanggalLahir && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {formErrors.tanggalLahir}
                  </p>
                )}
              </div>

              {/* 3. Gender */}
              <div>
                <label htmlFor="mbg-gender" className="mb-1 block text-xs font-semibold">
                  3. Gender Penerima Manfaat *
                </label>
                <select
                  id="mbg-gender"
                  required
                  value={draft.gender}
                  onChange={(e) => {
                    const nextGender = e.target.value as '' | 'L' | 'P';
                    setDraft((p) => ({
                      ...p,
                      gender: nextGender,
                      subKategori:
                        nextGender === 'L' &&
                        (p.subKategori === 'Ibu Hamil' || p.subKategori === 'Ibu Menyusui')
                          ? ''
                          : p.subKategori,
                    }));
                  }}
                  className="rt-hud-input w-full px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih (L / P) --</option>
                  <option value="L">L</option>
                  <option value="P">P</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Pilih gender penerima manfaat: hanya L atau P · WAJIB DIISI
                </p>
                {formErrors.gender && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">{formErrors.gender}</p>
                )}
              </div>

              {/* 4. Tipe Identitas */}
              <div>
                <label htmlFor="mbg-tipe-id" className="mb-1 block text-xs font-semibold">
                  4. Tipe Identitas Penerima Manfaat *
                </label>
                <select
                  id="mbg-tipe-id"
                  required
                  value={draft.tipeIdentitas || 'nik'}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, tipeIdentitas: e.target.value as MbgIdentityType }))
                  }
                  className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
                >
                  <option value="nik">nik</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Tipe identitas penerima manfaat: hanya nik · WAJIB DIISI
                </p>
                {formErrors.tipeIdentitas && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {formErrors.tipeIdentitas}
                  </p>
                )}
              </div>

              {/* 5. Nomor Identitas */}
              <div>
                <label
                  htmlFor="mbg-no-id"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold"
                >
                  <span>5. Nomor Identitas Penerima Manfaat *</span>
                  {!canFillNomorIdentitas && <Lock className="h-3 w-3 text-amber-500" />}
                </label>
                <input
                  id="mbg-no-id"
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  required
                  disabled={!canFillNomorIdentitas}
                  value={draft.nomorIdentitas}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, nomorIdentitas: e.target.value.replace(/\D/g, '') }))
                  }
                  placeholder={
                    canFillNomorIdentitas
                      ? 'Masukkan 16 digit NIK penerima'
                      : 'Isi Tgl Lahir, Gender & Tipe Identitas dahulu'
                  }
                  className="rt-hud-input w-full px-3 py-2 font-mono text-sm disabled:cursor-not-allowed disabled:opacity-55"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Pastikan kolom &quot;tanggal_lahir&quot;, &quot;gender&quot;, dan &quot;type&quot; terisi terlebih dahulu · 16 digit angka
                </p>
                {formErrors.nomorIdentitas && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {formErrors.nomorIdentitas}
                  </p>
                )}
              </div>

              {/* 6. Kategori Kelompok */}
              <div>
                <label htmlFor="mbg-kategori" className="mb-1 block text-xs font-semibold">
                  6. Kategori Kelompok Penerima Manfaat *
                </label>
                <select
                  id="mbg-kategori"
                  required
                  value={draft.kategori}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      kategori: e.target.value,
                      subKategori: '',
                    }))
                  }
                  className="rt-hud-input w-full px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Kategori Kelompok --</option>
                  {CATEGORY_LIST.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Pilih dropdown kategori kelompok penerima manfaat · WAJIB DIISI
                </p>
                {formErrors.kategori && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {formErrors.kategori}
                  </p>
                )}
              </div>

              {/* 7. Sub-Kategori */}
              <div>
                <label
                  htmlFor="mbg-subkategori"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold"
                >
                  <span>7. Sub-Kategori Penerima Manfaat *</span>
                  {!canSelectSubKategori && <Lock className="h-3 w-3 text-amber-500" />}
                </label>
                <select
                  id="mbg-subkategori"
                  required
                  disabled={!canSelectSubKategori}
                  value={draft.subKategori}
                  onChange={(e) => setDraft((p) => ({ ...p, subKategori: e.target.value }))}
                  className="rt-hud-input w-full px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <option value="">
                    {canSelectSubKategori
                      ? '-- Pilih Sub-Kategori --'
                      : 'Isi Tgl Lahir, Gender & Kategori dahulu'}
                  </option>
                  {availableSubCategories.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Pastikan kolom &quot;tanggal_lahir&quot;, &quot;gender&quot;, dan &quot;kategori&quot; terisi terlebih dahulu · WAJIB DIISI
                </p>
                {formErrors.subKategori && (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {formErrors.subKategori}
                  </p>
                )}
              </div>
            </div>

            {/* Section 2A: Khusus Sub-Kategori "Ibu Hamil" (Kolom 8) */}
            {draft.subKategori === 'Ibu Hamil' && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/5 p-4">
                <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  <HeartHandshake className="h-4 w-4" />
                  <span>Wajib Diisi — Khusus Sub-Kategori &quot;Ibu Hamil&quot;</span>
                </h4>
                <div>
                  <label htmlFor="mbg-hpht" className="mb-1 block text-xs font-semibold">
                    8. Tanggal Hari Pertama Haid Terakhir / HPHT (DD/MM/YYYY) *
                  </label>
                  <input
                    id="mbg-hpht"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={draft.hpht}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, hpht: formatDateTyping(e.target.value) }))
                    }
                    placeholder="Contoh: 02/06/2026"
                    className="rt-hud-input w-full max-w-sm px-3 py-2 font-mono text-sm"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Format &quot;DD/MM/YYYY&quot;, maksimal 11 bulan ke belakang (Contoh: 02/06/2026) · WAJIB DIISI
                  </p>
                  {formErrors.hpht && (
                    <p className="mt-1 text-[11px] font-semibold text-red-500">{formErrors.hpht}</p>
                  )}
                </div>
              </div>
            )}

            {/* Section 2B: Khusus Sub-Kategori "Ibu Menyusui" (Kolom 9 - 12) */}
            {draft.subKategori === 'Ibu Menyusui' && (
              <div className="rounded-xl border border-sky-400/40 bg-sky-500/5 p-4">
                <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  <Baby className="h-4 w-4" />
                  <span>Wajib Diisi — Khusus Sub-Kategori &quot;Ibu Menyusui&quot;</span>
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="mbg-nama-anak" className="mb-1 block text-xs font-semibold">
                      9. Nama Anak (HURUF KAPITAL) *
                    </label>
                    <input
                      id="mbg-nama-anak"
                      type="text"
                      required
                      value={draft.namaAnak}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, namaAnak: e.target.value.toUpperCase() }))
                      }
                      placeholder="Contoh: NAOMI"
                      className="rt-hud-input w-full px-3 py-2 text-sm font-semibold uppercase"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tuliskan nama anak dengan huruf kapital (Contoh: NAOMI)
                    </p>
                    {formErrors.namaAnak && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.namaAnak}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="mbg-tipe-id-anak" className="mb-1 block text-xs font-semibold">
                      10. Tipe Identitas Anak *
                    </label>
                    <select
                      id="mbg-tipe-id-anak"
                      required
                      value={draft.tipeIdentitasAnak || 'nik'}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          tipeIdentitasAnak: e.target.value as MbgIdentityType,
                        }))
                      }
                      className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
                    >
                      <option value="nik">nik</option>
                    </select>
                    {formErrors.tipeIdentitasAnak && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.tipeIdentitasAnak}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="mbg-no-id-anak"
                      className="mb-1 flex items-center gap-1.5 text-xs font-semibold"
                    >
                      <span>11. Nomor Identitas Anak (NIK 16 Digit) *</span>
                      {!draft.tipeIdentitasAnak && <Lock className="h-3 w-3 text-amber-500" />}
                    </label>
                    <input
                      id="mbg-no-id-anak"
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      required
                      disabled={!draft.tipeIdentitasAnak}
                      value={draft.nomorIdentitasAnak}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          nomorIdentitasAnak: e.target.value.replace(/\D/g, ''),
                        }))
                      }
                      placeholder={
                        draft.tipeIdentitasAnak
                          ? 'Masukkan 16 digit NIK anak'
                          : 'Pilih Tipe Identitas Anak dahulu'
                      }
                      className="rt-hud-input w-full px-3 py-2 font-mono text-sm disabled:cursor-not-allowed disabled:opacity-55"
                    />
                    {formErrors.nomorIdentitasAnak && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.nomorIdentitasAnak}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="mbg-tgl-anak" className="mb-1 block text-xs font-semibold">
                      12. Tanggal Lahir Anak (DD/MM/YYYY) *
                    </label>
                    <input
                      id="mbg-tgl-anak"
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={draft.tanggalLahirAnak}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          tanggalLahirAnak: formatDateTyping(e.target.value),
                        }))
                      }
                      placeholder="Contoh: 01/01/2026"
                      className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Format &quot;DD/MM/YYYY&quot;, maksimal 2 tahun ke belakang (Contoh: 01/01/2026)
                    </p>
                    {formErrors.tanggalLahirAnak && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.tanggalLahirAnak}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Section 2C: Khusus Sub-Kategori "Balita" (Kolom 13 - 15) */}
            {draft.subKategori === 'Balita' && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/5 p-4">
                <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <Baby className="h-4 w-4" />
                  <span>Wajib Diisi — Khusus Sub-Kategori &quot;Balita&quot;</span>
                </h4>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="mbg-nama-ibu" className="mb-1 block text-xs font-semibold">
                      13. Nama Ibu (HURUF KAPITAL) *
                    </label>
                    <input
                      id="mbg-nama-ibu"
                      type="text"
                      required
                      value={draft.namaIbu}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, namaIbu: e.target.value.toUpperCase() }))
                      }
                      placeholder="Contoh: SRI WAHYUNI"
                      className="rt-hud-input w-full px-3 py-2 text-sm font-semibold uppercase"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tuliskan nama ibu dengan huruf kapital (Contoh: SRI WAHYUNI)
                    </p>
                    {formErrors.namaIbu && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.namaIbu}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="mbg-tipe-id-ibu" className="mb-1 block text-xs font-semibold">
                      14. Tipe Identitas Ibu *
                    </label>
                    <select
                      id="mbg-tipe-id-ibu"
                      required
                      value={draft.tipeIdentitasIbu || 'nik'}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          tipeIdentitasIbu: e.target.value as MbgIdentityType,
                        }))
                      }
                      className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
                    >
                      <option value="nik">nik</option>
                    </select>
                    {formErrors.tipeIdentitasIbu && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.tipeIdentitasIbu}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="mbg-no-id-ibu"
                      className="mb-1 flex items-center gap-1.5 text-xs font-semibold"
                    >
                      <span>15. Nomor Identitas Ibu (NIK 16 Digit) *</span>
                      {!draft.tipeIdentitasIbu && <Lock className="h-3 w-3 text-amber-500" />}
                    </label>
                    <input
                      id="mbg-no-id-ibu"
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      required
                      disabled={!draft.tipeIdentitasIbu}
                      value={draft.nomorIdentitasIbu}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          nomorIdentitasIbu: e.target.value.replace(/\D/g, ''),
                        }))
                      }
                      placeholder={
                        draft.tipeIdentitasIbu
                          ? 'Masukkan 16 digit NIK ibu'
                          : 'Pilih Tipe Identitas Ibu dahulu'
                      }
                      className="rt-hud-input w-full px-3 py-2 font-mono text-sm disabled:cursor-not-allowed disabled:opacity-55"
                    />
                    {formErrors.nomorIdentitasIbu && (
                      <p className="mt-1 text-[11px] font-semibold text-red-500">
                        {formErrors.nomorIdentitasIbu}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Status & Notes */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="mbg-status" className="mb-1 block text-xs font-semibold">
                  Status Verifikasi Pengajuan
                </label>
                <select
                  id="mbg-status"
                  value={draft.status}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, status: e.target.value as MbgApplicationStatus }))
                  }
                  className="rt-hud-input w-full px-3 py-2 text-xs"
                >
                  <option value="Diajukan">Diajukan</option>
                  <option value="Terverifikasi">Terverifikasi</option>
                  <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                </select>
              </div>
              <div>
                <label htmlFor="mbg-catatan" className="mb-1 block text-xs font-semibold">
                  Catatan Petugas (Opsional)
                </label>
                <input
                  id="mbg-catatan"
                  type="text"
                  value={draft.catatanVerifikasi}
                  onChange={(e) => setDraft((p) => ({ ...p, catatanVerifikasi: e.target.value }))}
                  placeholder="Mis. Posyandu Melati / Verifikasi Bidan Desa..."
                  className="rt-hud-input w-full px-3 py-2 text-xs"
                />
              </div>
            </div>

            {Object.keys(formErrors).length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">Periksa kembali isian yang belum sesuai ketentuan MBG:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {Object.values(formErrors).map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-3d btn-3d-surface px-4 py-2 text-xs"
              >
                Batal
              </button>
              <button type="submit" className="btn-3d btn-3d-emerald px-5 py-2 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{editingId ? 'Simpan Perubahan' : 'Simpan Pengajuan MBG'}</span>
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>
    </div>
  );
};
