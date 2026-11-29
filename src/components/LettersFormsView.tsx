import React, { useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageCircle,
  Plus,
  Printer,
  ScrollText,
  Trash2,
} from 'lucide-react';
import type { LetterArchive, RTDatabase } from '../types/rt';
import {
  buildAlamatWilayahTinggal,
  buildOfficialLetterIdentityRows,
  buildRTKopSuratLines,
  buildWhatsAppUrl,
  createDefaultReportPeriod,
  formatIndonesianDate,
  isDateInReportPeriod,
  type ReportPeriodFilter,
} from '../utils/rtLogic';
import {
  exportFormDocument,
  exportOfficialLetterPDF,
  OFFICIAL_LETTER_LOGO_PATH,
} from '../services/exporters';
import { ReportPeriodBar } from './ReportPeriodBar';
import { SearchableDropboxInput } from './FuturisticDropbox';

interface LettersFormsViewProps {
  db: RTDatabase;
  operatorName: string;
  onAddLetter: (letter: LetterArchive) => void;
  onRequestDeleteLetter: (letter: LetterArchive) => void;
}

const FORM_TEMPLATES: {
  id: string;
  title: string;
  desc: string;
  defaultFields: { label: string; value: string }[];
}[] = [
  {
    id: 'f101',
    title: 'Formulir F-1.01 — Biodata Keluarga & Penduduk',
    desc: 'Formulir pendaftaran/pemutakhiran data biodata penduduk tingkat RT/Kelurahan.',
    defaultFields: [
      { label: 'Nama Kepala Keluarga', value: '' },
      { label: 'Nomor Kartu Keluarga (KK)', value: '' },
      { label: 'Alamat Lengkap', value: '' },
      { label: 'Jumlah Anggota Keluarga', value: '' },
      { label: 'Nomor Telepon / HP', value: '' },
      { label: 'Keterangan Perubahan Data', value: '' },
    ],
  },
  {
    id: 'f102',
    title: 'Formulir F-1.02 — Pendaftaran Peristiwa Kependudukan',
    desc: 'Permohonan penerbitan KTP-el baru, perubahan elemen data, atau pindah datang.',
    defaultFields: [
      { label: 'Nama Pemohon', value: '' },
      { label: 'NIK Pemohon', value: '' },
      { label: 'Nomor KK', value: '' },
      { label: 'Jenis Permohonan (KTP/KK/Pindah)', value: 'Pembaruan KTP-el / KK' },
      { label: 'Alamat Asal / Domisili', value: '' },
      { label: 'Alasan Permohonan', value: '' },
    ],
  },
  {
    id: 'domisili',
    title: 'Formulir Pernyataan Domisili Warga Kontrak / Sementara',
    desc: 'Untuk warga yang berdomisili di lingkungan RT dengan alamat KTP berbeda.',
    defaultFields: [
      { label: 'Nama Lengkap', value: '' },
      { label: 'NIK', value: '' },
      { label: 'Alamat Sesuai KTP', value: '' },
      { label: 'Alamat Domisili Saat Ini', value: '' },
      { label: 'Nama Pemilik Rumah / Kontrakan', value: '' },
      { label: 'Mulai Menempati Sejak', value: '' },
    ],
  },
  {
    id: 'sanggah',
    title: 'Formulir Pengajuan Bansos / MBG / Sanggah Desil DTKS',
    desc: 'Berkas usulan kelayakan penerima bantuan sosial & perbaikan peringkat desil.',
    defaultFields: [
      { label: 'Nama Kepala Keluarga / Pemohon', value: '' },
      { label: 'NIK & No. KK', value: '' },
      { label: 'Program Diusulkan (Bansos / MBG / Sanggah)', value: '' },
      { label: 'Desil Saat Ini & Usulan Desil', value: '' },
      { label: 'Kondisi Pekerjaan & Penghasilan', value: '' },
      { label: 'Jumlah Tanggungan Keluarga', value: '' },
    ],
  },
];

