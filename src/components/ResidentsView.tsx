import React, { useEffect, useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  HandHeart,
  Home,
  Layers,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AgeCategory,
  BenefitFilterKey,
  KtpStatus,
  Resident,
  ResidentFilterState,
  RTDatabase,
  SearchField,
} from '../types/rt';
import {
  AGE_CATEGORIES,
  calculateAge,
  countFamilyMembersByKK,
  deriveDesilStatus,
  filterResidents,
  formatISOToDDMMYYYY,
  getAgeCategory,
  getKepalaKeluargaKKOptions,
  maskNik,
  parseBatchResidents,
  RESIDENT_26_HEADERS,
} from '../utils/rtLogic';
import {
  exportPublicResidentsPDF,
  exportResidentsBatchTemplateCSV,
  exportResidentsDoc,
  exportResidentsPDF,
  exportResidentsSheet,
} from '../services/exporters';
import { ModalPortal } from './ModalPortal';
import { FuturisticDropbox, SearchableDropboxInput } from './FuturisticDropbox';
import { KKAnnualDuesReadOnlyTable } from './KKAnnualDuesReadOnlyTable';
import { ResidentFormModal } from './ResidentFormModal';

type ResidentDisplayMode = 'all' | 'kepala_keluarga' | 'anggota_keluarga' | 'domisili_berbeda';

const DISPLAY_MODE_OPTIONS: { key: ResidentDisplayMode; label: string }[] = [
  { key: 'all', label: 'Semua Warga' },
  { key: 'kepala_keluarga', label: 'Kepala Keluarga' },
  { key: 'anggota_keluarga', label: 'Anggota Keluarga' },
  { key: 'domisili_berbeda', label: 'Alamat KK Berbeda' },
];

interface ResidentsViewProps {
  db: RTDatabase;
  initialSelectedResidentId?: string | null;
  onConsumeInitialResident?: () => void;
  onSaveResident: (resident: Resident, isNew: boolean) => void;
  onBatchAddResidents: (residents: Resident[]) => void;
  onRequestDeleteResident: (resident: Resident) => void;
  onQuickVerifyKtp: (resident: Resident, nextStatus: KtpStatus) => void;
}

const BENEFIT_OPTIONS: { key: BenefitFilterKey; label: string }[] = [
  { key: 'kepala_keluarga', label: 'Kepala Keluarga' },
  { key: 'domisili_berbeda', label: 'Alamat Kartu Keluarga Berbeda' },
  { key: 'bansos_any', label: 'Penerima Bansos' },
  { key: 'mbg', label: 'Penerima MBG' },
  { key: 'ktp_verified', label: 'KTP Terverifikasi' },
  { key: 'ktp_pending', label: 'KTP Belum Verifikasi' },
  { key: 'mutasi_masuk', label: 'Mutasi Masuk' },
  { key: 'mutasi_keluar', label: 'Mutasi Keluar' },
];

const DEFAULT_BATCH_26_SAMPLE = [
  RESIDENT_26_HEADERS.join('\t'),
  [
    '3275011204950021',
    '3275010101190001',
    'DIMAS SAPUTRA',
    'Bekasi',
    '12/04/1995',
    'Laki-laki',
    'Islam',
    'Belum Kawin',
    'Desainer Grafis',
    'S1',
    'Blok A No. 04',
    'Permanen',
    'Tidak',
    '081234500112',
    '081211223399',
    'Non-Desil',
    '',
    'Tidak',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    'Sehat',
    '01/02/2026',
    'Warga tambahan',
  ].join('\t'),
].join('\n');

