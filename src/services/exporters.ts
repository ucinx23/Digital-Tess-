import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  FamilyGroup,
  FinanceTransaction,
  MBGApplicationRecord,
  PaymentRecord,
  Resident,
  RTDatabase,
  RTProfileSettings,
} from '../types/rt';
import {
  buildAlamatWilayahTinggal,
  buildOfficialLetterIdentityRows,
  buildPublicResidentRow,
  buildRTKopSuratLines,
  calculateAge,
  filterReportDataByPeriod,
  formatIndonesianDate,
  formatPeriodFileSlug,
  formatPeriodLabel,
  formatRupiah,
  getAgeCategory,
  maskNik,
  MBG_APPLICATION_HEADERS,
  RESIDENT_26_HEADERS,
  residentTo26Row,
  type ReportPeriodFilter,
} from '../utils/rtLogic';
import {
  formatDayMonthBadge,
  formatShortDateDDMMYYYY,
  getKKIuranArrays,
  getResidentBlockAddress,
  SHORT_MONTHS,
  type AnnualCashReport,
  type AnnualDuesRecap,
  type MonthlyCashReport,
} from '../utils/financeLogic';
import { assetUrl } from '../utils/assetUrl';

/**
 * Logo resmi surat menyurat RT/RW sesuai gambar yang diunggah pengguna.
 */
export const OFFICIAL_LETTER_LOGO_PATH = assetUrl('assets/aistudio/images__3__1a08dde3.png');

interface CachedLogo {
  dataUrl: string;
  aspectRatio: number;
}

let cachedOfficialLogo: CachedLogo | null = null;
let logoLoadPromise: Promise<CachedLogo | null> | null = null;

