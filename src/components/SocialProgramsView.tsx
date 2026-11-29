import React, { useMemo, useState } from 'react';
import { assetUrl } from '../utils/assetUrl';
import {
  ClipboardList,
  FileDown,
  FileSpreadsheet,
  HandHeart,
  Plus,
  Trash2,
  Utensils,
} from 'lucide-react';
import type {
  MBGApplicationRecord,
  MbgApplicationStatus,
  Resident,
  RTDatabase,
} from '../types/rt';
import { calculateAge } from '../utils/rtLogic';
import { exportResidentsPDF, exportResidentsSheet } from '../services/exporters';
import { MbgApplicationSection } from './MbgApplicationSection';

interface SocialProgramsViewProps {
  mode: 'bansos' | 'mbg';
  db: RTDatabase;
  onAddCriterion: (mode: 'bansos' | 'mbg', label: string) => void;
  onRemoveCriterion: (mode: 'bansos' | 'mbg', label: string) => void;
  onToggleResidentBansos: (resident: Resident, program: string) => void;
  onUpdateResidentMbg: (resident: Resident, enabled: boolean, kategori?: string) => void;
  onSaveMbgApplication?: (record: MBGApplicationRecord, isNew: boolean) => void;
  onUpdateMbgApplicationStatus?: (
    record: MBGApplicationRecord,
    status: MbgApplicationStatus
  ) => void;
  onRequestDeleteMbgApplication?: (record: MBGApplicationRecord) => void;
}

