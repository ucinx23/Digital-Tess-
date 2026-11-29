import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  FolderOpen,
  History,
  Image as ImageIcon,
  Info,
  KeyRound,
  Lock,
  Moon,
  Save,
  Shield,
  ShieldAlert,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppearanceSettings,
  RTDatabase,
  RTProfileSettings,
  SyncPrivacySettings,
} from '../types/rt';
import { BACKGROUND_PRESETS } from '../data/seedData';
import { getIDBStorageEstimate } from '../services/indexedDb';
import { changeLocalCredentials } from '../services/localAuth';
import { OFFICIAL_LETTER_LOGO_PATH } from '../services/exporters';
import { assetUrl } from '../utils/assetUrl';
import { buildRTKopSuratLines } from '../utils/rtLogic';

interface SettingsSyncViewProps {
  db: RTDatabase;
  localFolderName: string | null;
  onUpdateProfile: (profile: RTProfileSettings) => void;
  onUpdateAppearance: (appearance: AppearanceSettings) => void;
  onUpdateSyncPrivacy: (syncPrivacy: SyncPrivacySettings) => void;
  onImportBackupDb: (imported: RTDatabase) => void;
  onPickLocalFolder: () => void;
  onSyncLocalFolder: () => void;
  onOpenResetModal: () => void;
}

