import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { assetUrl } from '../utils/assetUrl';
import type {
  DesilStatus,
  DomicileStatus,
  FamilyRole,
  Gender,
  KtpStatus,
  MbgPlace,
  Resident,
  ResidentStatus,
  RTDatabase,
} from '../types/rt';
import {
  deriveDesilStatus,
  DESIL_STATUS_OPTIONS,
  desilStatusToNumber,
  DOMICILE_STATUS_OPTIONS,
  getKepalaKeluargaKKOptions,
} from '../utils/rtLogic';
import { ModalPortal } from './ModalPortal';
import { SearchableDropboxInput } from './FuturisticDropbox';

export interface LockedKKContext {
  noKK: string;
  kepalaNama?: string;
  alamatRumah: string;
  agama?: string;
  desil?: number;
  statusDesil?: DesilStatus;
}

interface ResidentFormModalProps {
  open: boolean;
  db: RTDatabase;
  editingResident: Resident | null;
  lockedKK?: LockedKKContext | null;
  onClose: () => void;
  onSave: (resident: Resident, isNew: boolean) => void;
}

const EMPTY_FORM: Omit<Resident, 'id' | 'createdAt' | 'updatedAt'> = {
  nik: '',
  noKK: '',
  nama: '',
  tempatLahir: '',
  tanggalLahir: '1990-01-01',
  jenisKelamin: 'Laki-laki',
  agama: 'Islam',
  pendidikan: 'SMA',
  pekerjaan: '',
  statusPerkawinan: 'Kawin',
  hubunganKeluarga: 'Kepala Keluarga',
  alamatKtp: '',
  statusDomisili: 'Permanen',
  domisiliBerbeda: false,
  alamatDomisili: '',
  ktpStatus: 'Belum Verifikasi',
  ktpCatatan: '',
  statusWarga: 'Aktif',
  noHp: '',
  noDarurat: '',
  namaKontakDarurat: '',
  bansosPrograms: [],
  mbgRecipient: false,
  mbgKategori: '',
  tempatMbg: '',
  desil: 5,
  statusDesil: 'Belum Cek Desil',
  bkb: false,
  bkr: false,
  bkl: false,
  ibuHamil: false,
  riwayatKesehatan: '',
  tanggalMasuk: '',
  catatan: '',
};