export const SocialProgramsView: React.FC<SocialProgramsViewProps> = ({
  mode,
  db,
  onAddCriterion,
  onRemoveCriterion,
  onToggleResidentBansos,
  onUpdateResidentMbg,
  onSaveMbgApplication,
  onUpdateMbgApplicationStatus,
  onRequestDeleteMbgApplication,
}) => {
  const [newCriterion, setNewCriterion] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [mbgSubTab, setMbgSubTab] = useState<'penerima' | 'pengajuan'>('penerima');
  const mbgApplicationsCount = (db.mbgApplications ?? []).length;

  const criteriaList = mode === 'bansos' ? db.bansosCriteria : db.mbgCriteria;
  const activeResidents = useMemo(
    () => db.residents.filter((r) => r.statusWarga !== 'Mutasi Keluar'),
    [db.residents]
  );

  const beneficiaries = useMemo(() => {
    if (mode === 'bansos') {
      return activeResidents.filter((r) =>
        selectedFilter === 'ALL'
          ? r.bansosPrograms.length > 0
          : r.bansosPrograms.includes(selectedFilter)
      );
    }
    return activeResidents.filter((r) =>
      selectedFilter === 'ALL'
        ? r.mbgRecipient
        : r.mbgRecipient && r.mbgKategori === selectedFilter
    );
  }, [activeResidents, mode, selectedFilter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCriterion.trim();
    if (!trimmed) return;
    if (!criteriaList.includes(trimmed)) {
      onAddCriterion(mode, trimmed);
    }
    setNewCriterion('');
  };

  const title =
    mode === 'bansos'
      ? 'Tab Khusus Bansos & Kriteria Penerima'
      : 'Tab Khusus MBG (Makan Bergizi Gratis)';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 p-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-bansos.png')}
            alt={title}
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {title}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Total Penerima Aktif:{' '}
              <strong className="font-mono text-sky-600 dark:text-sky-400">
                {beneficiaries.length} warga
              </strong>{' '}
              · Kriteria &amp; jenis bantuan dapat ditambah atau dikurangi secara dinamis
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              exportResidentsPDF(
                beneficiaries,
                db.profile,
                db.syncPrivacy.maskNikInTable,
                mode === 'bansos' ? 'DAFTAR PENERIMA BANSOS' : 'DAFTAR PENERIMA PROGRAM MBG'
              )
            }
            className="btn-3d btn-3d-primary px-3.5 py-2 text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Unduh PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportResidentsSheet(beneficiaries, db.profile, db.syncPrivacy.maskNikInTable)
            }
            className="btn-3d btn-3d-surface px-3.5 py-2 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            <span>Unduh Sheet</span>
          </button>
        </div>
      </div>

      {/* MBG Sub-Tab Switcher: Penerima Aktif vs Daftar Pengajuan Penerima MBG */}
      {mode === 'mbg' && (
        <div className="rt-glass-panel flex flex-wrap items-center gap-2.5 rounded-2xl p-3">
          <button
            type="button"
            onClick={() => setMbgSubTab('penerima')}
            className={`btn-3d-tab ${mbgSubTab === 'penerima' ? 'btn-3d-tab-active' : ''}`}
          >
            <Utensils className="h-3.5 w-3.5" />
            <span>Penerima MBG Aktif ({beneficiaries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMbgSubTab('pengajuan')}
            className={`btn-3d ${
              mbgSubTab === 'pengajuan' ? 'btn-3d-emerald' : 'btn-3d-surface'
            } px-3.5 py-2 text-xs`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Daftar Pengajuan Penerima MBG ({mbgApplicationsCount})</span>
          </button>
        </div>
      )}

      {mode === 'mbg' && mbgSubTab === 'pengajuan' && onSaveMbgApplication && onUpdateMbgApplicationStatus && onRequestDeleteMbgApplication ? (
        <MbgApplicationSection
          db={db}
          onSaveApplication={onSaveMbgApplication}
          onUpdateStatus={onUpdateMbgApplicationStatus}
          onRequestDelete={onRequestDeleteMbgApplication}
        />
      ) : (
        <>
      {/* Dynamic Criteria Manager (Tambah / Kurangi Kriteria) */}
      <div className="rt-glass-panel rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex items-center gap-2">
            {mode === 'bansos' ? (
              <HandHeart className="h-4 w-4 text-sky-500" />
            ) : (
              <Utensils className="h-4 w-4 text-emerald-500" />
            )}
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Kelola Kriteria &amp; Jenis {mode === 'bansos' ? 'Bansos' : 'MBG'}
            </h2>
          </div>

          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <input
              type="text"
              aria-label={`Tambah kriteria ${mode}`}
              value={newCriterion}
              onChange={(e) => setNewCriterion(e.target.value)}
              placeholder={
                mode === 'bansos'
                  ? 'Tambah jenis bansos (mis. Bantuan Lansia)...'
                  : 'Tambah kategori MBG (mis. Santri Pondok)...'
              }
              className="rt-hud-input w-64 px-3 py-2 text-xs"
            />
            <button type="submit" className="btn-3d btn-3d-emerald px-3.5 py-2 text-xs">
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah</span>
            </button>
          </form>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedFilter('ALL')}
            className={`btn-3d-tab ${selectedFilter === 'ALL' ? 'btn-3d-tab-active' : ''}`}
          >
            Semua Penerima
          </button>
          {criteriaList.map((item) => {
            const active = selectedFilter === item;
            return (
              <div key={item} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedFilter(item)}
                  className={`btn-3d-tab ${active ? 'btn-3d-tab-active' : ''}`}
                >
                  {item}
                </button>
                <button
                  type="button"
                  aria-label={`Kurangi kriteria ${item}`}
                  title={`Kurangi kriteria ${item}`}
                  onClick={() => {
                    if (selectedFilter === item) setSelectedFilter('ALL');
                    onRemoveCriterion(mode, item);
                  }}
                  className="btn-3d-icon text-red-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Assignment Matrix */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Penetapan Penerima Manfaat ({activeResidents.length} Warga Aktif)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60">
                <th className="px-4 py-3 font-semibold">Nama Warga &amp; KK</th>
                <th className="px-4 py-3 font-semibold">Umur / Desil</th>
                <th className="px-4 py-3 font-semibold">
                  {mode === 'bansos'
                    ? 'Centang Program Bansos Diterima'
                    : 'Status & Kategori Penerima MBG'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {activeResidents.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{r.nama}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      KK {r.noKK} · {r.hubunganKeluarga}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {calculateAge(r.tanggalLahir)} th · Desil {r.desil}
                  </td>
                  <td className="px-4 py-3">
                    {mode === 'bansos' ? (
                      <div className="flex flex-wrap gap-1.5">
                        {db.bansosCriteria.map((prog) => {
                          const has = r.bansosPrograms.includes(prog);
                          return (
                            <button
                              key={prog}
                              type="button"
                              onClick={() => onToggleResidentBansos(r, prog)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                has
                                  ? 'border-sky-500 bg-sky-600 text-white'
                                  : 'border-slate-300 bg-white text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                              }`}
                            >
                              {has ? '✓ ' : '+ '}
                              {prog}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-2 font-semibold">
                          <input
                            type="checkbox"
                            checked={r.mbgRecipient}
                            onChange={(e) =>
                              onUpdateResidentMbg(
                                r,
                                e.target.checked,
                                e.target.checked ? r.mbgKategori || db.mbgCriteria[0] : ''
                              )
                            }
                            className="h-4 w-4"
                          />
                          <span>{r.mbgRecipient ? 'Penerima MBG Aktif' : 'Bukan Penerima'}</span>
                        </label>
                        {r.mbgRecipient && (
                          <select
                            aria-label={`Kategori MBG untuk ${r.nama}`}
                            value={r.mbgKategori ?? ''}
                            onChange={(e) => onUpdateResidentMbg(r, true, e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            {db.mbgCriteria.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