export const ResidentsView: React.FC<ResidentsViewProps> = ({
  db,
  initialSelectedResidentId,
  onConsumeInitialResident,
  onSaveResident,
  onBatchAddResidents,
  onRequestDeleteResident,
  onQuickVerifyKtp,
}) => {
  const [searchField, setSearchField] = useState<SearchField>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [displayMode, setDisplayMode] = useState<ResidentDisplayMode>('all');
  const [filters, setFilters] = useState<ResidentFilterState>({
    minAge: '',
    maxAge: '',
    ageCategories: [],
    benefitKeys: [],
    bansosPrograms: [],
    mbgCategories: [],
  });

  const [detailResident, setDetailResident] = useState<Resident | null>(null);

  useEffect(() => {
    if (!initialSelectedResidentId) return;
    const found = db.residents.find((r) => r.id === initialSelectedResidentId);
    if (found) {
      setSearchField('nama');
      setSearchQuery(found.nama);
      setDetailResident(found);
    }
    onConsumeInitialResident?.();
  }, [initialSelectedResidentId, db.residents, onConsumeInitialResident]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingResident, setEditingResident] = useState<Resident | null>(null);

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState(DEFAULT_BATCH_26_SAMPLE);
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);

  // Hitung jumlah anggota per Nomor KK dari seluruh database warga (acuan 1 Kartu Keluarga)
  const kkMemberCounts = useMemo(
    () => countFamilyMembersByKK(db.residents),
    [db.residents]
  );

  // Direktori Kartu Keluarga berdasarkan kesamaan Nomor KK
  const kkDirectory = useMemo(() => {
    const map = new Map<string, { noKK: string; kepalaNama: string; alamat: string; members: Resident[] }>();
    for (const r of db.residents) {
      const kk = r.noKK?.trim();
      if (!kk) continue;
      const entry = map.get(kk);
      if (!entry) {
        map.set(kk, {
          noKK: kk,
          kepalaNama: r.hubunganKeluarga === 'Kepala Keluarga' ? r.nama : '',
          alamat: r.alamatKtp || r.alamatDomisili,
          members: [r],
        });
      } else {
        entry.members.push(r);
        if (r.hubunganKeluarga === 'Kepala Keluarga' && !entry.kepalaNama) {
          entry.kepalaNama = r.nama;
        }
      }
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        kepalaNama: item.kepalaNama || item.members[0]?.nama || 'Tanpa Kepala Keluarga',
        members: [...item.members].sort((a, b) => {
          if (a.hubunganKeluarga === 'Kepala Keluarga') return -1;
          if (b.hubunganKeluarga === 'Kepala Keluarga') return 1;
          return a.tanggalLahir.localeCompare(b.tanggalLahir);
        }),
      }))
      .sort((a, b) => a.noKK.localeCompare(b.noKK));
  }, [db.residents]);

  const detailFamilyMembers = useMemo(() => {
    if (!detailResident) return [];
    const entry = kkDirectory.find((k) => k.noKK === detailResident.noKK);
    return entry?.members ?? [detailResident];
  }, [detailResident, kkDirectory]);

  // Pilihan otomatis Dropbox khusus Kepala Keluarga (untuk pencarian KK & input data warga)
  const kepalaKeluargaKKOptions = useMemo(() => {
    return getKepalaKeluargaKKOptions(db.residents).map((opt) => ({
      value: opt.noKK,
      label: opt.kepalaNama,
      sublabel: `No. KK ${opt.noKK} · ${opt.memberCount} anggota`,
      alamat: opt.alamat,
    }));
  }, [db.residents]);

  const searchSuggestions = useMemo(() => {
    if (searchField === 'noKK') {
      return kepalaKeluargaKKOptions.map(({ value, label, sublabel }) => ({
        value,
        label,
        sublabel,
      }));
    }

    const seen = new Set<string>();
    const items: { value: string; label: string; sublabel?: string }[] = [];
    const pushUnique = (val: string, label: string, sublabel?: string) => {
      const clean = val.trim();
      if (!clean) return;
      const key = `${clean.toLowerCase()}::${label.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ value: clean, label, sublabel });
    };

    for (const r of db.residents) {
      switch (searchField) {
        case 'nama':
          pushUnique(r.nama, r.nama, `KK ${r.noKK} · ${r.hubunganKeluarga}`);
          break;
        case 'nik':
          pushUnique(r.nik, maskNik(r.nik, db.syncPrivacy.maskNikInTable), r.nama);
          break;
        case 'alamat':
          pushUnique(r.alamatDomisili || r.alamatKtp, r.alamatDomisili || r.alamatKtp, r.nama);
          break;
        case 'pekerjaan':
          if (r.pekerjaan) pushUnique(r.pekerjaan, r.pekerjaan);
          break;
        case 'noHp':
          if (r.noHp) pushUnique(r.noHp, r.noHp, r.nama);
          break;
        case 'all':
        default:
          pushUnique(
            r.nama,
            r.nama,
            `NIK ${maskNik(r.nik, db.syncPrivacy.maskNikInTable)} · KK ${r.noKK}`
          );
          break;
      }
    }
    return items;
  }, [db.residents, db.syncPrivacy.maskNikInTable, searchField, kepalaKeluargaKKOptions]);

  const activeAgeCount =
    filters.ageCategories.length +
    (filters.minAge.trim() !== '' || filters.maxAge.trim() !== '' ? 1 : 0);

  const ageSummary = useMemo(() => {
    const parts: string[] = [];
    if (filters.minAge || filters.maxAge) {
      parts.push(`${filters.minAge || '0'}–${filters.maxAge || '∞'} thn`);
    }
    if (filters.ageCategories.length === 1) {
      parts.push(filters.ageCategories[0]);
    } else if (filters.ageCategories.length > 1) {
      parts.push(`${filters.ageCategories.length} kategori`);
    }
    return parts.length > 0 ? `Umur: ${parts.join(', ')}` : 'Filter Umur';
  }, [filters.minAge, filters.maxAge, filters.ageCategories]);

  const benefitSummary = useMemo(() => {
    if (filters.benefitKeys.length === 0) return 'Penerima Manfaat';
    if (filters.benefitKeys.length === 1) {
      const found = BENEFIT_OPTIONS.find((o) => o.key === filters.benefitKeys[0]);
      return found?.label ?? 'Penerima Manfaat';
    }
    return `Manfaat (${filters.benefitKeys.length})`;
  }, [filters.benefitKeys]);

  const bansosSummary = useMemo(() => {
    if (filters.bansosPrograms.length === 0) return 'Bansos Spesifik';
    if (filters.bansosPrograms.length === 1) return filters.bansosPrograms[0];
    return `Bansos (${filters.bansosPrograms.length})`;
  }, [filters.bansosPrograms]);

  const hasAnyActiveFilter =
    Boolean(searchQuery.trim()) ||
    searchField !== 'all' ||
    displayMode !== 'all' ||
    activeAgeCount > 0 ||
    filters.benefitKeys.length > 0 ||
    filters.bansosPrograms.length > 0;

  const filtered = useMemo(() => {
    const base = filterResidents(db.residents, searchField, searchQuery, filters);
    switch (displayMode) {
      case 'kepala_keluarga':
        return base.filter((r) => r.hubunganKeluarga === 'Kepala Keluarga');
      case 'anggota_keluarga':
        return base.filter((r) => r.hubunganKeluarga !== 'Kepala Keluarga');
      case 'domisili_berbeda':
        return base.filter((r) => r.domisiliBerbeda);
      case 'all':
      default:
        return base;
    }
  }, [db.residents, searchField, searchQuery, filters, displayMode]);

  const toggleAgeCategory = (cat: AgeCategory) => {
    setFilters((prev) => ({
      ...prev,
      ageCategories: prev.ageCategories.includes(cat)
        ? prev.ageCategories.filter((c) => c !== cat)
        : [...prev.ageCategories, cat],
    }));
  };

  const toggleBenefitKey = (key: BenefitFilterKey) => {
    setFilters((prev) => ({
      ...prev,
      benefitKeys: prev.benefitKeys.includes(key)
        ? prev.benefitKeys.filter((k) => k !== key)
        : [...prev.benefitKeys, key],
    }));
  };

  const toggleBansosFilter = (prog: string) => {
    setFilters((prev) => ({
      ...prev,
      bansosPrograms: prev.bansosPrograms.includes(prog)
        ? prev.bansosPrograms.filter((p) => p !== prog)
        : [...prev.bansosPrograms, prog],
    }));
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setSearchField('all');
    setDisplayMode('all');
    setFilters({
      minAge: '',
      maxAge: '',
      ageCategories: [],
      benefitKeys: [],
      bansosPrograms: [],
      mbgCategories: [],
    });
  };

  const openAddModal = () => {
    setEditingResident(null);
    setModalOpen(true);
  };

  const openEditModal = (r: Resident) => {
    setEditingResident(r);
    setModalOpen(true);
  };

  const handleBatchFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBatchText(reader.result);
        setBatchFeedback(`File "${file.name}" dimuat. Klik "Proses Impor Batch" untuk menyimpan.`);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleBatchImport = () => {
    const parsed = parseBatchResidents(batchText);
    if (parsed.valid.length === 0) {
      setBatchFeedback(
        parsed.errors.length > 0
          ? `Gagal impor: ${parsed.errors.map((e) => `Baris ${e.line}: ${e.message}`).join(' | ')}`
          : 'Tidak ada baris valid untuk diimpor.'
      );
      return;
    }
    const now = new Date().toISOString();
    const created: Resident[] = parsed.valid.map((item, idx) => ({
      ...item,
      id: `res-batch-${Date.now()}-${idx}`,
      createdAt: now,
      updatedAt: now,
    }));
    onBatchAddResidents(created);
    setBatchFeedback(
      `Berhasil mengimpor ${created.length} warga baru.${parsed.errors.length > 0 ? ` (${parsed.errors.length} baris dilewati karena format tidak valid).` : ''}`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 xl:flex-row xl:items-center">
        <div className="flex min-w-0 items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-warga.png')}
            alt="Ikon Data Warga"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(14,165,233,0.32)]"
          />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Data Warga &amp; Verifikasi KTP
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Pendataan warga domisili RT {db.profile.nomorRT} / RW {db.profile.nomorRW} ·{' '}
              <strong className="font-mono text-sky-600 dark:text-sky-400">{filtered.length}</strong> dari{' '}
              <strong className="font-mono text-slate-700 dark:text-slate-200">{db.residents.length}</strong> warga ·{' '}
              <strong className="font-mono text-slate-700 dark:text-slate-200">{kkDirectory.length}</strong> KK
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddModal}
            className="btn-3d btn-3d-primary px-3 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Warga</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBatchFeedback(null);
              setBatchOpen(true);
            }}
            className="btn-3d btn-3d-emerald px-3 py-2 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Input Batch</span>
          </button>
          <button
            type="button"
            onClick={() => void exportPublicResidentsPDF(filtered, db.profile)}
            title="Cetak daftar untuk umum: hanya Nama, Gender, Alamat Domisili & Alamat KK jika berbeda"
            className="btn-3d btn-3d-amber px-3 py-2 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak Umum</span>
          </button>
          <button
            type="button"
            onClick={() => void exportResidentsPDF(filtered, db.profile, db.syncPrivacy.maskNikInTable)}
            className="btn-3d btn-3d-surface px-2.5 py-2 text-xs"
          >
            <FileText className="h-3.5 w-3.5 text-red-500" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void exportResidentsDoc(filtered, db.profile, db.syncPrivacy.maskNikInTable)}
            className="btn-3d btn-3d-surface px-2.5 py-2 text-xs"
          >
            <FileText className="h-3.5 w-3.5 text-sky-500" />
            <span>DOC</span>
          </button>
          <button
            type="button"
            onClick={() => exportResidentsSheet(filtered, db.profile, db.syncPrivacy.maskNikInTable)}
            className="btn-3d btn-3d-surface px-2.5 py-2 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            <span>Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-3d btn-3d-surface px-2.5 py-2 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak</span>
          </button>
        </div>
      </div>

      {/* Compact Futuristic Search & Dropbox Filter Command Bar */}
      <div className="rt-glass-panel relative z-20 space-y-3 rounded-2xl p-4">
        {/* Row 1: Field Selector Dropbox + Manual Typeable Search Dropbox */}
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <div className="shrink-0">
            <label htmlFor="resident-search-dropbox" className="sr-only">
              Pilih Kriteria Pencarian
            </label>
            <select
              id="resident-search-dropbox"
              value={searchField}
              onChange={(e) => setSearchField(e.target.value as SearchField)}
              className="rt-hud-input w-full px-3.5 py-2.5 text-xs font-semibold md:w-auto"
            >
              <option value="all">Cari di: Semua Data</option>
              <option value="nama">Cari di: Nama Warga</option>
              <option value="nik">Cari di: NIK (16 Digit)</option>
              <option value="noKK">Cari di: Nomor KK</option>
              <option value="alamat">Cari di: Alamat / Domisili</option>
              <option value="pekerjaan">Cari di: Pekerjaan</option>
              <option value="noHp">Cari di: No HP / Darurat</option>
            </select>
          </div>

          <SearchableDropboxInput
            value={searchQuery}
            onChange={setSearchQuery}
            suggestions={searchSuggestions}
            headerLabel={
              searchField === 'noKK'
                ? 'Dropbox Pilihan Otomatis — Khusus Kepala Keluarga'
                : 'Ketik langsung atau pilih dari Dropbox'
            }
            ariaLabel="Pencarian manual atau pilih dari Dropbox"
            placeholder={
              searchField === 'noKK'
                ? 'Ketik No. KK atau pilih Kepala Keluarga dari Dropbox...'
                : `Ketik manual atau pilih dari Dropbox (${searchField === 'all' ? 'semua data' : searchField})...`
            }
          />
        </div>

        {/* Row 2: Compact Filter Dropboxes (Tampilkan Data, Umur, Penerima Manfaat, Bansos Spesifik) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-sky-500/15">
          <div className="flex flex-wrap items-center gap-2">
            {/* Tampilkan Data Dropbox */}
            <div className="inline-flex items-center gap-1.5">
              <label
                htmlFor="resident-display-dropbox"
                className="sr-only"
              >
                Tampilkan Data
              </label>
              <select
                id="resident-display-dropbox"
                value={displayMode}
                onChange={(e) => setDisplayMode(e.target.value as ResidentDisplayMode)}
                className={`rt-dropbox-trigger ${displayMode !== 'all' ? 'rt-dropbox-trigger-active' : ''}`}
              >
                {DISPLAY_MODE_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    Tampilkan: {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Umur Dropbox (Rentang + Kategori Multi-Pilihan) */}
            <FuturisticDropbox
              id="dropbox-filter-umur"
              label="Filter Umur"
              summary={ageSummary}
              activeCount={activeAgeCount}
              icon={<SlidersHorizontal className="h-3.5 w-3.5 text-sky-500" />}
              panelWidthClass="w-72"
            >
              <div className="space-y-3 p-3.5">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Rentang Umur (Tahun)
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={120}
                      aria-label="Umur minimum"
                      placeholder="Min"
                      value={filters.minAge}
                      onChange={(e) => setFilters((p) => ({ ...p, minAge: e.target.value }))}
                      className="rt-hud-input w-full px-2.5 py-1.5 font-mono text-xs"
                    />
                    <span className="text-xs text-slate-400">–</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      aria-label="Umur maksimum"
                      placeholder="Max"
                      value={filters.maxAge}
                      onChange={(e) => setFilters((p) => ({ ...p, maxAge: e.target.value }))}
                      className="rt-hud-input w-full px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Kategori Umur (bisa pilih beberapa)
                  </p>
                  <div className="space-y-1">
                    {AGE_CATEGORIES.map((cat) => {
                      const active = filters.ageCategories.includes(cat);
                      return (
                        <label
                          key={cat}
                          className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                            active
                              ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <span>{cat}</span>
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleAgeCategory(cat)}
                            className="h-3.5 w-3.5 accent-sky-500"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                {activeAgeCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((p) => ({ ...p, minAge: '', maxAge: '', ageCategories: [] }))
                    }
                    className="w-full rounded-lg border border-slate-200 py-1.5 text-[11px] font-semibold text-slate-500 hover:text-sky-600 dark:border-slate-800 dark:text-slate-400"
                  >
                    Bersihkan Filter Umur
                  </button>
                )}
              </div>
            </FuturisticDropbox>

            {/* Penerima Manfaat & Penanda Khusus Dropbox */}
            <FuturisticDropbox
              id="dropbox-filter-manfaat"
              label="Penerima Manfaat"
              summary={benefitSummary}
              activeCount={filters.benefitKeys.length}
              icon={<Layers className="h-3.5 w-3.5 text-emerald-500" />}
              panelWidthClass="w-72"
            >
              <div className="space-y-1 p-2.5">
                <p className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Penerima Manfaat &amp; Penanda (multi-pilihan)
                </p>
                {BENEFIT_OPTIONS.map((opt) => {
                  const active = filters.benefitKeys.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                        active
                          ? 'bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleBenefitKey(opt.key)}
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                    </label>
                  );
                })}
                {filters.benefitKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, benefitKeys: [] }))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 py-1.5 text-[11px] font-semibold text-slate-500 hover:text-emerald-600 dark:border-slate-800 dark:text-slate-400"
                  >
                    Bersihkan Pilihan
                  </button>
                )}
              </div>
            </FuturisticDropbox>

            {/* Bansos Spesifik Dropbox */}
            {db.bansosCriteria.length > 0 && (
              <FuturisticDropbox
                id="dropbox-filter-bansos"
                label="Bansos Spesifik"
                summary={bansosSummary}
                activeCount={filters.bansosPrograms.length}
                icon={<HandHeart className="h-3.5 w-3.5 text-cyan-500" />}
                panelWidthClass="w-72"
              >
                <div className="max-h-72 space-y-1 overflow-y-auto p-2.5">
                  <p className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Program Bansos Spesifik (multi-pilihan)
                  </p>
                  {db.bansosCriteria.map((prog) => {
                    const active = filters.bansosPrograms.includes(prog);
                    return (
                      <label
                        key={prog}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                          active
                            ? 'bg-cyan-500/15 font-semibold text-cyan-700 dark:text-cyan-300'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="truncate">{prog}</span>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleBansosFilter(prog)}
                          className="h-3.5 w-3.5 shrink-0 accent-cyan-500"
                        />
                      </label>
                    );
                  })}
                  {filters.bansosPrograms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilters((p) => ({ ...p, bansosPrograms: [] }))}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 py-1.5 text-[11px] font-semibold text-slate-500 hover:text-cyan-600 dark:border-slate-800 dark:text-slate-400"
                    >
                      Bersihkan Bansos
                    </button>
                  )}
                </div>
              </FuturisticDropbox>
            )}

            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-200/60 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-sky-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Acuan 1 KK: <strong className="text-slate-700 dark:text-slate-200">Nomor KK</strong>
          </p>
        </div>
      </div>

      {/* High-Density Resident Data Grid */}
      <div className="rt-glass-panel relative z-10 overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/85 text-slate-600 dark:border-sky-500/15 dark:bg-slate-950/65 dark:text-slate-300">
                <th className="px-4 py-3 font-semibold">Warga, NIK &amp; Nomor KK</th>
                <th className="px-3 py-3 text-center font-semibold whitespace-nowrap">Jml Anggota</th>
                <th className="px-4 py-3 font-semibold">Umur &amp; Gender</th>
                <th className="px-4 py-3 font-semibold">Domisili &amp; Kontak</th>
                <th className="px-4 py-3 font-semibold">Verifikasi KTP</th>
                <th className="px-4 py-3 font-semibold">Bansos / MBG / Desil</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                    Tidak ada data warga yang cocok dengan kriteria pencarian atau filter Anda.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const age = calculateAge(r.tanggalLahir);
                  const ageCat = getAgeCategory(age);
                  const isHead = r.hubunganKeluarga === 'Kepala Keluarga';
                  const familyCount = kkMemberCounts[r.noKK] ?? 1;
                  return (
                    <tr
                      key={r.id}
                      className="transition hover:bg-sky-50/50 dark:hover:bg-slate-800/45"
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                            {r.nama}
                          </span>
                          {isHead && (
                            <span
                              title="Kepala Keluarga"
                              className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-sky-600 dark:text-sky-400"
                            >
                              <Home className="h-3.5 w-3.5 shrink-0" />
                              <span>Kepala Keluarga</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          <p>
                            <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                              NIK:
                            </span>{' '}
                            {maskNik(r.nik, db.syncPrivacy.maskNikInTable)}
                          </p>
                          <p className="flex flex-wrap items-center gap-1.5">
                            <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                              No. KK:
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailResident(r)}
                              title="Lihat seluruh anggota dalam 1 Kartu Keluarga ini"
                              className="font-mono text-sky-600 hover:underline dark:text-sky-400"
                            >
                              {r.noKK}
                            </button>
                          </p>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.hubunganKeluarga} · {r.pekerjaan || '-'} · Status:{' '}
                          <span
                            className={
                              r.statusWarga === 'Mutasi Keluar'
                                ? 'font-semibold text-red-600 dark:text-red-400'
                                : r.statusWarga === 'Mutasi Masuk'
                                  ? 'font-semibold text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {r.statusWarga}
                          </span>
                        </p>
                      </td>

                      {/* Jumlah Anggota Keluarga — muncul hanya untuk Kepala Keluarga, HANYA ANGKA */}
                      <td className="px-3 py-3 text-center align-top">
                        {isHead ? (
                          <span
                            data-testid="kk-member-count"
                            title="Jumlah anggota dalam 1 Kartu Keluarga"
                            className="inline-flex min-w-[2rem] items-center justify-center rounded-lg border border-sky-500/35 bg-sky-50 px-2 py-1 font-mono text-sm font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                          >
                            {familyCount}
                          </span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <p className="font-mono font-semibold text-slate-900 dark:text-white">
                          {age} tahun ({ageCat})
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.jenisKelamin} · {r.tanggalLahir}
                        </p>
                      </td>

                      <td className="max-w-[260px] px-4 py-3 align-top">
                        {r.domisiliBerbeda ? (
                          <div>
                            <p className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              <span>Alamat KK Berbeda</span>
                            </p>
                            <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                              {r.alamatDomisili || r.alamatKtp}
                            </p>
                            <p className="text-[11px] text-slate-400">Alamat KK: {r.alamatKtp}</p>
                          </div>
                        ) : (
                          <p className="text-slate-700 dark:text-slate-300">
                            {r.alamatDomisili || r.alamatKtp}
                          </p>
                        )}
                        <p className="font-mono mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          HP: {r.noHp || '-'}
                          {r.noDarurat ? ` · Darurat: ${r.noDarurat}` : ''}
                        </p>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <p
                          className={`font-semibold ${
                            r.ktpStatus === 'Terverifikasi'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : r.ktpStatus === 'Perlu Perbaikan'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {r.ktpStatus}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            onQuickVerifyKtp(
                              r,
                              r.ktpStatus === 'Terverifikasi' ? 'Belum Verifikasi' : 'Terverifikasi'
                            )
                          }
                          className="btn-3d btn-3d-surface mt-1.5 px-2 py-1 text-[10px]"
                        >
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-sky-500" />
                          <span>
                            {r.ktpStatus === 'Terverifikasi' ? 'Batalkan' : 'Verifikasi'}
                          </span>
                        </button>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <p className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Desil {r.desil}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {r.bansosPrograms.length > 0 ? r.bansosPrograms.join(' · ') : 'Non-Bansos'}
                        </p>
                        {r.mbgRecipient && (
                          <p className="mt-0.5 text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                            MBG: {r.mbgKategori || 'Aktif'}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            aria-label={`Tampilkan data ${r.nama}`}
                            onClick={() => setDetailResident(r)}
                            className="btn-3d btn-3d-surface px-2.5 py-1.5 text-[11px]"
                          >
                            <Eye className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Lihat</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Sunting ${r.nama}`}
                            onClick={() => openEditModal(r)}
                            className="btn-3d btn-3d-surface px-2.5 py-1.5 text-[11px]"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-sky-500" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${r.nama}`}
                            onClick={() => onRequestDeleteResident(r)}
                            className="btn-3d btn-3d-danger px-2.5 py-1.5 text-[11px]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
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

      {/* Detail Warga & 1 Kartu Keluarga Modal (Portal z-[9999]) */}
      <ModalPortal
        open={Boolean(detailResident)}
        ariaLabel="Detail Data Warga dan Kartu Keluarga"
        onClose={() => setDetailResident(null)}
      >
        {detailResident && (
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {detailResident.nama}
                  </h2>
                  {detailResident.hubunganKeluarga === 'Kepala Keluarga' && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                      <Home className="h-3 w-3" />
                      Kepala Keluarga
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                  NIK: {maskNik(detailResident.nik, db.syncPrivacy.maskNikInTable)} · No. KK:{' '}
                  <strong className="text-sky-600 dark:text-sky-400">{detailResident.noKK}</strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup detail warga"
                onClick={() => setDetailResident(null)}
                className="btn-3d-icon"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] text-slate-500">Hubungan Keluarga</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {detailResident.hubunganKeluarga}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] text-slate-500">Umur / Tanggal Lahir</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                  {calculateAge(detailResident.tanggalLahir)} thn ({detailResident.tanggalLahir})
                </p>
              </div>
              {detailResident.hubunganKeluarga === 'Kepala Keluarga' ? (
                <div className="rounded-xl border border-sky-500/35 bg-sky-50/70 p-3 dark:bg-sky-950/40">
                  <p className="text-[11px] text-sky-700 dark:text-sky-300">Jumlah Anggota Keluarga</p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-sky-700 dark:text-sky-300">
                    {kkMemberCounts[detailResident.noKK] ?? 1}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Status Warga</p>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {detailResident.statusWarga}
                  </p>
                </div>
              )}
              <div className="col-span-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 sm:col-span-3">
                <p className="text-[11px] text-slate-500">
                  Alamat Domisili RT {db.profile.nomorRT}/RW {db.profile.nomorRW} &amp; Alamat Kartu Keluarga
                </p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {detailResident.domisiliBerbeda
                    ? `Domisili: ${detailResident.alamatDomisili || detailResident.alamatKtp} (Alamat KK Berbeda: ${detailResident.alamatKtp})`
                    : detailResident.alamatDomisili || detailResident.alamatKtp}{' '}
                  <span className="ml-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                    ({detailResident.statusDomisili ?? (detailResident.domisiliBerbeda ? 'Non Permanen' : 'Permanen')})
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] text-slate-500">Status Desil &amp; Tempat MBG</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {deriveDesilStatus(detailResident)}
                  {detailResident.mbgRecipient
                    ? ` · MBG (${detailResident.tempatMbg || detailResident.mbgKategori || 'Aktif'})`
                    : ''}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] text-slate-500">BKB / BKR / BKL / Ibu Hamil</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {[
                    detailResident.bkb ? 'BKB' : null,
                    detailResident.bkr ? 'BKR' : null,
                    detailResident.bkl ? 'BKL' : null,
                    detailResident.ibuHamil ? 'Ibu Hamil' : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Tidak ada'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] text-slate-500">Tanggal Masuk &amp; Kesehatan</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {detailResident.tanggalMasuk ? formatISOToDDMMYYYY(detailResident.tanggalMasuk) : '-'}
                  {detailResident.riwayatKesehatan ? ` · ${detailResident.riwayatKesehatan}` : ''}
                </p>
              </div>
              {detailResident.catatan && (
                <div className="col-span-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 sm:col-span-3">
                  <p className="text-[11px] text-slate-500">Catatan</p>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {detailResident.catatan}
                  </p>
                </div>
              )}
            </div>

            {/* Daftar Anggota dalam 1 Kartu Keluarga (acuan No. KK) */}
            <div className="mt-4 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Users className="h-4 w-4 text-sky-500" />
                  <span>Anggota Dalam 1 Kartu Keluarga (No. KK {detailResident.noKK})</span>
                </div>
                <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                  {detailFamilyMembers.length}
                </span>
              </div>
              <div className="mt-2.5 divide-y divide-slate-200/70 text-xs dark:divide-slate-800">
                {detailFamilyMembers.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {m.nama}{' '}
                        <span className="font-normal text-slate-500">({m.hubunganKeluarga})</span>
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        NIK: {maskNik(m.nik, db.syncPrivacy.maskNikInTable)}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {calculateAge(m.tanggalLahir)} thn · {m.ktpStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Tabel Iuran Bulanan Periode 1 Tahun (Hanya Lihat — Khusus Kepala Keluarga) */}
            {detailResident.hubunganKeluarga === 'Kepala Keluarga' && (
              <KKAnnualDuesReadOnlyTable
                resident={detailResident}
                payments={db.payments}
                nominalPerBulan={db.profile.nominalIuranDefault || 50000}
              />
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = detailResident;
                  setDetailResident(null);
                  openEditModal(target);
                }}
                className="btn-3d btn-3d-surface px-4 py-2 text-xs"
              >
                <Edit3 className="h-3.5 w-3.5 text-sky-500" />
                <span>Sunting Warga</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailResident(null)}
                className="btn-3d btn-3d-primary px-4 py-2 text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Shared 26-Column Add / Edit Resident Modal */}
      <ResidentFormModal
        open={modalOpen}
        db={db}
        editingResident={editingResident}
        onClose={() => setModalOpen(false)}
        onSave={onSaveResident}
      />

      {/* Batch Input Modal — Format 26 Kolom Exact (Portal z-[9999]) */}
      <ModalPortal
        open={batchOpen}
        ariaLabel="Input Data Warga Batch 26 Kolom"
        onClose={() => setBatchOpen(false)}
      >
        <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-sky-500/30 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Upload Batch Database Warga (Susunan 26 Kolom Resmi)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Tempel langsung dari Excel / Google Sheets (Tab) atau unggah file CSV dengan
                susunan kolom identik.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup input batch"
              onClick={() => setBatchOpen(false)}
              className="btn-3d-icon"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 26-Column Order Reference & Action Buttons */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/5 p-3">
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              <strong className="text-sky-700 dark:text-sky-300">Susunan 26 Kolom:</strong>{' '}
              <span className="font-mono text-[10px]">
                {RESIDENT_26_HEADERS.join(' | ')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportResidentsBatchTemplateCSV(db.profile)}
                className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                <span>Unduh Template 26 Kolom (.csv)</span>
              </button>
              <label className="btn-3d btn-3d-primary cursor-pointer px-3 py-1.5 text-[11px]">
                <Upload className="h-3.5 w-3.5" />
                <span>Pilih File CSV / TSV</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={handleBatchFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <textarea
            rows={8}
            aria-label="Data batch warga 26 kolom"
            value={batchText}
            onChange={(e) => setBatchText(e.target.value)}
            className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {batchFeedback && (
            <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {batchFeedback}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setBatchOpen(false)}
              className="btn-3d btn-3d-surface px-4 py-2 text-xs"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleBatchImport}
              className="btn-3d btn-3d-emerald px-4 py-2 text-xs"
            >
              Proses Impor Batch
            </button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
};