export const ResidentFormModal: React.FC<ResidentFormModalProps> = ({
  open,
  db,
  editingResident,
  lockedKK,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<Omit<Resident, 'id' | 'createdAt' | 'updatedAt'>>(EMPTY_FORM);
  const [kkPickerQuery, setKkPickerQuery] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const kepalaKeluargaKKOptions = useMemo(() => {
    return getKepalaKeluargaKKOptions(db.residents).map((opt) => ({
      value: opt.noKK,
      label: opt.kepalaNama,
      sublabel: `No. KK ${opt.noKK} · ${opt.memberCount} anggota`,
      alamat: opt.alamat,
    }));
  }, [db.residents]);

  const kkDirectory = useMemo(() => {
    const map = new Map<string, Resident[]>();
    for (const r of db.residents) {
      const kk = r.noKK?.trim();
      if (!kk) continue;
      const list = map.get(kk) ?? [];
      list.push(r);
      map.set(kk, list);
    }
    return map;
  }, [db.residents]);

  const matchingFormKK = useMemo(() => {
    const trimmed = form.noKK.trim();
    if (!trimmed) return null;
    const members = kkDirectory.get(trimmed);
    return members && members.length > 0 ? { noKK: trimmed, members } : null;
  }, [form.noKK, kkDirectory]);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (editingResident) {
      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = editingResident;
      setForm({
        ...EMPTY_FORM,
        ...rest,
        alamatDomisili: rest.alamatDomisili || rest.alamatKtp || db.profile.alamatLingkungan,
        alamatKtp: rest.alamatKtp || rest.alamatDomisili || db.profile.alamatLingkungan,
        statusDomisili: rest.statusDomisili ?? (rest.domisiliBerbeda ? 'Non Permanen' : 'Permanen'),
        statusDesil: deriveDesilStatus(rest),
        tempatMbg: rest.tempatMbg ?? '',
      });
      const existingHead = kepalaKeluargaKKOptions.find((k) => k.value === rest.noKK);
      setKkPickerQuery(existingHead ? `${existingHead.label} (${existingHead.value})` : rest.noKK);
      return;
    }

    if (lockedKK) {
      const baseDesil = lockedKK.desil ?? 5;
      const baseStatusDesil =
        lockedKK.statusDesil ?? deriveDesilStatus({ desil: baseDesil, statusDesil: undefined });
      const baseAddr = lockedKK.alamatRumah || db.profile.alamatLingkungan;
      setForm({
        ...EMPTY_FORM,
        noKK: lockedKK.noKK,
        tempatLahir: db.profile.kota,
        agama: lockedKK.agama || 'Islam',
        hubunganKeluarga: 'Anak',
        statusPerkawinan: 'Belum Kawin',
        alamatKtp: baseAddr,
        alamatDomisili: baseAddr,
        desil: baseDesil,
        statusDesil: baseStatusDesil,
        tanggalMasuk: new Date().toISOString().slice(0, 10),
      });
      setKkPickerQuery(
        lockedKK.kepalaNama ? `${lockedKK.kepalaNama} (${lockedKK.noKK})` : lockedKK.noKK
      );
      return;
    }

    setForm({
      ...EMPTY_FORM,
      tempatLahir: db.profile.kota,
      alamatDomisili: db.profile.alamatLingkungan,
      alamatKtp: db.profile.alamatLingkungan,
      tanggalMasuk: new Date().toISOString().slice(0, 10),
    });
    setKkPickerQuery('');
  }, [open, editingResident, lockedKK, db.profile.alamatLingkungan, db.profile.kota, kepalaKeluargaKKOptions]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!/^\d{16}$/.test(form.nik.trim())) {
      setFormError('NIK wajib tepat 16 digit angka.');
      return;
    }
    if (!/^\d{16}$/.test(form.noKK.trim())) {
      setFormError('Nomor Kartu Keluarga (KK) wajib tepat 16 digit angka.');
      return;
    }
    if (form.nama.trim().length < 2) {
      setFormError('Nama lengkap warga wajib diisi.');
      return;
    }

    const now = new Date().toISOString();
    const resolvedStatusDesil: DesilStatus = form.statusDesil ?? deriveDesilStatus(form);
    const resolvedDomisili: DomicileStatus =
      form.statusDomisili ?? (form.domisiliBerbeda ? 'Non Permanen' : 'Permanen');
    const isKkDifferent = form.domisiliBerbeda || resolvedDomisili !== 'Permanen';
    const resolvedDomisiliAddr =
      form.alamatDomisili.trim() || form.alamatKtp.trim() || db.profile.alamatLingkungan;
    const resolvedKkAddr = isKkDifferent
      ? form.alamatKtp.trim() || resolvedDomisiliAddr
      : resolvedDomisiliAddr;

    const payload: Resident = {
      ...form,
      id: editingResident?.id ?? `res-${Date.now()}`,
      nik: form.nik.trim(),
      noKK: form.noKK.trim(),
      nama: form.nama.trim(),
      tempatLahir: form.tempatLahir.trim() || db.profile.kota,
      alamatDomisili: resolvedDomisiliAddr,
      alamatKtp: resolvedKkAddr,
      statusDomisili: resolvedDomisili,
      domisiliBerbeda: isKkDifferent,
      statusDesil: resolvedStatusDesil,
      desil: desilStatusToNumber(resolvedStatusDesil),
      tempatMbg: form.mbgRecipient ? form.tempatMbg || '' : '',
      mbgKategori: form.mbgRecipient ? form.mbgKategori : undefined,
      riwayatKesehatan: form.riwayatKesehatan?.trim() || undefined,
      tanggalMasuk: form.tanggalMasuk || undefined,
      catatan: form.catatan?.trim() || undefined,
      createdAt: editingResident?.createdAt ?? now,
      updatedAt: now,
    };

    onSave(payload, !editingResident);
    onClose();
  };

  const modalTitle = editingResident
    ? 'Sunting Data Warga (26 Kolom)'
    : lockedKK
      ? `Tambah Anggota ke KK ${lockedKK.noKK}`
      : 'Input Data Warga Baru (26 Kolom)';

  return (
    <ModalPortal open={open} ariaLabel={modalTitle} onClose={onClose}>
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-sky-500/30 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <img
              src={assetUrl('assets/png/icon-warga.png')}
              alt=""
              aria-hidden="true"
              className="h-9 w-9 shrink-0 object-contain"
            />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {modalTitle}
              </h2>
              <p className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                {lockedKK
                  ? `Kepala Keluarga: ${lockedKK.kepalaNama || '-'} · Domisili wilayah RT ${db.profile.nomorRT} / RW ${db.profile.nomorRW}`
                  : `Pendataan khusus warga berdomisili di wilayah RT ${db.profile.nomorRT} / RW ${db.profile.nomorRW} (${db.profile.namaLingkungan})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup form warga"
            onClick={onClose}
            className="btn-3d-icon"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rf-nik" className="mb-1 block text-xs font-semibold">
              Nomor NIK (16 Digit) *
            </label>
            <input
              id="rf-nik"
              type="text"
              maxLength={16}
              required
              value={form.nik}
              onChange={(e) => setForm({ ...form, nik: e.target.value.replace(/\D/g, '') })}
              placeholder="327501..."
              className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
            />
          </div>

          <div>
            <label htmlFor="rf-kk" className="mb-1 block text-xs font-semibold">
              Nomor Kartu Keluarga / KK (16 Digit) *
            </label>
            <input
              id="rf-kk"
              type="text"
              list="rf-existing-kk-datalist"
              maxLength={16}
              required
              readOnly={Boolean(lockedKK)}
              value={form.noKK}
              onChange={(e) => setForm({ ...form, noKK: e.target.value.replace(/\D/g, '') })}
              placeholder="Masukkan atau pilih Nomor KK"
              className={`rt-hud-input w-full px-3 py-2 font-mono text-sm ${
                lockedKK ? 'cursor-not-allowed opacity-85' : ''
              }`}
            />
            <datalist id="rf-existing-kk-datalist">
              {kepalaKeluargaKKOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </datalist>
          </div>

          {/* Dropbox Pilihan Otomatis Khusus Kepala Keluarga */}
          {!lockedKK && (
            <div className="sm:col-span-2">
              <label
                htmlFor="rf-kk-kepala-dropbox"
                className="mb-1 block text-xs font-semibold text-sky-700 dark:text-sky-300"
              >
                Dropbox Pilihan Otomatis KK — Khusus Kepala Keluarga
              </label>
              <SearchableDropboxInput
                inputId="rf-kk-kepala-dropbox"
                value={kkPickerQuery}
                onChange={(val) => {
                  setKkPickerQuery(val);
                  const digits = val.replace(/\D/g, '');
                  if (digits.length === 16) {
                    setForm((prev) => ({ ...prev, noKK: digits }));
                  }
                }}
                onSelectSuggestion={(item) => {
                  const selected = kepalaKeluargaKKOptions.find((k) => k.value === item.value);
                  setKkPickerQuery(`${item.label} (${item.value})`);
                  setForm((prev) => ({
                    ...prev,
                    noKK: item.value,
                    alamatKtp:
                      !editingResident && selected?.alamat ? selected.alamat : prev.alamatKtp,
                  }));
                }}
                suggestions={kepalaKeluargaKKOptions.map(({ value, label, sublabel }) => ({
                  value,
                  label,
                  sublabel,
                }))}
                headerLabel="Pilih Kepala Keluarga (otomatis mengisi Nomor KK)"
                emptyText="Tidak ditemukan Kepala Keluarga cocok — ketik Nomor KK baru di kolom atas."
                ariaLabel="Pilih Kepala Keluarga untuk acuan Kartu Keluarga"
                placeholder="Ketik nama Kepala Keluarga atau Nomor KK untuk pilih otomatis..."
              />
            </div>
          )}

          {matchingFormKK && (
            <p className="rounded-lg border border-sky-500/30 bg-sky-50/80 px-3 py-1.5 text-[11px] text-sky-800 dark:bg-sky-950/40 dark:text-sky-200 sm:col-span-2">
              Tergabung dalam <strong>1 Kartu Keluarga</strong> bersama:{' '}
              {matchingFormKK.members.map((m) => m.nama).join(', ')} (
              <span className="font-mono font-bold">{matchingFormKK.members.length}</span>)
            </p>
          )}

          <div>
            <label htmlFor="rf-nama" className="mb-1 block text-xs font-semibold">
              Nama Lengkap *
            </label>
            <input
              id="rf-nama"
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              className="rt-hud-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="rf-tempat-lahir" className="mb-1 block text-xs font-semibold">
              Tempat Lahir
            </label>
            <input
              id="rf-tempat-lahir"
              type="text"
              value={form.tempatLahir}
              onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
              placeholder="Mis. Bandung"
              className="rt-hud-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="rf-tgl" className="mb-1 block text-xs font-semibold">
                Tanggal Lahir *
              </label>
              <input
                id="rf-tgl"
                type="date"
                required
                value={form.tanggalLahir}
                onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="rf-jk" className="mb-1 block text-xs font-semibold">
                Jenis Kelamin
              </label>
              <select
                id="rf-jk"
                value={form.jenisKelamin}
                onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as Gender })}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="rf-agama" className="mb-1 block text-xs font-semibold">
                Agama
              </label>
              <select
                id="rf-agama"
                value={form.agama}
                onChange={(e) => setForm({ ...form, agama: e.target.value })}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              >
                <option value="Islam">Islam</option>
                <option value="Kristen">Kristen</option>
                <option value="Katolik">Katolik</option>
                <option value="Hindu">Hindu</option>
                <option value="Buddha">Buddha</option>
                <option value="Konghucu">Konghucu</option>
              </select>
            </div>
            <div>
              <label htmlFor="rf-status-nikah" className="mb-1 block text-xs font-semibold">
                Status Nikah
              </label>
              <select
                id="rf-status-nikah"
                value={
                  form.statusPerkawinan === 'Cerai Hidup' || form.statusPerkawinan === 'Cerai Mati'
                    ? 'Cerai'
                    : form.statusPerkawinan
                }
                onChange={(e) =>
                  setForm({
                    ...form,
                    statusPerkawinan: e.target.value as Resident['statusPerkawinan'],
                  })
                }
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              >
                <option value="Belum Kawin">Belum Kawin</option>
                <option value="Kawin">Kawin</option>
                <option value="Cerai">Cerai</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="rf-pekerjaan" className="mb-1 block text-xs font-semibold">
                Pekerjaan
              </label>
              <input
                id="rf-pekerjaan"
                type="text"
                value={form.pekerjaan}
                onChange={(e) => setForm({ ...form, pekerjaan: e.target.value })}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="rf-pendidikan" className="mb-1 block text-xs font-semibold">
                Pendidikan
              </label>
              <input
                id="rf-pendidikan"
                type="text"
                value={form.pendidikan}
                onChange={(e) => setForm({ ...form, pendidikan: e.target.value })}
                placeholder="SD/SMP/SMA/S1"
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rf-hub" className="mb-1 block text-xs font-semibold">
              Hubungan Keluarga / Kepala Keluarga
            </label>
            <select
              id="rf-hub"
              value={form.hubunganKeluarga}
              onChange={(e) => setForm({ ...form, hubunganKeluarga: e.target.value as FamilyRole })}
              className="rt-hud-input w-full px-3 py-2 text-sm"
            >
              <option value="Kepala Keluarga">Kepala Keluarga (Ya)</option>
              <option value="Istri">Istri (Tidak)</option>
              <option value="Anak">Anak (Tidak)</option>
              <option value="Orang Tua">Orang Tua (Tidak)</option>
              <option value="Famili Lain">Famili Lain (Tidak)</option>
            </select>
          </div>

          <div>
            <label htmlFor="rf-status-domisili" className="mb-1 block text-xs font-semibold">
              Status Domisili
            </label>
            <select
              id="rf-status-domisili"
              value={form.statusDomisili ?? 'Permanen'}
              onChange={(e) => {
                const nextDom = e.target.value as DomicileStatus;
                setForm({
                  ...form,
                  statusDomisili: nextDom,
                  domisiliBerbeda: nextDom !== 'Permanen',
                });
              }}
              className="rt-hud-input w-full px-3 py-2 text-sm"
            >
              {DOMICILE_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rf-hp" className="mb-1 block text-xs font-semibold">
              No. HP / WhatsApp
            </label>
            <input
              id="rf-hp"
              type="tel"
              value={form.noHp}
              onChange={(e) => setForm({ ...form, noHp: e.target.value })}
              placeholder="0812..."
              className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
            />
          </div>

          <div>
            <label htmlFor="rf-darurat" className="mb-1 block text-xs font-semibold">
              No. HP Darurat (Opsional)
            </label>
            <input
              id="rf-darurat"
              type="tel"
              value={form.noDarurat ?? ''}
              onChange={(e) => setForm({ ...form, noDarurat: e.target.value })}
              placeholder="Opsional — kontak keluarga dekat"
              className="rt-hud-input w-full px-3 py-2 font-mono text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="rf-alamat-domisili" className="mb-1 block text-xs font-semibold">
              Alamat Domisili Wilayah RT {db.profile.nomorRT} / RW {db.profile.nomorRW} (Blok / No. Rumah) *
            </label>
            <input
              id="rf-alamat-domisili"
              type="text"
              value={form.alamatDomisili}
              onChange={(e) => setForm({ ...form, alamatDomisili: e.target.value })}
              placeholder={`Contoh: Blok B No. 10, RT ${db.profile.nomorRT}/RW ${db.profile.nomorRW}`}
              className="rt-hud-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <input
                type="checkbox"
                checked={form.domisiliBerbeda}
                onChange={(e) =>
                  setForm({
                    ...form,
                    domisiliBerbeda: e.target.checked,
                    statusDomisili: e.target.checked
                      ? form.statusDomisili === 'Permanen'
                        ? 'Non Permanen'
                        : form.statusDomisili
                      : 'Permanen',
                  })
                }
                className="h-4 w-4 rounded"
              />
              <span>Alamat Kartu Keluarga Berbeda (dari alamat domisili RT {db.profile.nomorRT} / RW {db.profile.nomorRW})</span>
            </label>
            {form.domisiliBerbeda && (
              <input
                type="text"
                placeholder="Masukkan alamat lengkap sesuai Kartu Keluarga (KK)..."
                value={form.alamatKtp}
                onChange={(e) => setForm({ ...form, alamatKtp: e.target.value })}
                className="mt-2 w-full rounded-xl border border-amber-400 bg-white px-3 py-2 text-sm dark:bg-slate-950"
              />
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <div>
              <label htmlFor="rf-ktp-status" className="mb-1 block text-xs font-semibold">
                Status KTP
              </label>
              <select
                id="rf-ktp-status"
                value={form.ktpStatus}
                onChange={(e) => setForm({ ...form, ktpStatus: e.target.value as KtpStatus })}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              >
                <option value="Terverifikasi">Terverifikasi</option>
                <option value="Belum Verifikasi">Belum Verifikasi</option>
                <option value="Perlu Perbaikan">Perlu Perbaikan</option>
              </select>
            </div>
            <div>
              <label htmlFor="rf-status-warga" className="mb-1 block text-xs font-semibold">
                Status Warga
              </label>
              <select
                id="rf-status-warga"
                value={form.statusWarga}
                onChange={(e) => setForm({ ...form, statusWarga: e.target.value as ResidentStatus })}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              >
                <option value="Aktif">Aktif</option>
                <option value="Mutasi Masuk">Mutasi Masuk</option>
                <option value="Mutasi Keluar">Mutasi Keluar</option>
              </select>
            </div>
            <div>
              <label htmlFor="rf-status-desil" className="mb-1 block text-xs font-semibold">
                Status Desil
              </label>
              <select
                id="rf-status-desil"
                value={form.statusDesil ?? deriveDesilStatus(form)}
                onChange={(e) => {
                  const nextDesilStatus = e.target.value as DesilStatus;
                  setForm({
                    ...form,
                    statusDesil: nextDesilStatus,
                    desil: desilStatusToNumber(nextDesilStatus),
                  });
                }}
                className="rt-hud-input w-full px-2.5 py-2 text-xs"
              >
                {DESIL_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bansos & MBG Checkboxes */}
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-semibold">Bansos Diterima</p>
            <div className="flex flex-wrap gap-2">
              {db.bansosCriteria.map((prog) => {
                const checked = form.bansosPrograms.includes(prog);
                return (
                  <label
                    key={prog}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setForm({
                          ...form,
                          bansosPrograms: checked
                            ? form.bansosPrograms.filter((p) => p !== prog)
                            : [...form.bansosPrograms, prog],
                        })
                      }
                    />
                    <span>{prog}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              <input
                type="checkbox"
                checked={form.mbgRecipient}
                onChange={(e) => setForm({ ...form, mbgRecipient: e.target.checked })}
                className="h-4 w-4"
              />
              <span>Penerima MBG (Ya/Tidak)</span>
            </label>
            {form.mbgRecipient && (
              <>
                <select
                  aria-label="Kategori MBG"
                  value={form.mbgKategori ?? ''}
                  onChange={(e) => setForm({ ...form, mbgKategori: e.target.value })}
                  className="rt-hud-input px-3 py-1.5 text-xs"
                >
                  <option value="">Pilih Kategori MBG</option>
                  {db.mbgCriteria.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Tempat MBG"
                  value={form.tempatMbg ?? ''}
                  onChange={(e) => setForm({ ...form, tempatMbg: e.target.value as MbgPlace })}
                  className="rt-hud-input px-3 py-1.5 text-xs"
                >
                  <option value="">Tempat MBG...</option>
                  <option value="Sekolah">Sekolah</option>
                  <option value="RW">RW</option>
                  <option value="Tempat Lain">Tempat Lain</option>
                </select>
              </>
            )}
          </div>

          {/* Program Keluarga (BKB / BKR / BKL / Ibu Hamil) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40 sm:col-span-2">
            <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              Kelompok Bina Keluarga &amp; Status Kesehatan Khusus
            </p>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(form.bkb)}
                  onChange={(e) => setForm({ ...form, bkb: e.target.checked })}
                />
                <span>BKB (Bina Keluarga Balita)</span>
              </label>
              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(form.bkr)}
                  onChange={(e) => setForm({ ...form, bkr: e.target.checked })}
                />
                <span>BKR (Bina Keluarga Remaja)</span>
              </label>
              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(form.bkl)}
                  onChange={(e) => setForm({ ...form, bkl: e.target.checked })}
                />
                <span>BKL (Bina Keluarga Lansia)</span>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                <input
                  type="checkbox"
                  checked={Boolean(form.ibuHamil)}
                  onChange={(e) => setForm({ ...form, ibuHamil: e.target.checked })}
                />
                <span>Ibu Hamil</span>
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="rf-kesehatan" className="mb-1 block text-xs font-semibold">
              Riwayat Kesehatan
            </label>
            <input
              id="rf-kesehatan"
              type="text"
              value={form.riwayatKesehatan ?? ''}
              onChange={(e) => setForm({ ...form, riwayatKesehatan: e.target.value })}
              placeholder="Mis. Sehat / Hipertensi / Kontrol Kehamilan"
              className="rt-hud-input w-full px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label htmlFor="rf-tgl-masuk" className="mb-1 block text-xs font-semibold">
              Tanggal Masuk RT
            </label>
            <input
              id="rf-tgl-masuk"
              type="date"
              value={form.tanggalMasuk ?? ''}
              onChange={(e) => setForm({ ...form, tanggalMasuk: e.target.value })}
              className="rt-hud-input w-full px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="rf-catatan" className="mb-1 block text-xs font-semibold">
              Catatan
            </label>
            <input
              id="rf-catatan"
              type="text"
              value={form.catatan ?? ''}
              onChange={(e) => setForm({ ...form, catatan: e.target.value })}
              placeholder="Catatan tambahan pengurus RT..."
              className="rt-hud-input w-full px-3 py-2 text-xs"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-red-600 sm:col-span-2">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:col-span-2">
            <button type="button" onClick={onClose} className="btn-3d btn-3d-surface px-4 py-2 text-xs">
              Batal
            </button>
            <button type="submit" className="btn-3d btn-3d-primary px-5 py-2 text-xs">
              {editingResident
                ? 'Simpan Perubahan'
                : lockedKK
                  ? 'Simpan Anggota ke KK'
                  : 'Simpan Data Warga'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};