export const SettingsSyncView: React.FC<SettingsSyncViewProps> = ({
  db,
  localFolderName,
  onUpdateProfile,
  onUpdateAppearance,
  onUpdateSyncPrivacy,
  onImportBackupDb,
  onPickLocalFolder,
  onSyncLocalFolder,
  onOpenResetModal,
}) => {
  const [subTab, setSubTab] = useState<
    'profil' | 'tampilan' | 'sync' | 'audit' | 'keamanan' | 'about'
  >('profil');

  const [profileForm, setProfileForm] = useState<RTProfileSettings>(db.profile);
  const [profileSaved, setProfileSaved] = useState(false);
  const [tickerInput, setTickerInput] = useState(db.appearance.runningTexts.join('\n'));
  const [storageInfo, setStorageInfo] = useState({ usageBytes: 0, quotaBytes: 0 });

  // Security credentials change form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [credFeedback, setCredFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    setProfileForm(db.profile);
  }, [db.profile]);

  useEffect(() => {
    void getIDBStorageEstimate().then(setStorageInfo);
  }, [db.version]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(profileForm);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleBackgroundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateAppearance({
          ...db.appearance,
          backgroundPreset: 'custom',
          customBackgroundDataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveRunningTexts = () => {
    const lines = tickerInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    onUpdateAppearance({
      ...db.appearance,
      runningTexts: lines.length > 0 ? lines : ['Selamat datang di Sistem Administrasi RT Digital'],
    });
  };

  const handleExportJsonBackup = () => {
    const payload = JSON.stringify(db, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RT_${db.profile.nomorRT}_RW_${db.profile.nomorRW}_Backup_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as RTDatabase;
        if (parsed && Array.isArray(parsed.residents) && parsed.profile) {
          onImportBackupDb(parsed);
        }
      } catch {
        // Ignore invalid JSON file
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredFeedback(null);
    try {
      const res = await changeLocalCredentials({
        currentPassword,
        newPassword: newPassword.trim() || undefined,
        newPin: newPin.trim() || undefined,
      });
      if (!res.ok) {
        setCredFeedback({ type: 'err', text: res.error ?? 'Gagal mengubah kredensial.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setNewPin('');
      setCredFeedback({
        type: 'ok',
        text: 'Password / PIN keamanan berhasil diperbarui di penyimpanan aman lokal perangkat.',
      });
    } catch {
      setCredFeedback({ type: 'err', text: 'Gagal memperbarui kredensial keamanan lokal.' });
    }
  };

  const usageMB = (storageInfo.usageBytes / (1024 * 1024)).toFixed(2);
  const quotaGB = (storageInfo.quotaBytes / (1024 * 1024 * 1024)).toFixed(1);

  return (
    <div className="space-y-5">
      {/* Header & Sub-Navigation */}
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-drive.png')}
            alt="Ikon Pengaturan & Sinkronisasi"
            className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_6px_14px_rgba(14,165,233,0.32)]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Pengaturan, Penyimpanan Lokal, Audit Log &amp; Tentang
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Kelola wilayah tinggal RT/RW, data kop surat setingkat RT, struktur pengurus, tema &amp; latar blur, folder lokal perangkat, privasi, keamanan, dan hak cipta
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'profil', label: 'Wilayah, Kop Surat & Pengurus' },
              { id: 'tampilan', label: 'Tampilan & Latar' },
              { id: 'sync', label: 'Penyimpanan & Folder Lokal' },
              { id: 'audit', label: `Log Aktivitas (${db.activityLogs.length})` },
              { id: 'keamanan', label: 'Keamanan & Reset' },
              { id: 'about', label: 'Tentang / About' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`btn-3d-tab ${subTab === tab.id ? 'btn-3d-tab-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. WILAYAH TINGGAL, DATA KOP SURAT RT & PENGURUS */}
      {subTab === 'profil' && (() => {
        const previewKop = buildRTKopSuratLines(profileForm);
        return (
        <form
          onSubmit={handleSaveProfile}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 md:grid-cols-2"
        >
          {/* Section A: Pengaturan Wilayah Tinggal */}
          <div className="md:col-span-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Pengaturan Wilayah Tinggal RT / RW
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data wilayah tinggal otomatis tampil pada isi Surat Pengantar (Alamat Wilayah Tinggal) dan seluruh laporan resmi RT.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-nomor-rt" className="mb-1 block text-xs font-semibold">Nomor RT</label>
              <input
                id="cfg-nomor-rt"
                type="text"
                value={profileForm.nomorRT}
                onChange={(e) => setProfileForm({ ...profileForm, nomorRT: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="cfg-nomor-rw" className="mb-1 block text-xs font-semibold">Nomor RW</label>
              <input
                id="cfg-nomor-rw"
                type="text"
                value={profileForm.nomorRW}
                onChange={(e) => setProfileForm({ ...profileForm, nomorRW: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-nama-lingkungan" className="mb-1 block text-xs font-semibold">
              Nama Wilayah Tinggal / Perumahan / Lingkungan
            </label>
            <input
              id="cfg-nama-lingkungan"
              type="text"
              value={profileForm.namaLingkungan}
              onChange={(e) => setProfileForm({ ...profileForm, namaLingkungan: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label htmlFor="cfg-kelurahan" className="mb-1 block text-xs font-semibold">
              Kelurahan / Desa
            </label>
            <input
              id="cfg-kelurahan"
              type="text"
              value={profileForm.kelurahan}
              onChange={(e) => setProfileForm({ ...profileForm, kelurahan: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label htmlFor="cfg-kecamatan" className="mb-1 block text-xs font-semibold">
              Kecamatan
            </label>
            <input
              id="cfg-kecamatan"
              type="text"
              value={profileForm.kecamatan}
              onChange={(e) => setProfileForm({ ...profileForm, kecamatan: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label htmlFor="cfg-kota" className="mb-1 block text-xs font-semibold">
              Kabupaten / Kota
            </label>
            <input
              id="cfg-kota"
              type="text"
              value={profileForm.kota}
              onChange={(e) => setProfileForm({ ...profileForm, kota: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-provinsi" className="mb-1 block text-xs font-semibold">Provinsi</label>
              <input
                id="cfg-provinsi"
                type="text"
                value={profileForm.provinsi ?? ''}
                onChange={(e) => setProfileForm({ ...profileForm, provinsi: e.target.value })}
                placeholder="Contoh: Jawa Barat"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="cfg-kodepos" className="mb-1 block text-xs font-semibold">Kode Pos</label>
              <input
                id="cfg-kodepos"
                type="text"
                value={profileForm.kodePos ?? ''}
                onChange={(e) => setProfileForm({ ...profileForm, kodePos: e.target.value })}
                placeholder="Contoh: 17124"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="cfg-alamat-lingkungan" className="mb-1 block text-xs font-semibold">
              Keterangan Cakupan Wilayah Tinggal (Blok / RW)
            </label>
            <input
              id="cfg-alamat-lingkungan"
              type="text"
              value={profileForm.alamatLingkungan}
              onChange={(e) => setProfileForm({ ...profileForm, alamatLingkungan: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          {/* Section B: Pengaturan Data Kop Surat Resmi Setingkat RT */}
          <div className="mt-2 border-t border-slate-200 pt-4 dark:border-slate-800 md:col-span-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Data Kop Surat Resmi (Setingkat RT)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kosongkan baris judul kustom untuk menggunakan format standar otomatis setingkat RT, atau sesuaikan teks kop surat di bawah ini.
            </p>
          </div>

          <div>
            <label htmlFor="cfg-kop-judul" className="mb-1 block text-xs font-semibold">
              Baris 1 Kop Surat RT (Opsional — Kustom)
            </label>
            <input
              id="cfg-kop-judul"
              type="text"
              value={profileForm.kopJudulUtama ?? ''}
              onChange={(e) => setProfileForm({ ...profileForm, kopJudulUtama: e.target.value })}
              placeholder={`PENGURUS RUKUN TETANGGA (RT) ${profileForm.nomorRT} / RUKUN WARGA (RW) ${profileForm.nomorRW}`}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label htmlFor="cfg-kop-sub" className="mb-1 block text-xs font-semibold">
              Baris 2 Kop Surat / Nama Wilayah (Opsional — Kustom)
            </label>
            <input
              id="cfg-kop-sub"
              type="text"
              value={profileForm.kopSubJudul ?? ''}
              onChange={(e) => setProfileForm({ ...profileForm, kopSubJudul: e.target.value })}
              placeholder={(profileForm.namaLingkungan || 'NAMA PERUMAHAN / LINGKUNGAN').toUpperCase()}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="cfg-kop-wilayah" className="mb-1 block text-xs font-semibold">
              Baris 3 Kop Surat / Wilayah Administratif (Opsional — Kustom)
            </label>
            <input
              id="cfg-kop-wilayah"
              type="text"
              value={profileForm.kopWilayahBaris ?? ''}
              onChange={(e) => setProfileForm({ ...profileForm, kopWilayahBaris: e.target.value })}
              placeholder={`KELURAHAN/DESA ${profileForm.kelurahan.toUpperCase()} · KECAMATAN ${profileForm.kecamatan.toUpperCase()} · ${profileForm.kota.toUpperCase()}`}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label htmlFor="cfg-alamat-sekretariat" className="mb-1 block text-xs font-semibold">
              Alamat Sekretariat RT (Baris 4 Kop Surat)
            </label>
            <input
              id="cfg-alamat-sekretariat"
              type="text"
              value={profileForm.alamatSekretariat}
              onChange={(e) =>
                setProfileForm({ ...profileForm, alamatSekretariat: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cfg-telp-sekretariat" className="mb-1 block text-xs font-semibold">
                Nomor Telepon Sekretariat
              </label>
              <input
                id="cfg-telp-sekretariat"
                type="tel"
                value={profileForm.nomorTeleponSekretariat}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, nomorTeleponSekretariat: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="cfg-email-sekretariat" className="mb-1 block text-xs font-semibold">
                Email Sekretariat (Opsional)
              </label>
              <input
                id="cfg-email-sekretariat"
                type="email"
                value={profileForm.emailSekretariat ?? ''}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, emailSekretariat: e.target.value })
                }
                placeholder="sekretariat@rt.id"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          {/* Live Kop Surat Preview inside Settings */}
          <div className="rounded-xl border border-slate-300 bg-white p-4 text-slate-900 shadow-sm md:col-span-2">
            <p className="mb-2 text-[10px] font-bold tracking-wider uppercase text-sky-700">
              Pratinjau Langsung Kop Surat Setingkat RT
            </p>
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <img
                src={OFFICIAL_LETTER_LOGO_PATH}
                alt="Logo Kop Surat RT"
                className="h-14 w-14 shrink-0 object-contain"
              />
              <div className="flex-1 text-center font-serif leading-tight">
                <p className="text-sm font-extrabold tracking-wide">{previewKop.line1}</p>
                <p className="mt-0.5 text-xs font-bold">{previewKop.line2}</p>
                <p className="mt-0.5 text-[11px] font-bold text-slate-800">{previewKop.line3}</p>
                <p className="mt-0.5 text-[10.5px] italic text-slate-700">{previewKop.line4}</p>
              </div>
            </div>
            <div className="mt-2.5 border-t-[3px] border-b border-slate-900 py-[1px]" />
            <p className="mt-2 text-[11px] text-slate-600">
              <span className="font-semibold">Alamat Wilayah Tinggal pada Surat:</span>{' '}
              {previewKop.alamatWilayahTinggal}
            </p>
          </div>

          {/* Section C: Pengurus & Iuran */}
          <div className="mt-2 border-t border-slate-200 pt-4 dark:border-slate-800 md:col-span-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Struktur Pengurus RT/RW &amp; Iuran Default
            </h2>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Nominal Iuran Bulanan Default (Rp)</label>
            <input
              type="number"
              value={profileForm.nominalIuranDefault}
              onChange={(e) =>
                setProfileForm({
                  ...profileForm,
                  nominalIuranDefault: Number(e.target.value) || 50000,
                })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          {/* Struktur Pengurus */}
          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Ketua RT</label>
            <input
              type="text"
              value={profileForm.namaKetuaRT}
              onChange={(e) => setProfileForm({ ...profileForm, namaKetuaRT: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">No. HP Ketua RT</label>
            <input
              type="tel"
              value={profileForm.hpKetuaRT}
              onChange={(e) => setProfileForm({ ...profileForm, hpKetuaRT: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Sekretaris</label>
            <input
              type="text"
              value={profileForm.namaSekretaris}
              onChange={(e) => setProfileForm({ ...profileForm, namaSekretaris: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">No. HP Sekretaris</label>
            <input
              type="tel"
              value={profileForm.hpSekretaris}
              onChange={(e) => setProfileForm({ ...profileForm, hpSekretaris: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Bendahara</label>
            <input
              type="text"
              value={profileForm.namaBendahara}
              onChange={(e) => setProfileForm({ ...profileForm, namaBendahara: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">No. HP Bendahara</label>
            <input
              type="tel"
              value={profileForm.hpBendahara}
              onChange={(e) => setProfileForm({ ...profileForm, hpBendahara: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Ketua RW</label>
            <input
              type="text"
              value={profileForm.namaKetuaRW}
              onChange={(e) => setProfileForm({ ...profileForm, namaKetuaRW: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">No. HP Ketua RW</label>
            <input
              type="tel"
              value={profileForm.hpKetuaRW}
              onChange={(e) => setProfileForm({ ...profileForm, hpKetuaRW: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Bidan Desa</label>
            <input
              type="text"
              value={profileForm.namaBidanDesa}
              onChange={(e) => setProfileForm({ ...profileForm, namaBidanDesa: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">No. HP Bidan Desa</label>
            <input
              type="tel"
              value={profileForm.hpBidanDesa}
              onChange={(e) => setProfileForm({ ...profileForm, hpBidanDesa: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center justify-between pt-2 md:col-span-2">
            {profileSaved ? (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Pengaturan Wilayah Tinggal, Kop Surat &amp; Pengurus berhasil disimpan.
              </span>
            ) : (
              <span />
            )}
            <button type="submit" className="btn-3d btn-3d-primary px-5 py-2.5 text-xs">
              <Save className="h-4 w-4" />
              <span>Simpan Wilayah, Kop Surat &amp; Pengurus</span>
            </button>
          </div>
        </form>
        );
      })()}

      {/* 2. TAMPILAN, BACKGROUND, BLUR & RUNNING TEXT */}
      {subTab === 'tampilan' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Tema Mode Gelap/Terang &amp; Latar Gambar Blur
            </h2>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onUpdateAppearance({ ...db.appearance, theme: 'light' })}
                className={`btn-3d px-4 py-2.5 text-xs ${
                  db.appearance.theme === 'light' ? 'btn-3d-primary' : 'btn-3d-surface'
                }`}
              >
                <Sun className="h-4 w-4" />
                <span>Mode Terang (Jelas)</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateAppearance({ ...db.appearance, theme: 'dark' })}
                className={`btn-3d px-4 py-2.5 text-xs ${
                  db.appearance.theme === 'dark' ? 'btn-3d-primary' : 'btn-3d-surface'
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>Mode Gelap (Futuristik)</span>
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold">Pilih Background Gambar</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    { id: 'none', label: 'Polos Bersih', img: null },
                    {
                      id: 'civic_horizon',
                      label: 'Civic Horizon',
                      img: BACKGROUND_PRESETS.civic_horizon,
                    },
                    {
                      id: 'modern_glass',
                      label: 'Paviliun Kaca',
                      img: BACKGROUND_PRESETS.modern_glass,
                    },
                    {
                      id: 'emerald_arch',
                      label: 'Balai Asri',
                      img: BACKGROUND_PRESETS.emerald_arch,
                    },
                  ] as const
                ).map((preset) => {
                  const active = db.appearance.backgroundPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateAppearance({ ...db.appearance, backgroundPreset: preset.id })
                      }
                      className={`overflow-hidden rounded-xl border text-left transition ${
                        active
                          ? 'border-sky-500 ring-2 ring-sky-500/40'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <div className="h-16 w-full bg-slate-200 dark:bg-slate-800">
                        {preset.img ? (
                          <img
                            src={preset.img}
                            alt={preset.label}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[11px] text-slate-500">
                            Tanpa Gambar
                          </div>
                        )}
                      </div>
                      <p className="truncate px-2 py-1.5 text-[11px] font-semibold">
                        {preset.label}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3">
                <label className="btn-3d btn-3d-surface inline-flex cursor-pointer px-4 py-2 text-xs">
                  <ImageIcon className="h-4 w-4 text-sky-500" />
                  <span>Upload Gambar Background Sendiri</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handleBackgroundUpload}
                  />
                </label>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                <label htmlFor="bg-blur-slider">Intensitas Efek Blur Background</label>
                <span className="font-mono text-sky-600 dark:text-sky-400">
                  {db.appearance.backgroundBlur} px
                </span>
              </div>
              <input
                id="bg-blur-slider"
                type="range"
                min={0}
                max={24}
                value={db.appearance.backgroundBlur}
                onChange={(e) =>
                  onUpdateAppearance({
                    ...db.appearance,
                    backgroundBlur: Number(e.target.value),
                  })
                }
                className="w-full accent-sky-500"
              />
            </div>
          </div>

          {/* Running Text Editor */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Teks Berjalan Pengingat (Bagian Atas)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Satu baris untuk setiap pesan pengingat yang berjalan di atas aplikasi.
            </p>
            <textarea
              rows={7}
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={handleSaveRunningTexts}
              className="btn-3d btn-3d-primary w-full py-2.5 text-xs"
            >
              <Save className="h-4 w-4" />
              <span>Perbarui Teks Berjalan</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. PENYIMPANAN LOCAL FOLDER & INDEXEDDB */}
      {subTab === 'sync' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Local Folder & IndexedDB */}
          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-7">
            <div className="flex items-center gap-3">
              <Database className="h-5 w-5 text-emerald-500" />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Penyimpanan IndexedDB &amp; Folder Lokal Perangkat
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menghindari batas Web Storage — data tersimpan di IndexedDB ({usageMB} MB /{' '}
                  {quotaGB} GB) &amp; folder terstruktur di device
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-200">
              <p className="font-semibold">Mode 100% Offline Perangkat (Tanpa Cloud / Tanpa Langganan)</p>
              <p className="mt-1 text-[11px] opacity-90">
                Seluruh data kependudukan, keuangan kas, surat pengantar, dan pengaturan tersimpan langsung
                di IndexedDB browser Anda dan dapat dicadangkan kapan saja ke Folder Lokal atau file JSON
                tanpa koneksi internet maupun layanan Google Cloud.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Struktur Folder Lokal &amp; Cadangan File Offline:
              </p>
              <p className="font-mono mt-1 text-[11px] text-slate-500">
                /RT_Digital_Storage/ [Data_Warga, Kartu_Keluarga, Foto_KK, Arsip_Surat,
                Laporan_PDF, Backup_Harian]
              </p>
              <p className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                Folder aktif: {localFolderName ?? db.syncPrivacy.localFolderName ?? 'Belum dipilih (gunakan tombol di bawah)'}
              </p>
              {db.syncPrivacy.lastLocalFolderSyncAt && (
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  Sinkronisasi Folder Terakhir:{' '}
                  {new Date(db.syncPrivacy.lastLocalFolderSyncAt).toLocaleString('id-ID')}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onPickLocalFolder}
                  className="btn-3d btn-3d-surface px-3.5 py-2 text-xs"
                >
                  <FolderOpen className="h-4 w-4 text-amber-500" />
                  <span>Pilih Folder Device</span>
                </button>
                <button
                  type="button"
                  onClick={onSyncLocalFolder}
                  className="btn-3d btn-3d-emerald px-3.5 py-2 text-xs"
                >
                  <Save className="h-4 w-4" />
                  <span>Simpan Folder Terstruktur</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJsonBackup}
                  className="btn-3d btn-3d-primary px-3.5 py-2 text-xs"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh Backup JSON</span>
                </button>
                <label className="btn-3d btn-3d-surface cursor-pointer px-3.5 py-2 text-xs">
                  <Upload className="h-4 w-4 text-sky-500" />
                  <span>Pulihkan Backup JSON</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportJsonBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Advanced Privacy Settings */}
          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-sky-500" />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Pengaturan Privasi &amp; Notifikasi
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kontrol tampilan data sensitif dan pengingat langsung di perangkat lokal
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <span>Sensor / Masking NIK di tampilan tabel warga</span>
                <input
                  type="checkbox"
                  checked={db.syncPrivacy.maskNikInTable}
                  onChange={(e) =>
                    onUpdateSyncPrivacy({
                      ...db.syncPrivacy,
                      maskNikInTable: e.target.checked,
                    })
                  }
                  className="h-4 w-4"
                />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <span>Notifikasi pengingat instan saat pembaruan &amp; alarm lokal</span>
                <input
                  type="checkbox"
                  checked={db.syncPrivacy.instantNotifications}
                  onChange={(e) =>
                    onUpdateSyncPrivacy({
                      ...db.syncPrivacy,
                      instantNotifications: e.target.checked,
                    })
                  }
                  className="h-4 w-4"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 4. AUDIT LOG AKTIVITAS */}
      {subTab === 'audit' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-sky-500" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Log Aktivitas &amp; Audit Keamanan Suntingan
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Mencatat seluruh riwayat penambahan, perubahan, penghapusan, ekspor, autentikasi, dan sinkronisasi pengguna.
          </p>

          <div className="mt-4 divide-y divide-slate-200/80 dark:divide-slate-800">
            {db.activityLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    <span className="font-mono text-sky-600 dark:text-sky-400">[{log.action}]</span>{' '}
                    {log.module} — {log.summary}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Pengguna: {log.actor}</p>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  {new Date(log.timestamp).toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. KEAMANAN & RESET SEMUA DATA */}
      {subTab === 'keamanan' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleChangeCredentials}
            className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-sky-500" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Ubah Password Masuk &amp; PIN Hapus Data
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Password Saat Ini *</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Password Masuk Baru (opsional, min. 6 karakter)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                PIN Hapus Data Baru (opsional, 4–6 digit angka · bawaan awal: 123456)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Kosongkan jika tetap menggunakan PIN saat ini"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            {credFeedback && (
              <p
                className={`text-xs font-semibold ${
                  credFeedback.type === 'ok' ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {credFeedback.text}
              </p>
            )}

            <button type="submit" className="btn-3d btn-3d-primary px-4 py-2.5 text-xs">
              <Lock className="h-4 w-4" />
              <span>Simpan Kredensial Keamanan</span>
            </button>
          </form>

          {/* Danger Zone: Reset All Data */}
          <div className="flex flex-col justify-between rounded-2xl border border-red-300 bg-red-50/75 p-6 dark:border-red-900/70 dark:bg-red-950/30">
            <div>
              <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
                <ShieldAlert className="h-5 w-5" />
                <h2 className="font-display text-lg font-bold">Zona Berbahaya: Reset Semua Data</h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-red-900/80 dark:text-red-200/85">
                Menghapus seluruh catatan warga, Kartu Keluarga, keuangan, mutasi, permintaan, dan
                arsip surat dari IndexedDB lokal perangkat ini. Demi keamanan, Anda{' '}
                <strong>wajib mengetik kata &quot;reset&quot;</strong> lalu memasukkan{' '}
                <strong>password masuk admin</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenResetModal}
              className="btn-3d btn-3d-danger mt-6 w-fit px-5 py-2.5 text-xs"
            >
              <Trash2 className="h-4 w-4" />
              <span>Reset Semua Data...</span>
            </button>
          </div>
        </div>
      )}

      {/* 6. TENTANG / ABOUT */}
      {subTab === 'about' && (
        <div className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200/80 bg-white/90 p-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 md:grid-cols-12">
          <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-900 p-6 text-center text-white md:col-span-4">
            <img
              src={BACKGROUND_PRESETS.emblem}
              alt="Emblem Resmi RT Digital"
              referrerPolicy="no-referrer"
              className="h-36 w-36 rounded-2xl object-cover shadow-xl"
            />
            <h2 className="font-display mt-4 text-2xl font-bold">RT Digital</h2>
            <p className="font-mono mt-1 text-xs text-sky-400">Versi 2.4.0 · 100% Offline PWA</p>
          </div>

          <div className="space-y-4 md:col-span-8">
            <div className="flex items-center gap-2">
              <Info className="h-5 w-5 text-sky-500" />
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Tentang Aplikasi &amp; Hak Cipta
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <strong>RT Digital</strong> adalah aplikasi Progressive Web App (PWA) administrasi
              Rukun Tetangga modern yang dirancang untuk pengelolaan kependudukan cepat secara
              100% offline dengan IndexedDB, penyimpanan folder perangkat lokal, dan ekspor cadangan
              JSON tanpa ketergantungan layanan cloud atau biaya berlangganan.
            </p>

            <div className="grid grid-cols-1 gap-3 border-y border-slate-200 py-4 text-xs dark:border-slate-800 sm:grid-cols-2">
              <div>
                <p className="text-slate-500">Versi Aplikasi</p>
                <p className="font-mono font-bold text-slate-900 dark:text-white">
                  v2.4.0 (100% Offline PWA)
                </p>
              </div>
              <div>
                <p className="text-slate-500">Tahun Pembuatan</p>
                <p className="font-mono font-bold text-slate-900 dark:text-white">
                  November 2026
                </p>
              </div>
              <div>
                <p className="text-slate-500">Arsitektur Penyimpanan</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  IndexedDB · Folder Lokal · Cadangan JSON (Tanpa Cloud)
                </p>
              </div>
              <div>
                <p className="text-slate-500">Pemegang Hak Cipta</p>
                <p className="font-display text-sm font-extrabold tracking-wide text-sky-600 dark:text-sky-400">
                  © RIZAL ANGGARA
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Seluruh rancangan antarmuka, struktur administrasi kependudukan RT, dan hak kekayaan
              intelektual dilindungi. Hak Cipta © 2026 <strong>RIZAL ANGGARA</strong>.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