export const LettersFormsView: React.FC<LettersFormsViewProps> = ({
  db,
  operatorName,
  onAddLetter,
  onRequestDeleteLetter,
}) => {
  const [subTab, setSubTab] = useState<'pengantar' | 'undangan' | 'formulir'>('pengantar');
  const [archivePeriod, setArchivePeriod] = useState<ReportPeriodFilter>(() =>
    createDefaultReportPeriod()
  );
  const [filterArchiveByPeriod, setFilterArchiveByPeriod] = useState(false);

  // Surat Pengantar state
  const [selectedResidentId, setSelectedResidentId] = useState(db.residents[0]?.id ?? '');
  const [residentSearchQuery, setResidentSearchQuery] = useState(db.residents[0]?.nama ?? '');
  const residentDropboxOptions = useMemo(
    () =>
      db.residents.map((r) => ({
        value: r.id,
        label: r.nama,
        sublabel: `${r.alamatDomisili || r.alamatKtp} · NIK ${r.nik}`,
      })),
    [db.residents]
  );
  const [jenisSurat, setJenisSurat] =
    useState<LetterArchive['jenisSurat']>('Surat Pengantar KTP/KK');
  const [statusWargaNegara, setStatusWargaNegara] = useState<string>(
    'Warga Negara Indonesia (WNI)'
  );
  const [keperluan, setKeperluan] = useState('Pengurusan administrasi kependudukan di Kelurahan');
  const [isiTambahan, setIsiTambahan] = useState(
    'Demikian surat pengantar ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.'
  );

  // Undangan state
  const [undanganJudul, setUndanganJudul] = useState('Undangan Rapat Rutin & Kerja Bakti Warga');
  const [undanganTanggal, setUndanganTanggal] = useState('Minggu, 06 Desember 2026');
  const [undanganJam, setUndanganJam] = useState('08.00 WIB s.d. Selesai');
  const [undanganTempat, setUndanganTempat] = useState(db.profile.alamatSekretariat);
  const [undanganAcara, setUndanganAcara] = useState(
    '1. Evaluasi kas & iuran bulanan RT\n2. Pemutakhiran data Bansos & MBG\n3. Kerja bakti saluran lingkungan'
  );
  const [targetMode, setTargetMode] = useState<'all' | 'kepala' | 'selected'>('kepala');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);

  // Formulir state
  const [selectedTemplateId, setSelectedTemplateId] = useState(FORM_TEMPLATES[0].id);
  const [formFields, setFormFields] = useState(FORM_TEMPLATES[0].defaultFields);

  const activeResidents = useMemo(
    () => db.residents.filter((r) => r.statusWarga !== 'Mutasi Keluar'),
    [db.residents]
  );

  const filteredLetters = useMemo(() => {
    if (!filterArchiveByPeriod) return db.letters;
    return db.letters.filter((l) => isDateInReportPeriod(l.tanggalSurat, archivePeriod));
  }, [db.letters, filterArchiveByPeriod, archivePeriod]);

  const invitationRecipients = useMemo(() => {
    if (targetMode === 'all') return activeResidents;
    if (targetMode === 'kepala') {
      return activeResidents.filter((r) => r.hubunganKeluarga === 'Kepala Keluarga');
    }
    return activeResidents.filter((r) => selectedRecipientIds.includes(r.id));
  }, [activeResidents, targetMode, selectedRecipientIds]);

  const selectedResident = useMemo(
    () => db.residents.find((r) => r.id === selectedResidentId) ?? db.residents[0] ?? null,
    [db.residents, selectedResidentId]
  );

  const alamatWilayahTinggal = useMemo(
    () => buildAlamatWilayahTinggal(db.profile),
    [db.profile]
  );

  const selectedResidentTTL = selectedResident
    ? `${selectedResident.tempatLahir || '-'}, ${formatIndonesianDate(selectedResident.tanggalLahir)}`
    : '-';

  const selectedResidentDomisili = selectedResident
    ? selectedResident.alamatDomisili || selectedResident.alamatKtp || '-'
    : '-';

  const previewIdentityRows = useMemo(
    () =>
      buildOfficialLetterIdentityRows({
        penerimaNama: selectedResident?.nama ?? '-',
        penerimaNik: selectedResident?.nik ?? '-',
        penerimaTempatTanggalLahir: selectedResidentTTL,
        penerimaJenisKelamin: selectedResident?.jenisKelamin ?? '-',
        penerimaAgama: selectedResident?.agama ?? '-',
        penerimaStatusWargaNegara: statusWargaNegara,
        penerimaAlamatWilayahTinggal: alamatWilayahTinggal,
        penerimaAlamatDomisili: selectedResidentDomisili,
        keperluan: keperluan.trim() || '-',
      }),
    [
      selectedResident,
      selectedResidentTTL,
      statusWargaNegara,
      alamatWilayahTinggal,
      selectedResidentDomisili,
      keperluan,
    ]
  );

  const handleGenerateLetter = (e: React.FormEvent) => {
    e.preventDefault();
    const res = selectedResident;
    if (!res) return;
    const seq = String(db.letters.length + 43).padStart(3, '0');
    const monthRoman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][
      new Date().getMonth()
    ];
    const nomorSurat = `${seq}/SP-RT${db.profile.nomorRT}/RW${db.profile.nomorRW}/${monthRoman}/${new Date().getFullYear()}`;
    const tanggalSurat = new Date().toISOString().slice(0, 10);
    const ttlFormatted = `${res.tempatLahir || '-'}, ${formatIndonesianDate(res.tanggalLahir)}`;
    const domisiliAddr = res.alamatDomisili || res.alamatKtp || '-';

    const archive: LetterArchive = {
      id: `let-${Date.now()}`,
      nomorSurat,
      jenisSurat,
      penerimaNama: res.nama,
      penerimaNik: res.nik,
      penerimaNoKK: res.noKK,
      penerimaTempatTanggalLahir: ttlFormatted,
      penerimaJenisKelamin: res.jenisKelamin,
      penerimaAgama: res.agama,
      penerimaStatusWargaNegara: statusWargaNegara,
      penerimaAlamatWilayahTinggal: alamatWilayahTinggal,
      penerimaAlamatDomisili: domisiliAddr,
      keperluan: keperluan.trim(),
      tanggalSurat,
      isiRingkas: isiTambahan.trim(),
      createdBy: operatorName,
      createdAt: new Date().toISOString(),
    };
    onAddLetter(archive);

    void exportOfficialLetterPDF(db.profile, {
      nomorSurat,
      judulSurat: jenisSurat,
      tanggalSurat,
      penerimaNama: res.nama,
      penerimaNik: res.nik,
      penerimaNoKK: res.noKK,
      penerimaTempatTanggalLahir: ttlFormatted,
      penerimaJenisKelamin: res.jenisKelamin,
      penerimaAgama: res.agama,
      penerimaStatusWargaNegara: statusWargaNegara,
      penerimaAlamatWilayahTinggal: alamatWilayahTinggal,
      penerimaAlamatDomisili: domisiliAddr,
      alamat: domisiliAddr,
      keperluan: keperluan.trim(),
      isiParagraf: isiTambahan.trim(),
    });
  };

  const buildInvitationText = (recipientName: string) =>
    [
      `*UNDANGAN RESMI RT ${db.profile.nomorRT} / RW ${db.profile.nomorRW}*`,
      `${db.profile.namaLingkungan}`,
      ``,
      `Yth. Bapak/Ibu *${recipientName}*,`,
      `Dengan hormat, kami mengundang Bapak/Ibu untuk hadir pada:`,
      `• Kegiatan: ${undanganJudul}`,
      `• Hari/Tanggal: ${undanganTanggal}`,
      `• Waktu: ${undanganJam}`,
      `• Tempat: ${undanganTempat}`,
      ``,
      `*Agenda:*`,
      undanganAcara,
      ``,
      `Hormat kami,`,
      `Ketua RT ${db.profile.nomorRT} (${db.profile.namaKetuaRT})`,
    ].join('\n');

  const handleDownloadInvitationPDF = () => {
    const recipientLabel =
      targetMode === 'all'
        ? `Seluruh Warga (${invitationRecipients.length} Orang)`
        : targetMode === 'kepala'
          ? `Seluruh Kepala Keluarga (${invitationRecipients.length} KK)`
          : invitationRecipients.map((r) => r.nama).join(', ') || 'Warga Terpilih';

    void exportOfficialLetterPDF(db.profile, {
      nomorSurat: `UND/${String(db.letters.length + 10).padStart(3, '0')}/RT${db.profile.nomorRT}/${new Date().getFullYear()}`,
      judulSurat: undanganJudul,
      tanggalSurat: new Date().toISOString().slice(0, 10),
      penerimaNama: recipientLabel,
      keperluan: `${undanganTanggal} · ${undanganJam} · di ${undanganTempat}`,
      isUndangan: true,
      lampiran: '-',
      undanganHariTanggal: undanganTanggal,
      undanganWaktu: undanganJam,
      undanganTempat,
      isiParagraf: `Agenda Kegiatan:\n${undanganAcara}\n\nDemikian surat undangan ini kami sampaikan. Atas perhatian dan kehadiran Bapak/Ibu/Saudara kami ucapkan terima kasih.`,
    });
  };

  const currentTemplate =
    FORM_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? FORM_TEMPLATES[0];

  const handleSelectTemplate = (id: string) => {
    setSelectedTemplateId(id);
    const tpl = FORM_TEMPLATES.find((t) => t.id === id);
    if (tpl) setFormFields(tpl.defaultFields.map((f) => ({ ...f })));
  };

  const kopLines = useMemo(() => buildRTKopSuratLines(db.profile), [db.profile]);

  return (
    <div className="space-y-5">
      <div className="rt-glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 xl:flex-row xl:items-center">
        <div className="flex items-center gap-3.5">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
            <img
              src={OFFICIAL_LETTER_LOGO_PATH}
              alt="Logo Resmi Surat Menyurat RT"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
              Surat Pengantar, Undangan &amp; Formulir Resmi
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tata Naskah Dinas Resmi Ber-Kop Logo Instansi · Cetak PDF, DOC &amp; Sheet serta Kirim WhatsApp
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {(
            [
              { id: 'pengantar', label: 'Arsip Surat' },
              { id: 'undangan', label: 'Surat Undangan' },
              { id: 'formulir', label: 'Formulir Resmi' },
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

      {/* Live Official RT-Level Kop Surat Preview Strip */}
      <div className="rounded-2xl border border-slate-300/90 bg-white p-5 text-slate-900 shadow-sm dark:border-sky-500/25">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
          <img
            src={OFFICIAL_LETTER_LOGO_PATH}
            alt="Lambang Kop Surat Resmi RT"
            className="h-16 w-16 shrink-0 object-contain"
          />
          <div className="flex-1 text-center font-serif leading-tight">
            <p className="text-sm font-extrabold tracking-wide sm:text-base">{kopLines.line1}</p>
            <p className="mt-0.5 text-xs font-bold tracking-wide sm:text-sm">{kopLines.line2}</p>
            <p className="mt-0.5 text-[11px] font-bold text-slate-800">{kopLines.line3}</p>
            <p className="mt-0.5 text-[11px] italic text-slate-700">{kopLines.line4}</p>
          </div>
        </div>
        <div className="mt-3 border-t-[3px] border-b border-slate-900 py-[1px]" />
        <p className="mt-2 text-right font-serif text-[11px] text-slate-600">
          Pratinjau Kop Surat Resmi Setingkat RT · {db.profile.kota}, {formatIndonesianDate()}
        </p>
      </div>

      {/* SUBTAB 1: SURAT PENGANTAR & ARSIP */}
      {subTab === 'pengantar' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <form
            onSubmit={handleGenerateLetter}
            className="rt-glass-panel space-y-3.5 rounded-2xl p-5 xl:col-span-5"
          >
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-sky-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Terbitkan Surat Pengantar RT
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis Surat Pengantar</label>
              <select
                value={jenisSurat}
                onChange={(e) => setJenisSurat(e.target.value as LetterArchive['jenisSurat'])}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              >
                <option value="Surat Pengantar KTP/KK">Surat Pengantar KTP/KK</option>
                <option value="Surat Keterangan Domisili">Surat Keterangan Domisili</option>
                <option value="Surat Keterangan Tidak Mampu (SKTM)">
                  Surat Keterangan Tidak Mampu (SKTM)
                </option>
                <option value="Surat Keterangan Usaha (SKU)">Surat Keterangan Usaha (SKU)</option>
                <option value="Surat Pengantar Nikah">Surat Pengantar Nikah</option>
                <option value="Surat Keterangan Kematian">Surat Keterangan Kematian</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Warga Pemohon (Search &amp; Dropbox)</label>
              <SearchableDropboxInput
                value={residentSearchQuery}
                onChange={setResidentSearchQuery}
                onSelectSuggestion={(item) => {
                  setSelectedResidentId(item.value);
                  setResidentSearchQuery(item.label);
                }}
                suggestions={residentDropboxOptions}
                ariaLabel="Cari dan pilih warga pemohon surat"
                headerLabel="Dropbox Data Warga Pemohon"
                placeholder="Ketik nama / alamat / NIK warga..."
              />
            </div>

            <div>
              <label htmlFor="letter-status-wn" className="mb-1 block text-xs font-semibold">
                Status Warga Negara *
              </label>
              <select
                id="letter-status-wn"
                value={statusWargaNegara}
                onChange={(e) => setStatusWargaNegara(e.target.value)}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              >
                <option value="Warga Negara Indonesia (WNI)">Warga Negara Indonesia (WNI)</option>
                <option value="Warga Negara Asing (WNA)">Warga Negara Asing (WNA)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Keperluan Surat *</label>
              <input
                type="text"
                required
                value={keperluan}
                onChange={(e) => setKeperluan(e.target.value)}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Paragraf Penutup / Keterangan</label>
              <textarea
                rows={3}
                value={isiTambahan}
                onChange={(e) => setIsiTambahan(e.target.value)}
                className="rt-hud-input w-full p-2.5 text-xs"
              />
            </div>

            {/* Live Preview of Official Letter Identity Fields */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 p-3 text-[11px] dark:border-slate-700/80 dark:bg-slate-950/60">
              <p className="mb-2 font-bold text-sky-700 dark:text-sky-400">
                Pratinjau Data Isi Surat Resmi:
              </p>
              <div className="space-y-1">
                {previewIdentityRows.map(([label, val]) => (
                  <div key={label} className="grid grid-cols-12 gap-1">
                    <span className="col-span-5 font-semibold text-slate-600 dark:text-slate-400">
                      {label}
                    </span>
                    <span className="col-span-7 text-slate-900 dark:text-slate-100">: {val}</span>
                  </div>
                ))}
              </div>
            </div>

            <button type="submit" className="btn-3d btn-3d-primary w-full py-2.5 text-xs">
              <Plus className="h-4 w-4" />
              <span>Arsipkan &amp; Unduh PDF Ber-Kop Resmi</span>
            </button>
          </form>

          <div className="rt-glass-panel rounded-2xl p-5 xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Arsip Digital Surat Pengantar ({filteredLetters.length})
              </h2>
              <button
                type="button"
                onClick={() => setFilterArchiveByPeriod((v) => !v)}
                className={`btn-3d-tab ${filterArchiveByPeriod ? 'btn-3d-tab-active' : ''}`}
              >
                {filterArchiveByPeriod ? 'Filter Periode: Aktif' : 'Filter Periode'}
              </button>
            </div>

            {filterArchiveByPeriod && (
              <div className="mt-3">
                <ReportPeriodBar value={archivePeriod} onChange={setArchivePeriod} compact />
              </div>
            )}

            <div className="mt-3 divide-y divide-slate-200/80 dark:divide-slate-800">
              {filteredLetters.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Belum ada surat tersimpan pada periode ini.
                </p>
              ) : (
                filteredLetters.map((l) => (
                  <div key={l.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        {l.nomorSurat} · {formatIndonesianDate(l.tanggalSurat)}
                      </p>
                      <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                        {l.jenisSurat} — {l.penerimaNama}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400">Keperluan: {l.keperluan}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const matched = db.residents.find(
                            (r) => (l.penerimaNik && r.nik === l.penerimaNik) || r.nama === l.penerimaNama
                          );
                          void exportOfficialLetterPDF(db.profile, {
                            nomorSurat: l.nomorSurat,
                            judulSurat: l.jenisSurat,
                            tanggalSurat: l.tanggalSurat,
                            penerimaNama: l.penerimaNama,
                            penerimaNik: l.penerimaNik || matched?.nik,
                            penerimaNoKK: l.penerimaNoKK || matched?.noKK,
                            penerimaTempatTanggalLahir:
                              l.penerimaTempatTanggalLahir ||
                              (matched
                                ? `${matched.tempatLahir || '-'}, ${formatIndonesianDate(matched.tanggalLahir)}`
                                : '-'),
                            penerimaJenisKelamin: l.penerimaJenisKelamin || matched?.jenisKelamin,
                            penerimaAgama: l.penerimaAgama || matched?.agama,
                            penerimaStatusWargaNegara:
                              l.penerimaStatusWargaNegara || 'Warga Negara Indonesia (WNI)',
                            penerimaAlamatWilayahTinggal:
                              l.penerimaAlamatWilayahTinggal || alamatWilayahTinggal,
                            penerimaAlamatDomisili:
                              l.penerimaAlamatDomisili ||
                              matched?.alamatDomisili ||
                              matched?.alamatKtp ||
                              '-',
                            keperluan: l.keperluan,
                            isiParagraf: l.isiRingkas,
                          });
                        }}
                        className="btn-3d btn-3d-surface px-2.5 py-1.5 text-[11px]"
                      >
                        <FileDown className="h-3.5 w-3.5 text-red-500" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus surat ${l.nomorSurat}`}
                        onClick={() => onRequestDeleteLetter(l)}
                        className="btn-3d-icon text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: SURAT UNDANGAN WARGA */}
      {subTab === 'undangan' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rt-glass-panel space-y-3.5 rounded-2xl p-5 xl:col-span-5">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-sky-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Susun Surat Undangan Resmi
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Judul / Perihal Undangan</label>
              <input
                type="text"
                value={undanganJudul}
                onChange={(e) => setUndanganJudul(e.target.value)}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold">Hari / Tanggal</label>
                <input
                  type="text"
                  value={undanganTanggal}
                  onChange={(e) => setUndanganTanggal(e.target.value)}
                  className="rt-hud-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Waktu</label>
                <input
                  type="text"
                  value={undanganJam}
                  onChange={(e) => setUndanganJam(e.target.value)}
                  className="rt-hud-input w-full px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Tempat Pelaksanaan</label>
              <input
                type="text"
                value={undanganTempat}
                onChange={(e) => setUndanganTempat(e.target.value)}
                className="rt-hud-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Susunan Acara / Agenda</label>
              <textarea
                rows={4}
                value={undanganAcara}
                onChange={(e) => setUndanganAcara(e.target.value)}
                className="rt-hud-input w-full p-2.5 text-xs"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold">Target Penerima Undangan</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: 'Seluruh Warga' },
                    { id: 'kepala', label: 'Hanya Kepala Keluarga' },
                    { id: 'selected', label: 'Hanya yang Dipilih' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetMode(opt.id)}
                    className={`btn-3d-tab ${targetMode === opt.id ? 'btn-3d-tab-active' : ''}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={handleDownloadInvitationPDF}
                className="btn-3d btn-3d-primary flex-1 py-2.5 text-xs"
              >
                <FileDown className="h-4 w-4" />
                <span>Simpan PDF Undangan Resmi</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-3d btn-3d-surface px-4 py-2.5 text-xs"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          <div className="rt-glass-panel rounded-2xl p-5 xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Daftar Penerima &amp; Kirim Undangan WhatsApp ({invitationRecipients.length} Penerima)
              </h2>
              <a
                href={buildWhatsAppUrl(
                  '',
                  buildInvitationText('Bapak/Ibu Warga RT ' + db.profile.nomorRT)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-3d btn-3d-emerald px-3 py-1.5 text-xs"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Broadcast Grup WA</span>
              </a>
            </div>

            {targetMode === 'selected' && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Centang warga yang ingin diundang:
                </p>
                <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {activeResidents.map((r) => {
                    const checked = selectedRecipientIds.includes(r.id);
                    return (
                      <label key={r.id} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedRecipientIds((prev) =>
                              checked ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                            )
                          }
                        />
                        <span className="truncate">
                          {r.nama} ({r.hubunganKeluarga})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-3 max-h-[380px] divide-y divide-slate-200/80 overflow-y-auto dark:divide-slate-800">
              {invitationRecipients.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Pilih minimal 1 penerima undangan.
                </p>
              ) : (
                invitationRecipients.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{r.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {r.hubunganKeluarga} · HP: {r.noHp || 'Belum diisi'}
                      </p>
                    </div>
                    <a
                      href={buildWhatsAppUrl(r.noHp, buildInvitationText(r.nama))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-3d btn-3d-emerald px-3 py-1.5 text-[11px]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Kirim WA</span>
                    </a>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: FORMULIR KEPENDUDUKAN (PDF, DOC, SHEET) */}
      {subTab === 'formulir' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rt-glass-panel space-y-2.5 rounded-2xl p-5 xl:col-span-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Pilih Template Formulir
            </h2>
            {FORM_TEMPLATES.map((tpl) => {
              const active = tpl.id === selectedTemplateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  className={`btn-3d w-full flex-col items-start whitespace-normal p-3.5 text-left ${
                    active ? 'btn-3d-primary' : 'btn-3d-surface'
                  }`}
                >
                  <p className="text-xs font-bold">{tpl.title}</p>
                  <p
                    className={`mt-1 text-[11px] font-normal ${
                      active ? 'text-sky-50' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tpl.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rt-glass-panel rounded-2xl p-5 xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {currentTemplate.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ber-Kop Surat Resmi Logo Instansi — simpan sebagai PDF, DOC, atau Sheet
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void exportFormDocument('pdf', db.profile, currentTemplate.title, formFields)
                  }
                  className="btn-3d btn-3d-primary px-3 py-1.5 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void exportFormDocument('doc', db.profile, currentTemplate.title, formFields)
                  }
                  className="btn-3d btn-3d-surface px-3 py-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-sky-500" />
                  <span>DOC</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void exportFormDocument('sheet', db.profile, currentTemplate.title, formFields)
                  }
                  className="btn-3d btn-3d-emerald px-3 py-1.5 text-xs"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Sheet</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {formFields.map((field, idx) => (
                <div key={field.label}>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={field.value}
                    onChange={(e) => {
                      const next = [...formFields];
                      next[idx] = { ...next[idx], value: e.target.value };
                      setFormFields(next);
                    }}
                    placeholder="Kosongkan jika ingin blanko cetak..."
                    className="rt-hud-input w-full px-3 py-2 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