async function loadOfficialLogoDataUrl(): Promise<CachedLogo | null> {
  if (cachedOfficialLogo) return cachedOfficialLogo;
  if (logoLoadPromise) return logoLoadPromise;

  logoLoadPromise = (async () => {
    try {
      const response = await fetch(OFFICIAL_LETTER_LOGO_PATH);
      if (!response.ok) return null;
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const aspectRatio = await new Promise<number>((resolve) => {
        const img = new Image();
        img.onload = () => {
          resolve(img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1.15);
        };
        img.onerror = () => resolve(1.15);
        img.src = dataUrl;
      });

      cachedOfficialLogo = { dataUrl, aspectRatio };
      return cachedOfficialLogo;
    } catch {
      return null;
    }
  })();

  return logoLoadPromise;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Menggambar Kop Surat Resmi Indonesia (Tata Naskah Dinas):
 * Logo di kiri, hirarki instansi rata tengah di samping kanan logo,
 * diikuti garis pembatas ganda (tebal di atas, tipis di bawah).
 */
async function addPdfOfficialLetterhead(
  doc: jsPDF,
  profile: RTProfileSettings,
  title?: string,
  subtitle?: string
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 15;
  const logo = await loadOfficialLogoDataUrl();

  const logoH = 21;
  const logoW = logo ? Math.min(27, logoH * logo.aspectRatio) : 22;

  if (logo) {
    try {
      doc.addImage(logo.dataUrl, 'PNG', marginX, 11, logoW, logoH);
    } catch {
      // ignore if PDF image decode fails
    }
  }

  // Center of text block (shifted slightly right so text centers cleanly beside left logo)
  const textCenterX = marginX + logoW + (pageWidth - marginX * 2 - logoW) / 2;
  const maxTextW = pageWidth - marginX * 2 - logoW - 4;
  const kop = buildRTKopSuratLines(profile);

  doc.setTextColor(15, 23, 42);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.text(kop.line1, textCenterX, 14.5, { align: 'center', maxWidth: maxTextW });

  doc.setFontSize(11);
  doc.text(kop.line2, textCenterX, 20, { align: 'center', maxWidth: maxTextW });

  doc.setFontSize(9.5);
  doc.text(kop.line3, textCenterX, 25, { align: 'center', maxWidth: maxTextW });

  doc.setFont('times', 'italic');
  doc.setFontSize(8.3);
  doc.text(kop.line4, textCenterX, 30, { align: 'center', maxWidth: maxTextW });

  // Garis ganda Kop Surat resmi setingkat RT (tebal 0.9mm + tipis 0.28mm)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(marginX, 34, pageWidth - marginX, 34);
  doc.setLineWidth(0.28);
  doc.line(marginX, 35.3, pageWidth - marginX, 35.3);

  doc.setFont('times', 'normal');
  let cursorY = 41;

  if (title) {
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.text(title, pageWidth / 2, cursorY, { align: 'center' });
    const titleWidth = doc.getTextWidth(title);
    doc.setLineWidth(0.35);
    doc.line(
      pageWidth / 2 - titleWidth / 2,
      cursorY + 1.1,
      pageWidth / 2 + titleWidth / 2,
      cursorY + 1.1
    );
    cursorY += 5.5;
  }

  if (subtitle) {
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(subtitle, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 6.5;
  }

  return cursorY;
}

function buildOfficialHtmlKopSurat(profile: RTProfileSettings, logoDataUrl: string | null): string {
  const kop = buildRTKopSuratLines(profile);

  return `
  <table style="width:100%;border:none;border-collapse:collapse;margin-bottom:4px;">
    <tr>
      <td style="width:92px;border:none;vertical-align:middle;text-align:center;padding:4px;">
        ${
          logoDataUrl
            ? `<img src="${logoDataUrl}" alt="Logo Resmi RT" style="width:76px;height:auto;" />`
            : ''
        }
      </td>
      <td style="border:none;text-align:center;vertical-align:middle;padding:2px 6px;">
        <div style="font-size:13pt;font-weight:bold;letter-spacing:0.35px;">${escapeHtml(kop.line1)}</div>
        <div style="font-size:11.5pt;font-weight:bold;margin-top:2px;">${escapeHtml(kop.line2)}</div>
        <div style="font-size:10pt;font-weight:bold;margin-top:2px;">${escapeHtml(kop.line3)}</div>
        <div style="font-size:8.8pt;font-style:italic;margin-top:2px;">${escapeHtml(kop.line4)}</div>
      </td>
    </tr>
  </table>
  <div style="border-top:3px solid #000;border-bottom:1px solid #000;height:2px;margin-bottom:14px;"></div>`;
}

export async function exportResidentsPDF(
  residents: Resident[],
  profile: RTProfileSettings,
  maskSensitive = false,
  title = 'DAFTAR DATA WARGA RT',
  periodSubtitle?: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    title.toUpperCase(),
    periodSubtitle ?? `Dicetak: ${formatIndonesianDate()} · Total: ${residents.length} Jiwa`
  );

  autoTable(doc, {
    startY,
    head: [
      [
        'No',
        'NIK',
        'No. KK',
        'Nama Lengkap',
        'Umur / Kat',
        'Hubungan',
        'Domisili',
        'KTP',
        'Bansos / MBG',
        'Status',
      ],
    ],
    body: residents.map((r, idx) => {
      const age = calculateAge(r.tanggalLahir);
      const benefits = [
        ...r.bansosPrograms,
        ...(r.mbgRecipient ? [`MBG (${r.tempatMbg || r.mbgKategori || 'Aktif'})`] : []),
      ].join(', ');
      return [
        String(idx + 1),
        maskNik(r.nik, maskSensitive),
        r.noKK,
        r.nama,
        `${age} th (${getAgeCategory(age)})`,
        r.hubunganKeluarga,
        r.domisiliBerbeda ? `[Alamat KK Berbeda] ${r.alamatDomisili || r.alamatKtp}` : r.alamatDomisili || r.alamatKtp,
        r.ktpStatus,
        benefits || '-',
        r.statusWarga,
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [2, 132, 199] },
  });

  doc.save(`Data_Warga_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportResidentsSheet(
  residents: Resident[],
  profile: RTProfileSettings,
  maskSensitive = false
): void {
  const headers = [...RESIDENT_26_HEADERS];
  const rows = residents.map((r) => {
    const row = residentTo26Row(r, maskSensitive);
    return [row[0], row[1], ...row.slice(2)];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `Database_Warga_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export function exportResidentsBatchTemplateCSV(profile: RTProfileSettings): void {
  const headers = [...RESIDENT_26_HEADERS];
  const sampleRow = [
    '3275011205900099',
    '3275010101190001',
    'SRI WAHYUNI',
    'Bandung',
    '12/05/1990',
    'Perempuan',
    'Islam',
    'Kawin',
    'Ibu Rumah Tangga',
    'SMA',
    'Blok B No. 10',
    'Permanen',
    'Tidak',
    '081234567890',
    '081299887766',
    'Desil 2',
    'PKH, BPNT',
    'Ya',
    'RW',
    'Ya',
    'Tidak',
    'Tidak',
    'Ya',
    'Sehat',
    '01/01/2026',
    'Contoh baris siap edit',
  ];

  const csvContent =
    '\uFEFF' +
    [headers, sampleRow]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `Template_Batch_Warga_26Kolom_RT${profile.nomorRT}.csv`
  );
}

export function exportMBGApplicationsSheet(
  applications: MBGApplicationRecord[],
  profile: RTProfileSettings
): void {
  const headers = [...MBG_APPLICATION_HEADERS];
  const rows = applications.map((a) => [
    a.namaPenerima.toUpperCase(),
    a.tanggalLahir,
    a.gender,
    a.tipeIdentitas,
    a.nomorIdentitas,
    a.kategori,
    a.subKategori,
    a.subKategori === 'Ibu Hamil' ? a.hpht ?? '' : '',
    a.subKategori === 'Ibu Menyusui' ? (a.namaAnak ?? '').toUpperCase() : '',
    a.subKategori === 'Ibu Menyusui' ? a.tipeIdentitasAnak ?? '' : '',
    a.subKategori === 'Ibu Menyusui' ? a.nomorIdentitasAnak ?? '' : '',
    a.subKategori === 'Ibu Menyusui' ? a.tanggalLahirAnak ?? '' : '',
    a.subKategori === 'Balita' ? (a.namaIbu ?? '').toUpperCase() : '',
    a.subKategori === 'Balita' ? a.tipeIdentitasIbu ?? '' : '',
    a.subKategori === 'Balita' ? a.nomorIdentitasIbu ?? '' : '',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `Pengajuan_Penerima_MBG_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export async function exportMBGApplicationsPDF(
  applications: MBGApplicationRecord[],
  profile: RTProfileSettings
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    'DAFTAR PENGAJUAN PENERIMA PROGRAM MBG',
    `Total Pengajuan: ${applications.length} · Dicetak: ${formatIndonesianDate()}`
  );

  autoTable(doc, {
    startY,
    head: [
      [
        'No',
        'Nama Penerima',
        'Tgl Lahir',
        'L/P',
        'Tipe & No. Identitas',
        'Kategori / Sub-Kategori',
        'Data Khusus (HPHT / Anak / Ibu)',
        'Status',
      ],
    ],
    body: applications.map((a, idx) => {
      let khusus = '-';
      if (a.subKategori === 'Ibu Hamil') {
        khusus = `HPHT: ${a.hpht || '-'}`;
      } else if (a.subKategori === 'Ibu Menyusui') {
        khusus = `Anak: ${a.namaAnak || '-'} (${a.tipeIdentitasAnak || 'nik'}: ${a.nomorIdentitasAnak || '-'}) · Lahir: ${a.tanggalLahirAnak || '-'}`;
      } else if (a.subKategori === 'Balita') {
        khusus = `Ibu: ${a.namaIbu || '-'} (${a.tipeIdentitasIbu || 'nik'}: ${a.nomorIdentitasIbu || '-'})`;
      }
      return [
        String(idx + 1),
        a.namaPenerima,
        a.tanggalLahir,
        a.gender,
        `${a.tipeIdentitas.toUpperCase()}: ${a.nomorIdentitas}`,
        `${a.kategori} / ${a.subKategori}`,
        khusus,
        a.status,
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [5, 150, 105] },
  });

  doc.save(`Pengajuan_MBG_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportResidentsDoc(
  residents: Resident[],
  profile: RTProfileSettings,
  maskSensitive = false,
  title = 'REKAPITULASI DATA WARGA'
): Promise<void> {
  const logo = await loadOfficialLogoDataUrl();
  const rowsHtml = residents
    .map((r, i) => {
      const age = calculateAge(r.tanggalLahir);
      return `<tr>
        <td>${i + 1}</td>
        <td>${escapeHtml(maskNik(r.nik, maskSensitive))}</td>
        <td>${escapeHtml(r.noKK)}</td>
        <td><strong>${escapeHtml(r.nama)}</strong></td>
        <td>${age} th (${escapeHtml(getAgeCategory(age))})</td>
        <td>${escapeHtml(r.hubunganKeluarga)}</td>
        <td>${escapeHtml(r.domisiliBerbeda ? `[Alamat KK Berbeda] Domisili: ${r.alamatDomisili || r.alamatKtp} | KK: ${r.alamatKtp}` : r.alamatDomisili || r.alamatKtp)}</td>
        <td>${escapeHtml(r.ktpStatus)}</td>
        <td>${escapeHtml(r.statusWarga)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  body { font-family: "Times New Roman", serif; font-size: 11pt; color: #111; }
  h3 { text-align: center; margin: 10px 0 6px; text-decoration: underline; }
  table.data { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 9pt; }
  table.data th, table.data td { border: 1px solid #333; padding: 5px 6px; text-align: left; }
  table.data th { background: #e2e8f0; }
</style></head>
<body>
  ${buildOfficialHtmlKopSurat(profile, logo?.dataUrl ?? null)}
  <h3>${escapeHtml(title)}</h3>
  <table class="data">
    <thead><tr><th>No</th><th>NIK</th><th>No KK</th><th>Nama</th><th>Umur</th><th>Hubungan</th><th>Alamat</th><th>KTP</th><th>Status</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p style="margin-top:26px;text-align:right;">${escapeHtml(profile.kota)}, ${escapeHtml(formatIndonesianDate())}<br/>Ketua RT ${escapeHtml(profile.nomorRT)} / RW ${escapeHtml(profile.nomorRW)}<br/><br/><br/><strong style="text-decoration:underline;">${escapeHtml(profile.namaKetuaRT)}</strong></p>
</body></html>`;

  triggerDownload(
    new Blob([html], { type: 'application/msword;charset=utf-8' }),
    `Data_Warga_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.doc`
  );
}

export async function exportFamilyCardPDF(
  group: FamilyGroup,
  profile: RTProfileSettings
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    'DATA KARTU KELUARGA DIGITAL',
    `Nomor KK: ${group.noKK} · Kepala Keluarga: ${group.kepalaKeluarga?.nama ?? '-'}`
  );

  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`Alamat Rumah : ${group.meta.alamatRumah || group.kepalaKeluarga?.alamatKtp || '-'}`, 15, startY);
  doc.text(
    `RT / RW      : ${group.meta.rt} / ${group.meta.rw}   ·   Jumlah Anggota: ${group.members.length} Jiwa`,
    15,
    startY + 5.5
  );

  autoTable(doc, {
    startY: startY + 11,
    head: [['No', 'NIK', 'Nama Lengkap', 'JK', 'Umur', 'Hubungan', 'Status KTP', 'Domisili']],
    body: group.members.map((m, idx) => [
      String(idx + 1),
      m.nik,
      m.nama,
      m.jenisKelamin === 'Laki-laki' ? 'L' : 'P',
      `${calculateAge(m.tanggalLahir)} th`,
      m.hubunganKeluarga,
      m.ktpStatus,
      m.domisiliBerbeda ? `Berbeda (${m.alamatDomisili})` : 'Sesuai KK',
    ]),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [5, 150, 105] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`${profile.kota}, ${formatIndonesianDate()}`, 128, finalY + 14);
  doc.text(`Ketua RT ${profile.nomorRT} / RW ${profile.nomorRW}`, 128, finalY + 20);
  doc.setFont('times', 'bold');
  doc.text(profile.namaKetuaRT, 128, finalY + 38);
  const sigW = doc.getTextWidth(profile.namaKetuaRT);
  doc.line(128, finalY + 39, 128 + sigW, finalY + 39);

  doc.save(`KK_${group.noKK}.pdf`);
}

function addPdfPageFooters(doc: jsPDF, profile: RTProfileSettings): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `RT ${profile.nomorRT} / RW ${profile.nomorRW} · ${profile.namaLingkungan} · Dicetak ${formatIndonesianDate()}`,
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }
  doc.setTextColor(15, 23, 42);
}

function addPdfDualSignature(
  doc: jsPDF,
  profile: RTProfileSettings,
  startY: number
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = startY;
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 22;
  }

  const leftCenter = 50;
  const rightCenter = pageWidth - 50;

  doc.setTextColor(15, 23, 42);
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`${profile.kota}, ${formatIndonesianDate()}`, rightCenter, y, { align: 'center' });
  doc.text('Mengetahui,', leftCenter, y + 5.5, { align: 'center' });
  doc.text(`Ketua RT ${profile.nomorRT} / RW ${profile.nomorRW}`, leftCenter, y + 10.5, {
    align: 'center',
  });
  doc.text(`Bendahara RT ${profile.nomorRT}`, rightCenter, y + 10.5, { align: 'center' });

  doc.setFont('times', 'bold');
  const ketuaName = profile.namaKetuaRT || 'Ketua RT';
  const bendaharaName = profile.namaBendahara || 'Bendahara RT';

  doc.text(ketuaName, leftCenter, y + 29, { align: 'center' });
  const kW = doc.getTextWidth(ketuaName);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.3);
  doc.line(leftCenter - kW / 2, y + 30, leftCenter + kW / 2, y + 30);

  doc.text(bendaharaName, rightCenter, y + 29, { align: 'center' });
  const bW = doc.getTextWidth(bendaharaName);
  doc.line(rightCenter - bW / 2, y + 30, rightCenter + bW / 2, y + 30);
}

/**
 * Laporan Terpadu Berdasarkan Periode (Bulanan, Tahunan, atau Periode Kustom) dalam format PDF Ber-Kop Resmi
 * dengan margin konsisten 15mm, header logo RT resmi, tabel rapi, dan blok tanda tangan resmi.
 */
export async function exportPeriodReportPDF(
  db: RTDatabase,
  filter: ReportPeriodFilter,
  focus: 'lengkap' | 'iuran' | 'mutasi' = 'lengkap'
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 15;
  const periodLabel = formatPeriodLabel(filter);
  const reportTitle =
    focus === 'iuran'
      ? `LAPORAN ${filter.type === 'yearly' ? 'TAHUNAN' : filter.type === 'monthly' ? 'BULANAN' : 'PERIODIK'} KEUANGAN & IURAN WARGA`
      : focus === 'mutasi'
        ? `LAPORAN ${filter.type === 'yearly' ? 'TAHUNAN' : filter.type === 'monthly' ? 'BULANAN' : 'PERIODIK'} MUTASI KEPENDUDUKAN`
        : `LAPORAN ${filter.type === 'yearly' ? 'TAHUNAN' : filter.type === 'monthly' ? 'BULANAN' : 'PERIODIK'} KEPENDUDUKAN & KEUANGAN RT`;

  const startY = await addPdfOfficialLetterhead(doc, db.profile, reportTitle, periodLabel);
  const periodData = filterReportDataByPeriod(db, filter);

  const activeCount = db.residents.filter((r) => r.statusWarga !== 'Mutasi Keluar').length;
  const kkCount = new Set(
    db.residents.filter((r) => r.statusWarga !== 'Mutasi Keluar').map((r) => r.noKK)
  ).size;
  const bansosCount = db.residents.filter((r) => r.bansosPrograms.length > 0).length;
  const mbgCount = db.residents.filter((r) => r.mbgRecipient).length;

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['Indikator Administrasi RT', 'Nilai / Capaian', 'Keterangan Periode']],
    body: [
      ['Total Warga Aktif / Kartu Keluarga', `${activeCount} Jiwa / ${kkCount} KK`, 'Data kependudukan aktif'],
      ['Penerima Bansos / Program MBG', `${bansosCount} Bansos · ${mbgCount} MBG`, `${periodData.mbgAppsCount} pengajuan MBG pada periode`],
      ['Total Kas Iuran Masuk (Lunas)', formatRupiah(periodData.totalIuranMasuk), `${periodData.paidCount} transaksi lunas (${periodData.paidKKCount} KK)`],
      ['Mutasi Warga (Masuk / Keluar)', `+${periodData.mutasiMasukCount} Masuk / -${periodData.mutasiKeluarCount} Keluar`, `${periodData.mutations.length} peristiwa tercatat`],
      ['Surat Pengantar & Permintaan Warga', `${periodData.lettersCount} Surat · ${periodData.requestsCount} Pengajuan`, periodLabel],
    ],
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: { top: 2.6, right: 3, bottom: 2.6, left: 3 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 66, fontStyle: 'bold' },
      1: { cellWidth: 50, halign: 'right' },
      2: { cellWidth: 'auto' },
    },
  });

  let nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110) + 8;

  if (focus === 'lengkap' || focus === 'iuran') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`A. Rincian Transaksi Iuran (${periodData.payments.length} Transaksi)`, marginX, nextY);
    autoTable(doc, {
      startY: nextY + 2.5,
      margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
      theme: 'grid',
      head: [['No', 'Bulan', 'No. KK', 'Kepala Keluarga', 'Jenis', 'Nominal', 'Status', 'Tgl Bayar']],
      body:
        periodData.payments.length > 0
          ? periodData.payments.map((p, idx) => [
              String(idx + 1),
              p.bulan,
              p.noKK,
              p.namaKepalaKeluarga,
              p.jenisIuran,
              formatRupiah(p.nominal),
              p.status,
              formatShortDateDDMMYYYY(p.tanggalBayar),
            ])
          : [['-', '-', '-', 'Tidak ada transaksi iuran pada periode ini', '-', '-', '-', '-']],
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: { fillColor: [2, 132, 199], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 16, halign: 'center' },
        2: { cellWidth: 30 },
        5: { cellWidth: 23, halign: 'right' },
        6: { cellWidth: 18, halign: 'center' },
        7: { cellWidth: 20, halign: 'center' },
      },
    });
    nextY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 24) + 8;
  }

  if (focus === 'lengkap' || focus === 'mutasi') {
    if (nextY > 230) {
      doc.addPage();
      nextY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${focus === 'lengkap' ? 'B.' : 'A.'} Rincian Mutasi Warga (${periodData.mutations.length} Peristiwa)`,
      marginX,
      nextY
    );
    autoTable(doc, {
      startY: nextY + 2.5,
      margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
      theme: 'grid',
      head: [['No', 'Tanggal', 'Jenis', 'Nama Warga', 'NIK', 'Alasan', 'Alamat Asal/Tujuan']],
      body:
        periodData.mutations.length > 0
          ? periodData.mutations.map((m, idx) => [
              String(idx + 1),
              formatShortDateDDMMYYYY(m.tanggal),
              `Mutasi ${m.jenis}`,
              m.nama,
              m.nik,
              m.alasan,
              m.alamatAsalTujuan,
            ])
          : [['-', '-', '-', 'Tidak ada mutasi warga pada periode ini', '-', '-', '-']],
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 20, halign: 'center' },
        2: { cellWidth: 22, halign: 'center' },
      },
    });
    nextY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 24) + 10;
  }

  addPdfDualSignature(doc, db.profile, nextY);
  addPdfPageFooters(doc, db.profile);

  const slug = formatPeriodFileSlug(filter);
  const prefix = focus === 'iuran' ? 'Laporan_Keuangan' : focus === 'mutasi' ? 'Laporan_Mutasi' : 'Laporan_RT';
  doc.save(`${prefix}_RT${db.profile.nomorRT}_${slug}.pdf`);
}

export function exportPeriodReportSheet(
  db: RTDatabase,
  filter: ReportPeriodFilter,
  focus: 'lengkap' | 'iuran' | 'mutasi' = 'lengkap'
): void {
  const periodData = filterReportDataByPeriod(db, filter);
  const label = formatPeriodLabel(filter);
  const slug = formatPeriodFileSlug(filter);

  const rows: string[][] = [
    [`LAPORAN RT ${db.profile.nomorRT} / RW ${db.profile.nomorRW} — ${db.profile.namaLingkungan}`],
    [`Periode`, label],
    [`Total Kas Masuk (Lunas)`, String(periodData.totalIuranMasuk)],
    [`Transaksi Lunas`, String(periodData.paidCount)],
    [`Mutasi Masuk`, String(periodData.mutasiMasukCount)],
    [`Mutasi Keluar`, String(periodData.mutasiKeluarCount)],
    [`Surat Diterbitkan`, String(periodData.lettersCount)],
    [],
  ];

  if (focus === 'lengkap' || focus === 'iuran') {
    rows.push(['RINCIAN IURAN WARGA']);
    rows.push(['No', 'Bulan', 'No. KK', 'Kepala Keluarga', 'Jenis Iuran', 'Nominal', 'Metode', 'Status', 'Tgl Bayar']);
    periodData.payments.forEach((p, idx) => {
      rows.push([
        String(idx + 1),
        p.bulan,
        p.noKK,
        p.namaKepalaKeluarga,
        p.jenisIuran,
        String(p.nominal),
        p.metode,
        p.status,
        p.tanggalBayar ?? '-',
      ]);
    });
    rows.push([]);
  }

  if (focus === 'lengkap' || focus === 'mutasi') {
    rows.push(['RINCIAN MUTASI WARGA']);
    rows.push(['No', 'Tanggal', 'Jenis', 'Nama', 'NIK', 'No. KK', 'Alasan', 'Alamat Asal/Tujuan', 'No. Surat']);
    periodData.mutations.forEach((m, idx) => {
      rows.push([
        String(idx + 1),
        m.tanggal,
        m.jenis,
        m.nama,
        m.nik,
        m.noKK,
        m.alasan,
        m.alamatAsalTujuan,
        m.nomorSuratPindah ?? '-',
      ]);
    });
  }

  const csv =
    '\uFEFF' +
    rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `Laporan_${focus}_RT${db.profile.nomorRT}_${slug}.csv`
  );
}

/** Backward-compatible helper delegating to official period PDF generator */
export async function exportMonthlyReportPDF(
  bulan: string,
  payments: PaymentRecord[],
  residents: Resident[],
  profile: RTProfileSettings
): Promise<void> {
  const year = bulan.slice(0, 4) || String(new Date().getFullYear());
  const pseudoDb = {
    profile,
    residents,
    payments,
    mutations: [],
    letters: [],
    requests: [],
    mbgApplications: [],
  } as unknown as RTDatabase;

  await exportPeriodReportPDF(
    pseudoDb,
    { type: 'monthly', month: bulan, year, startDate: `${bulan}-01`, endDate: `${bulan}-31` },
    'iuran'
  );
}

/**
 * Ekspor Surat Resmi Indonesia (Surat Pengantar / Keterangan / Undangan)
 * mengikuti aturan Tata Naskah Dinas Indonesia dengan Kop Surat Logo Resmi.
 */
export async function exportOfficialLetterPDF(
  profile: RTProfileSettings,
  opts: {
    nomorSurat: string;
    judulSurat: string;
    tanggalSurat: string;
    penerimaNama: string;
    penerimaNik?: string;
    penerimaNoKK?: string;
    penerimaTempatTanggalLahir?: string;
    penerimaJenisKelamin?: string;
    penerimaAgama?: string;
    penerimaStatusWargaNegara?: string;
    penerimaAlamatWilayahTinggal?: string;
    penerimaAlamatDomisili?: string;
    alamat?: string;
    isiParagraf: string;
    keperluan: string;
    isUndangan?: boolean;
    lampiran?: string;
    undanganHariTanggal?: string;
    undanganWaktu?: string;
    undanganTempat?: string;
  }
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const tanggalFormal = formatIndonesianDate(opts.tanggalSurat);

  if (opts.isUndangan) {
    // Format resmi Surat Undangan Dinas Indonesia (Nomor/Lampiran/Perihal kiri + Kota, Tanggal kanan)
    const startY = await addPdfOfficialLetterhead(doc, profile);
    doc.setFont('times', 'normal');
    doc.setFontSize(11);

    doc.text(`${profile.kota}, ${tanggalFormal}`, 195, startY, { align: 'right' });

    let y = startY;
    const metaRows: [string, string][] = [
      ['Nomor', `:  ${opts.nomorSurat}`],
      ['Lampiran', `:  ${opts.lampiran || '-'}`],
      ['Perihal', `:  ${opts.judulSurat}`],
    ];
    for (const [k, v] of metaRows) {
      doc.setFont('times', k === 'Perihal' ? 'bold' : 'normal');
      doc.text(k, 18, y);
      doc.text(v, 40, y);
      y += 6;
    }

    y += 5;
    doc.setFont('times', 'normal');
    doc.text('Kepada Yth.', 18, y);
    y += 5.5;
    doc.setFont('times', 'bold');
    const recLines = doc.splitTextToSize(`Bapak / Ibu / Sdr. ${opts.penerimaNama}`, 120);
    doc.text(recLines, 18, y);
    y += recLines.length * 5.5;
    doc.setFont('times', 'normal');
    doc.text(`di ${profile.namaLingkungan}`, 18, y);

    y += 10;
    doc.text('Dengan hormat,', 18, y);
    y += 7;

    const intro = `Sehubungan dengan akan dilaksanakannya kegiatan ${opts.judulSurat} di lingkungan RT ${profile.nomorRT} / RW ${profile.nomorRW} ${profile.namaLingkungan}, dengan ini kami mengundang Bapak/Ibu/Saudara untuk berkenan hadir pada:`;
    const introLines = doc.splitTextToSize(intro, 174);
    doc.text(introLines, 18, y);
    y += introLines.length * 5.8 + 4;

    const details: [string, string][] = [
      ['Hari / Tanggal', opts.undanganHariTanggal || opts.keperluan],
      ...(opts.undanganWaktu ? [['Waktu', opts.undanganWaktu] as [string, string]] : []),
      ...(opts.undanganTempat ? [['Tempat', opts.undanganTempat] as [string, string]] : []),
    ];
    for (const [label, val] of details) {
      doc.setFont('times', 'bold');
      doc.text(label, 26, y);
      doc.setFont('times', 'normal');
      doc.text(`:  ${val}`, 62, y);
      y += 6.5;
    }

    y += 5;
    const bodyLines = doc.splitTextToSize(opts.isiParagraf, 174);
    doc.text(bodyLines, 18, y);
    y += bodyLines.length * 5.8 + 14;

    doc.text('Hormat kami,', 128, y);
    doc.text(`Ketua RT ${profile.nomorRT} / RW ${profile.nomorRW}`, 128, y + 6);
    doc.setFont('times', 'bold');
    doc.text(profile.namaKetuaRT, 128, y + 28);
    doc.line(128, y + 29, 128 + doc.getTextWidth(profile.namaKetuaRT), y + 29);

    doc.save(`Undangan_${opts.judulSurat.replace(/\s+/g, '_')}.pdf`);
    return;
  }

  // Format resmi Surat Pengantar / Surat Keterangan Indonesia
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    opts.judulSurat.toUpperCase(),
    `Nomor: ${opts.nomorSurat}`
  );

  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  const opening = `Yang bertanda tangan di bawah ini, Ketua RT ${profile.nomorRT} / RW ${profile.nomorRW} ${profile.namaLingkungan}, Kelurahan/Desa ${profile.kelurahan}, Kecamatan ${profile.kecamatan}, ${profile.kota}, dengan ini menerangkan bahwa:`;
  const openLines = doc.splitTextToSize(opening, 174);
  doc.text(openLines, 18, startY + 3);

  let y = startY + 3 + openLines.length * 6 + 5;
  const rows = buildOfficialLetterIdentityRows({
    penerimaNama: opts.penerimaNama,
    penerimaNik: opts.penerimaNik,
    penerimaTempatTanggalLahir: opts.penerimaTempatTanggalLahir,
    penerimaJenisKelamin: opts.penerimaJenisKelamin,
    penerimaAgama: opts.penerimaAgama,
    penerimaStatusWargaNegara: opts.penerimaStatusWargaNegara,
    penerimaAlamatWilayahTinggal:
      opts.penerimaAlamatWilayahTinggal || buildAlamatWilayahTinggal(profile),
    penerimaAlamatDomisili: opts.penerimaAlamatDomisili || opts.alamat || '-',
    keperluan: opts.keperluan,
  });
  for (const [label, val] of rows) {
    doc.setFont('times', 'bold');
    doc.text(label, 22, y);
    doc.setFont('times', 'normal');
    const wrappedVal = doc.splitTextToSize(`:  ${val}`, 118);
    doc.text(wrappedVal, 68, y);
    y += wrappedVal.length * 5.6 + 1;
  }

  y += 6;
  const splitBody = doc.splitTextToSize(opts.isiParagraf, 174);
  doc.text(splitBody, 18, y);
  y += splitBody.length * 6 + 16;

  doc.text(`${profile.kota}, ${tanggalFormal}`, 126, y);
  doc.text(`Ketua RT ${profile.nomorRT} / RW ${profile.nomorRW}`, 126, y + 6);
  doc.setFont('times', 'bold');
  doc.text(profile.namaKetuaRT, 126, y + 28);
  doc.line(126, y + 29, 126 + doc.getTextWidth(profile.namaKetuaRT), y + 29);

  doc.save(`${opts.judulSurat.replace(/\s+/g, '_')}_${opts.penerimaNama.replace(/\s+/g, '_')}.pdf`);
}

export async function exportFormDocument(
  format: 'pdf' | 'doc' | 'sheet',
  profile: RTProfileSettings,
  formTitle: string,
  fields: { label: string; value: string }[]
): Promise<void> {
  const safeName = formTitle.replace(/[^a-zA-Z0-9]+/g, '_');

  if (format === 'pdf') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const startY = await addPdfOfficialLetterhead(
      doc,
      profile,
      formTitle.toUpperCase(),
      'Formulir Resmi Administrasi Kependudukan'
    );
    autoTable(doc, {
      startY: startY + 2,
      head: [['Kolom Isian', 'Data Tercatat']],
      body: fields.map((f) => [f.label, f.value || '........................................................']),
      styles: { fontSize: 9.5, cellPadding: 3 },
      headStyles: { fillColor: [15, 23, 42] },
    });
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(`${profile.kota}, ${formatIndonesianDate()}`, 124, finalY + 12);
    doc.text('Pemohon,', 30, finalY + 18);
    doc.text(`Mengetahui, Ketua RT ${profile.nomorRT} / RW ${profile.nomorRW}`, 124, finalY + 18);
    doc.text('( .................................... )', 22, finalY + 38);
    doc.setFont('times', 'bold');
    doc.text(profile.namaKetuaRT, 124, finalY + 38);
    doc.line(124, finalY + 39, 124 + doc.getTextWidth(profile.namaKetuaRT), finalY + 39);
    doc.save(`${safeName}.pdf`);
    return;
  }

  if (format === 'doc') {
    const logo = await loadOfficialLogoDataUrl();
    const rows = fields
      .map(
        (f) =>
          `<tr><td style="width:38%;font-weight:bold;">${escapeHtml(f.label)}</td><td>${escapeHtml(f.value || '..........................................')}</td></tr>`
      )
      .join('');
    const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8" /><title>${escapeHtml(formTitle)}</title>
      <style>body{font-family:"Times New Roman",serif;font-size:11pt;color:#111;}h3{text-align:center;margin:8px 0;text-decoration:underline;}table.form{width:100%;border-collapse:collapse;margin-top:12px;}table.form td{border:1px solid #333;padding:8px;}</style></head>
      <body>
      ${buildOfficialHtmlKopSurat(profile, logo?.dataUrl ?? null)}
      <h3>${escapeHtml(formTitle.toUpperCase())}</h3>
      <table class="form">${rows}</table>
      <p style="margin-top:28px;text-align:right;">${escapeHtml(profile.kota)}, ${escapeHtml(formatIndonesianDate())}<br/>Ketua RT ${escapeHtml(profile.nomorRT)} / RW ${escapeHtml(profile.nomorRW)}<br/><br/><br/><strong style="text-decoration:underline;">${escapeHtml(profile.namaKetuaRT)}</strong></p></body></html>`;
    triggerDownload(new Blob([html], { type: 'application/msword;charset=utf-8' }), `${safeName}.doc`);
    return;
  }

  const csv =
    '\uFEFF' +
    [['Kolom Isian', 'Nilai'], ...fields.map((f) => [f.label, f.value])]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${safeName}.csv`);
}

// ============================================================================
// EKSPOR KHUSUS TAB KEUANGAN & BUKU KAS DIGITAL (PDF RESMI, KWITANSI, EXCEL, CSV, JPEG)
// ============================================================================

export async function exportDailyCashPDF(
  profile: RTProfileSettings,
  transactions: FinanceTransaction[],
  periodTitle: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const marginX = 15;
  const totalIn = transactions
    .filter((t) => t.tipe === 'Pemasukan')
    .reduce((s, t) => s + t.jumlah, 0);
  const totalOut = transactions
    .filter((t) => t.tipe === 'Pengeluaran')
    .reduce((s, t) => s + t.jumlah, 0);

  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    'BUKU TRANSAKSI HARIAN KAS RT',
    `Periode: ${periodTitle} · Pemasukan: ${formatRupiah(totalIn)} · Pengeluaran: ${formatRupiah(totalOut)} · Selisih: ${formatRupiah(totalIn - totalOut)}`
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Tanggal', 'No. Kwitansi', 'Tipe', 'Kategori', 'Uraian / Keterangan', 'Pembayar / Terkait', 'Nominal (Rp)']],
    body:
      transactions.length > 0
        ? [
            ...transactions.map((t, idx) => [
              String(idx + 1),
              formatShortDateDDMMYYYY(t.tanggal),
              t.nomorKwitansi ?? '-',
              t.tipe,
              t.kategori,
              t.periodeIuran ? `${t.keterangan} (${t.periodeIuran})` : t.keterangan,
              t.namaPembayar ?? '-',
              `${t.tipe === 'Pemasukan' ? '+' : '-'} ${formatRupiah(t.jumlah)}`,
            ]),
            [
              '',
              '',
              '',
              '',
              'TOTAL PERIODE',
              `Pemasukan: ${formatRupiah(totalIn)} | Pengeluaran: ${formatRupiah(totalOut)}`,
              'Selisih Kas',
              formatRupiah(totalIn - totalOut),
            ],
          ]
        : [['-', '-', '-', '-', '-', `Belum ada transaksi pada periode ${periodTitle}`, '-', '-']],
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.4, right: 2.5, bottom: 2.4, left: 2.5 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 21, halign: 'center' },
      2: { cellWidth: 34 },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 36 },
      7: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (hook) => {
      if (hook.section === 'body' && transactions.length > 0 && hook.row.index === transactions.length) {
        hook.cell.styles.fillColor = [226, 232, 240];
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 10;
  addPdfDualSignature(doc, profile, finalY);
  addPdfPageFooters(doc, profile);
  doc.save(`Buku_Kas_Harian_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportMonthlyCashPDF(
  profile: RTProfileSettings,
  report: MonthlyCashReport
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 15;
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    'LAPORAN BUKU KAS BULANAN',
    `Periode: ${report.monthName} ${report.year} · RT ${profile.nomorRT} / RW ${profile.nomorRW}`
  );

  // Ringkasan 4 KPI Resmi
  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['Saldo Awal Bulan', 'Total Pemasukan (Debet)', 'Total Pengeluaran (Kredit)', 'Saldo Akhir Bulan']],
    body: [
      [
        formatRupiah(report.initialBalance),
        `+ ${formatRupiah(report.totalDebet)}`,
        `- ${formatRupiah(report.totalKredit)}`,
        `${formatRupiah(report.endingBalance)} (${report.netChange >= 0 ? 'Surplus' : 'Defisit'} ${formatRupiah(Math.abs(report.netChange))})`,
      ],
    ],
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      halign: 'center',
      cellPadding: 3,
      fontStyle: 'bold',
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
  });

  const ledgerStartY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 68) + 6;

  const bodyRows: string[][] = [
    [
      '-',
      formatShortDateDDMMYYYY(report.startDateISO),
      '-',
      'SALDO AWAL',
      `Saldo Kas Awal per 1 ${report.monthName} ${report.year}`,
      '-',
      '-',
      formatRupiah(report.initialBalance),
    ],
    ...report.rows.map((row, idx) => [
      String(idx + 1),
      formatShortDateDDMMYYYY(row.transaction.tanggal),
      row.transaction.nomorKwitansi ?? '-',
      row.transaction.kategori,
      row.transaction.namaPembayar
        ? `${row.transaction.keterangan} — ${row.transaction.namaPembayar}`
        : row.transaction.keterangan,
      row.debet > 0 ? formatRupiah(row.debet) : '-',
      row.kredit > 0 ? formatRupiah(row.kredit) : '-',
      formatRupiah(row.runningBalance),
    ]),
    [
      '',
      '',
      '',
      'TOTAL & SALDO AKHIR',
      `${report.rows.length} transaksi tercatat (${report.netChange >= 0 ? 'Surplus' : 'Defisit'} ${formatRupiah(Math.abs(report.netChange))})`,
      formatRupiah(report.totalDebet),
      formatRupiah(report.totalKredit),
      formatRupiah(report.endingBalance),
    ],
  ];

  autoTable(doc, {
    startY: ledgerStartY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Tanggal', 'No. Bukti', 'Kategori', 'Uraian / Keterangan', 'Debet (Rp)', 'Kredit (Rp)', 'Saldo Kas']],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: { top: 2.3, right: 2, bottom: 2.3, left: 2 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [2, 132, 199], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 18, halign: 'center' },
      2: { cellWidth: 26 },
      3: { cellWidth: 24 },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (hook) => {
      if (hook.section === 'body' && hook.row.index === 0) {
        hook.cell.styles.fillColor = [224, 242, 254];
        hook.cell.styles.fontStyle = 'bold';
      }
      if (hook.section === 'body' && hook.row.index === bodyRows.length - 1) {
        hook.cell.styles.fillColor = [226, 232, 240];
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 10;
  addPdfDualSignature(doc, profile, finalY);
  addPdfPageFooters(doc, profile);
  doc.save(`Laporan_Kas_Bulanan_RT${profile.nomorRT}_${report.year}-${report.monthNum}.pdf`);
}

export async function exportAnnualCashPDF(
  profile: RTProfileSettings,
  report: AnnualCashReport
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 15;
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    `LAPORAN BUKU KAS TAHUNAN (${report.year})`,
    `Rekapitulasi Mutasi Kas 12 Bulan · RT ${profile.nomorRT} / RW ${profile.nomorRW}`
  );

  const bodyRows: string[][] = [
    ...report.months.map((m, idx) => [
      String(idx + 1),
      m.monthName,
      formatRupiah(m.initialBalance),
      formatRupiah(m.totalDebet),
      formatRupiah(m.totalKredit),
      `${m.netChange >= 0 ? '+' : '-'}${formatRupiah(Math.abs(m.netChange))}`,
      formatRupiah(m.endingBalance),
      String(m.transactionCount),
    ]),
    [
      '',
      'TOTAL TAHUNAN',
      formatRupiah(report.initialYearBalance),
      formatRupiah(report.grandTotalDebet),
      formatRupiah(report.grandTotalKredit),
      `${report.grandNetGrowth >= 0 ? '+' : '-'}${formatRupiah(Math.abs(report.grandNetGrowth))}`,
      formatRupiah(report.finalBalance),
      String(report.totalTransactions),
    ],
  ];

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Bulan', 'Saldo Awal', 'Debet (+)', 'Kredit (-)', 'Surplus/Defisit', 'Saldo Akhir', 'Trx']],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 2.2, bottom: 2.5, left: 2.2 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 25, fontStyle: 'bold' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 12, halign: 'center' },
    },
    didParseCell: (hook) => {
      if (hook.section === 'body' && hook.row.index === bodyRows.length - 1) {
        hook.cell.styles.fillColor = [226, 232, 240];
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170) + 10;
  addPdfDualSignature(doc, profile, finalY);
  addPdfPageFooters(doc, profile);
  doc.save(`Laporan_Kas_Tahunan_RT${profile.nomorRT}_${report.year}.pdf`);
}

export async function exportDuesMatrixPDF(
  profile: RTProfileSettings,
  kkList: Resident[],
  year: string,
  nominalPerBulan: number,
  legacyPayments?: PaymentRecord[]
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const marginX = 15;
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    `MATRIKS KARTU IURAN BULANAN WARGA TAHUN ${year}`,
    `Tarif Iuran Wajib: ${formatRupiah(nominalPerBulan)} / KK / Bulan · Total KK Aktif: ${kkList.length} KK`
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Kepala Keluarga', 'Alamat / Blok', ...SHORT_MONTHS, 'Lunas']],
    body: kkList.map((r, idx) => {
      const arr = getKKIuranArrays(r, year, legacyPayments);
      const paidCount = arr.paid.filter(Boolean).length;
      const wajibCount = Math.max(0, 12 - arr.bebas.filter(Boolean).length);
      return [
        String(idx + 1),
        r.nama,
        getResidentBlockAddress(r),
        ...Array.from({ length: 12 }, (_, mIdx) => {
          if (arr.bebas[mIdx]) return 'BBS';
          if (arr.paid[mIdx]) return formatDayMonthBadge(arr.tanggal[mIdx]) || 'OK';
          return '-';
        }),
        `${paidCount}/${wajibCount}`,
      ];
    }),
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: { top: 2, right: 1.5, bottom: 2, left: 1.5 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      halign: 'center',
    },
    headStyles: { fillColor: [2, 132, 199], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 36, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 42, halign: 'left' },
      15: { cellWidth: 14, fontStyle: 'bold' },
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 10;
  addPdfDualSignature(doc, profile, finalY);
  addPdfPageFooters(doc, profile);
  doc.save(`Matriks_Iuran_RT${profile.nomorRT}_${year}.pdf`);
}

export async function exportDuesRecapPDF(
  profile: RTProfileSettings,
  recap: AnnualDuesRecap
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 15;
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    `REKAPITULASI REALISASI IURAN WARGA TAHUN ${recap.year}`,
    `Tarif Iuran: ${formatRupiah(recap.nominalPerBulan)} / KK / Bulan · Realisasi Tahunan: ${recap.overallPercent}%`
  );

  const bodyRows: string[][] = [
    ...recap.months.map((m, idx) => [
      String(idx + 1),
      m.monthName,
      String(m.targetKk),
      String(m.paidCount),
      String(m.unpaidCount),
      String(m.exemptCount),
      formatRupiah(m.diterima),
      formatRupiah(m.belumDiterima),
      `${m.realisasiPercent}%`,
    ]),
    [
      '',
      'AKUMULASI 12 BLN',
      String(recap.grandTargetKkMonths),
      String(recap.grandTotalPaidMonths),
      String(recap.grandTotalUnpaidMonths),
      String(recap.grandTotalExemptMonths),
      formatRupiah(recap.grandTotalDiterima),
      formatRupiah(recap.grandTotalBelumDiterima),
      `${recap.overallPercent}%`,
    ],
  ];

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Bulan', 'Target KK', 'Lunas', 'Belum', 'Bebas', 'Diterima (Rp)', 'Tertunggak (Rp)', 'Realisasi']],
    body: bodyRows,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 2, bottom: 2.5, left: 2 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 28, fontStyle: 'bold' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (hook) => {
      if (hook.section === 'body' && hook.row.index === bodyRows.length - 1) {
        hook.cell.styles.fillColor = [226, 232, 240];
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170) + 10;
  addPdfDualSignature(doc, profile, finalY);
  addPdfPageFooters(doc, profile);
  doc.save(`Rekap_Iuran_RT${profile.nomorRT}_${recap.year}.pdf`);
}

/**
 * BAB 6 — Format Kwitansi Resmi RT (PDF Ber-Kop Logo Resmi & Blok Tanda Tangan)
 */
export async function exportOfficialReceiptPDF(
  profile: RTProfileSettings,
  trx: FinanceTransaction
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Border bingkai kwitansi resmi
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.rect(8, 8, pageW - 16, doc.internal.pageSize.getHeight() - 16);
  doc.setLineWidth(0.2);
  doc.rect(9.5, 9.5, pageW - 19, doc.internal.pageSize.getHeight() - 19);

  const logo = await loadOfficialLogoDataUrl();
  if (logo) {
    try {
      const logoH = 16;
      const logoW = Math.min(20, logoH * logo.aspectRatio);
      doc.addImage(logo.dataUrl, 'PNG', marginX, 13, logoW, logoH);
    } catch {
      // ignore
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(
    `RUKUN TETANGGA ${profile.nomorRT} / RUKUN WARGA ${profile.nomorRW}`,
    pageW / 2 + 6,
    17.5,
    { align: 'center' }
  );
  doc.setFontSize(9.5);
  doc.text(`${profile.namaLingkungan.toUpperCase()}`, pageW / 2 + 6, 22.5, { align: 'center' });
  doc.setFont('times', 'italic');
  doc.setFontSize(8);
  doc.text(
    `${profile.alamatSekretariat} · Telp: ${profile.nomorTeleponSekretariat}`,
    pageW / 2 + 6,
    27,
    { align: 'center' }
  );

  doc.setLineWidth(0.7);
  doc.line(marginX, 31, pageW - marginX, 31);
  doc.setLineWidth(0.25);
  doc.line(marginX, 32.2, pageW - marginX, 32.2);

  // Title & Receipt No
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    trx.tipe === 'Pemasukan' ? 'KWITANSI PENERIMAAN KAS' : 'BUKTI PENGELUARAN KAS',
    marginX,
    40
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`No. Bukti: ${trx.nomorKwitansi ?? trx.id}`, pageW - marginX, 40, { align: 'right' });

  const detailRows: [string, string][] = [
    [trx.tipe === 'Pemasukan' ? 'Telah Terima Dari' : 'Dibayarkan Kepada', trx.namaPembayar || '-'],
    ['Tanggal Transaksi', formatIndonesianDate(trx.tanggal)],
    ['Kategori Kas', `${trx.kategori} (${trx.tipe})`],
    ...(trx.periodeIuran ? [['Periode Iuran', trx.periodeIuran] as [string, string]] : []),
    ['Untuk Keperluan', trx.keterangan],
  ];

  let y = 49;
  for (const [label, val] of detailRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(label, marginX, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(`:  ${val}`, pageW - marginX * 2 - 44);
    doc.text(wrapped, marginX + 42, y);
    y += Math.max(6.5, wrapped.length * 5.2 + 1.5);
  }

  // Kotak Nominal Resmi
  const boxY = Math.max(y + 4, 88);
  doc.setFillColor(240, 249, 255);
  doc.setDrawColor(2, 132, 199);
  doc.setLineWidth(0.5);
  doc.roundedRect(marginX, boxY, 72, 15, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(3, 105, 161);
  doc.text('JUMLAH NOMINAL:', marginX + 4, boxY + 5);
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(trx.jumlah), marginX + 4, boxY + 12);

  // Tanda tangan Bendahara di kanan bawah
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${profile.kota}, ${formatIndonesianDate(trx.tanggal)}`, pageW - 44, boxY + 1, {
    align: 'center',
  });
  doc.text(`Bendahara RT ${profile.nomorRT}`, pageW - 44, boxY + 6, { align: 'center' });
  doc.setFont('times', 'bold');
  const bend = profile.namaBendahara || 'Bendahara RT';
  doc.text(bend, pageW - 44, boxY + 23, { align: 'center' });
  const bw = doc.getTextWidth(bend);
  doc.setDrawColor(15, 23, 42);
  doc.line(pageW - 44 - bw / 2, boxY + 24, pageW - 44 + bw / 2, boxY + 24);

  const safeNo = (trx.nomorKwitansi ?? trx.id).replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Kwitansi_${safeNo}.pdf`);
}

export function exportFinanceCSV(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const csv =
    '\uFEFF' +
    [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportFinanceExcel(
  filename: string,
  sheetTitle: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const headHtml = headers
    .map((h) => `<th style="background:#0f172a;color:#ffffff;padding:6px 10px;border:1px solid #cbd5e1;">${escapeHtml(h)}</th>`)
    .join('');
  const bodyHtml = rows
    .map(
      (r, idx) =>
        `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">${r
          .map((c) => `<td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(String(c ?? ''))}</td>`)
          .join('')}</tr>`
    )
    .join('');

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8" /></head><body>
    <h3 style="font-family:Arial,sans-serif;">${escapeHtml(sheetTitle)}</h3>
    <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;">
      <thead><tr>${headHtml}</tr></thead>
      <tbody>${bodyHtml}</tbody>
    </table>
  </body></html>`;

  triggerDownload(new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' }), filename);
}

/**
 * Ekspor Kartu Ringkasan Keuangan dalam format gambar JPEG resolusi tinggi siap bagikan ke grup WA warga.
 */
export async function exportFinanceSummaryJPEG(
  profile: RTProfileSettings,
  title: string,
  subtitle: string,
  kpis: { label: string; value: string; accent: string }[],
  rows: string[][],
  headers: string[],
  filename: string
): Promise<void> {
  const width = 1200;
  const maxRows = Math.min(rows.length, 16);
  const height = 390 + maxRows * 38 + 80;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#071124';
  ctx.fillRect(0, 0, width, height);

  // Header panel
  const grad = ctx.createLinearGradient(0, 0, width, 150);
  grad.addColorStop(0, '#0c2344');
  grad.addColorStop(1, '#083b5c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 140);

  // Try draw official emblem
  const logo = await loadOfficialLogoDataUrl();
  if (logo) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(36, 28, 84, 84, 14);
        ctx.fill();
        ctx.drawImage(img, 44, 36, 68, 68);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = logo.dataUrl;
    });
  }

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(
    `RT ${profile.nomorRT} / RW ${profile.nomorRW} · ${profile.namaLingkungan.toUpperCase()}`,
    144,
    54
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(title, 144, 92);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '16px sans-serif';
  ctx.fillText(subtitle, 144, 120);

  // KPI strip
  const cardGap = 18;
  const cardCount = Math.max(1, kpis.length);
  const cardW = (width - 72 - cardGap * (cardCount - 1)) / cardCount;
  kpis.forEach((k, idx) => {
    const x = 36 + idx * (cardW + cardGap);
    ctx.fillStyle = '#111e36';
    ctx.strokeStyle = 'rgba(56,189,248,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, 162, cardW, 92, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px sans-serif';
    ctx.fillText(k.label, x + 18, 194);
    ctx.fillStyle = k.accent;
    ctx.font = 'bold 24px monospace';
    ctx.fillText(k.value, x + 18, 232);
  });

  // Table
  const tableY = 278;
  const tableW = width - 72;
  const colW = tableW / Math.max(1, headers.length);

  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.roundRect(36, tableY, tableW, 40, [10, 10, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  headers.forEach((h, idx) => {
    ctx.fillText(h.slice(0, 22), 48 + idx * colW, tableY + 25);
  });

  for (let r = 0; r < maxRows; r++) {
    const ry = tableY + 40 + r * 38;
    ctx.fillStyle = r % 2 === 0 ? '#0d182d' : '#11203a';
    ctx.fillRect(36, ry, tableW, 38);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px sans-serif';
    rows[r].forEach((cell, cIdx) => {
      const txt = String(cell ?? '');
      ctx.fillText(txt.length > 26 ? `${txt.slice(0, 24)}…` : txt, 48 + cIdx * colW, ry + 24);
    });
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '13px sans-serif';
  ctx.fillText(
    `Bendahara: ${profile.namaBendahara} · Ketua RT: ${profile.namaKetuaRT} · Dicetak ${formatIndonesianDate()}`,
    36,
    height - 28
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
  );
  if (blob) {
    triggerDownload(blob, filename);
  }
}

/**
 * Cetak Daftar Warga untuk UMUM (PDF Resmi):
 * Hanya menampilkan Nama, Gender, Alamat Domisili (wilayah RT/RW), dan Alamat Kartu Keluarga (jika berbeda).
 * Tanpa NIK, tanpa No. KK, tanpa No. HP.
 */
export async function exportPublicResidentsPDF(
  residents: Resident[],
  profile: RTProfileSettings,
  title = 'DAFTAR WARGA DOMISILI (VERSI UMUM)'
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    title.toUpperCase(),
    `Wilayah RT ${profile.nomorRT} / RW ${profile.nomorRW} · Data Publik (Tanpa NIK/KK) · Total: ${residents.length} Jiwa`
  );

  autoTable(doc, {
    startY,
    margin: { left: 15, right: 15, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Nama Lengkap', 'Gender', 'Alamat Domisili (RT/RW)', 'Alamat KK (Jika Berbeda)']],
    body: residents.map((r, idx) => {
      const pub = buildPublicResidentRow(r);
      return [
        String(idx + 1),
        pub.nama,
        pub.genderLabel,
        pub.alamatDomisili,
        pub.alamatKKBerbeda,
      ];
    }),
    styles: {
      fontSize: 8.5,
      cellPadding: 2.6,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 44, fontStyle: 'bold' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 52 },
      4: { cellWidth: 48 },
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 20;
  addPdfDualSignature(doc, profile, lastY + 8);
  addPdfPageFooters(doc, profile);

  doc.save(`Daftar_Warga_Umum_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Cetak Daftar Kartu Keluarga untuk UMUM (PDF Resmi):
 * Menampilkan seluruh KK tersaring tanpa No. KK / NIK — hanya Nama, Gender, Alamat Domisili, dan Alamat KK (jika berbeda).
 */
export async function exportPublicFamilyCardsPDF(
  groups: FamilyGroup[],
  profile: RTProfileSettings
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const totalMembers = groups.reduce((acc, g) => acc + g.members.length, 0);
  const startY = await addPdfOfficialLetterhead(
    doc,
    profile,
    'DAFTAR KARTU KELUARGA DOMISILI (VERSI UMUM)',
    `Wilayah RT ${profile.nomorRT} / RW ${profile.nomorRW} · Data Publik (Tanpa NIK/No.KK) · ${groups.length} KK (${totalMembers} Jiwa)`
  );

  const body: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
  let rowNo = 1;
  groups.forEach((g, gIdx) => {
    const headName = g.kepalaKeluarga?.nama ?? 'Kepala Keluarga';
    body.push([
      {
        content: `Keluarga ${gIdx + 1}: ${headName} (${g.members.length} Anggota)`,
        colSpan: 5,
        styles: {
          fillColor: [224, 242, 254],
          textColor: [3, 105, 161],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
      },
    ]);
    g.members.forEach((m) => {
      const pub = buildPublicResidentRow(m);
      body.push([
        String(rowNo++),
        pub.nama,
        pub.genderLabel,
        pub.alamatDomisili,
        pub.alamatKKBerbeda,
      ]);
    });
  });

  autoTable(doc, {
    startY,
    margin: { left: 15, right: 15, top: 15, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Nama Lengkap', 'Gender', 'Alamat Domisili (RT/RW)', 'Alamat KK (Jika Berbeda)']],
    body,
    styles: {
      fontSize: 8.3,
      cellPadding: 2.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 44, fontStyle: 'bold' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 52 },
      4: { cellWidth: 48 },
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 20;
  addPdfDualSignature(doc, profile, lastY + 8);
  addPdfPageFooters(doc, profile);

  doc.save(`Daftar_KK_Umum_RT${profile.nomorRT}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Cetak 1 Kartu Keluarga untuk UMUM (tanpa NIK / No. KK — hanya Nama, Gender, Alamat Domisili, Alamat KK jika berbeda).
 */
export async function exportSinglePublicFamilyCardPDF(
  group: FamilyGroup,
  profile: RTProfileSettings
): Promise<void> {
  await exportPublicResidentsPDF(
    group.members,
    profile,
    `DATA KELUARGA ${group.kepalaKeluarga?.nama ?? 'WARGA'} (VERSI UMUM)`
  );
}


