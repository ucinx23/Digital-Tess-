import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAlamatWilayahTinggal,
  buildOfficialLetterIdentityRows,
  buildPublicResidentRow,
  buildRTKopSuratLines,
  buildWhatsAppUrl,
  calculateAge,
  computeDemographics,
  countFamilyMembersByKK,
  filterReportDataByPeriod,
  filterResidents,
  formatIndonesianDate,
  formatISOToDDMMYYYY,
  formatPeriodLabel,
  getAgeCategory,
  getKepalaKeluargaKKOptions,
  groupResidentsByKK,
  isDateInReportPeriod,
  maskNik,
  parseBatchResidents,
  parseDDMMYYYYToISO,
  RESIDENT_26_HEADERS,
  residentTo26Row,
  validateMBGApplication,
  validateResetConfirmation,
} from './rtLogic';
import type { Resident, ResidentFilterState, RTDatabase } from '../types/rt';

const refDate = new Date('2026-11-28T00:00:00Z');

const sampleResidents: Resident[] = [
  {
    id: 'r1',
    nik: '3275011205850001',
    noKK: '3275010101200001',
    nama: 'Budi Santoso',
    tempatLahir: 'Bekasi',
    tanggalLahir: '1985-05-12',
    jenisKelamin: 'Laki-laki',
    agama: 'Islam',
    pendidikan: 'S1',
    pekerjaan: 'Karyawan Swasta',
    statusPerkawinan: 'Kawin',
    hubunganKeluarga: 'Kepala Keluarga',
    alamatKtp: 'Jl. Melati No. 12',
    domisiliBerbeda: false,
    alamatDomisili: 'Jl. Melati No. 12',
    ktpStatus: 'Terverifikasi',
    statusWarga: 'Aktif',
    noHp: '081234567890',
    bansosPrograms: ['PKH'],
    mbgRecipient: false,
    desil: 3,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'r2',
    nik: '3275015508230002',
    noKK: '3275010101200001',
    nama: 'Aisyah Putri',
    tempatLahir: 'Bekasi',
    tanggalLahir: '2023-08-15',
    jenisKelamin: 'Perempuan',
    agama: 'Islam',
    pendidikan: 'Belum Sekolah',
    pekerjaan: 'Belum Bekerja',
    statusPerkawinan: 'Belum Kawin',
    hubunganKeluarga: 'Anak',
    alamatKtp: 'Jl. Melati No. 12',
    domisiliBerbeda: true,
    alamatDomisili: 'Jl. Anggrek Blok B4',
    ktpStatus: 'Belum Verifikasi',
    statusWarga: 'Aktif',
    noHp: '',
    bansosPrograms: [],
    mbgRecipient: true,
    mbgKategori: 'Balita',
    desil: 3,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'r3',
    nik: '3275011001580003',
    noKK: '3275010101200002',
    nama: 'H. Rahmat Wijaya',
    tempatLahir: 'Bandung',
    tanggalLahir: '1958-01-10',
    jenisKelamin: 'Laki-laki',
    agama: 'Islam',
    pendidikan: 'SMA',
    pekerjaan: 'Pensiunan',
    statusPerkawinan: 'Kawin',
    hubunganKeluarga: 'Kepala Keluarga',
    alamatKtp: 'Jl. Kenanga No. 05',
    domisiliBerbeda: false,
    alamatDomisili: 'Jl. Kenanga No. 05',
    ktpStatus: 'Terverifikasi',
    statusWarga: 'Mutasi Keluar',
    noHp: '081399887766',
    bansosPrograms: ['BLT Dana Desa'],
    mbgRecipient: false,
    desil: 2,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const emptyFilter: ResidentFilterState = {
  minAge: '',
  maxAge: '',
  ageCategories: [],
  benefitKeys: [],
  bansosPrograms: [],
  mbgCategories: [],
};

test('calculateAge and getAgeCategory classify Indonesian age tiers accurately', () => {
  assert.equal(calculateAge('2023-08-15', refDate), 3);
  assert.equal(getAgeCategory(3), 'Balita');
  assert.equal(getAgeCategory(10), 'Anak');
  assert.equal(getAgeCategory(16), 'Remaja');
  assert.equal(getAgeCategory(41), 'Dewasa');
  assert.equal(calculateAge('1958-01-10', refDate), 68);
  assert.equal(getAgeCategory(68), 'Lansia');
});

test('filterResidents supports Dropbox search field and multi-category subset filtering', () => {
  // Search strictly in pekerjaan field
  const byJob = filterResidents(sampleResidents, 'pekerjaan', 'pensiunan', emptyFilter, refDate);
  assert.equal(byJob.length, 1);
  assert.equal(byJob[0].id, 'r3');

  // Multi-select subset of age categories (Balita + Lansia, excluding Dewasa)
  const subsetAges = filterResidents(
    sampleResidents,
    'all',
    '',
    { ...emptyFilter, ageCategories: ['Balita', 'Lansia'] },
    refDate
  );
  assert.deepEqual(
    subsetAges.map((r) => r.id),
    ['r2', 'r3']
  );

  // Combine benefitKeys subset (mbg + domisili_berbeda) and age bounds
  const combined = filterResidents(
    sampleResidents,
    'all',
    '',
    { ...emptyFilter, minAge: '0', maxAge: '10', benefitKeys: ['mbg', 'domisili_berbeda'] },
    refDate
  );
  assert.equal(combined.length, 1);
  assert.equal(combined[0].id, 'r2');
});

test('groupResidentsByKK groups members with identical noKK and flags Kepala Keluarga and Domisili Berbeda', () => {
  const groups = groupResidentsByKK(sampleResidents, {});
  assert.equal(groups.length, 2);
  const kk1 = groups.find((g) => g.noKK === '3275010101200001');
  assert.ok(kk1);
  assert.equal(kk1.members.length, 2);
  assert.equal(kk1.kepalaKeluarga?.nama, 'Budi Santoso');
  assert.equal(kk1.hasDomisiliBerbeda, true);
  assert.equal(kk1.domisiliBerbedaCount, 1);

  const counts = countFamilyMembersByKK(sampleResidents);
  assert.equal(counts['3275010101200001'], 2);
  assert.equal(counts['3275010101200002'], 1);
});

test('parseBatchResidents validates 16-digit NIK/NoKK and parses valid CSV lines', () => {
  const raw = [
    'NIK,NoKK,Nama,TglLahir,JK,Hubungan,Alamat,NoHP,Pekerjaan',
    '3275011205900099,3275010101200001,Siti Aminah,1990-05-12,P,Istri,Jl. Melati No. 12,081211112222,Ibu Rumah Tangga',
    '12345,3275010101200001,Invalid NIK,1990-01-01,L,Anak,Jl. Melati,0812,Pelajar',
  ].join('\n');

  const res = parseBatchResidents(raw);
  assert.equal(res.valid.length, 1);
  assert.equal(res.valid[0].nama, 'Siti Aminah');
  assert.equal(res.valid[0].jenisKelamin, 'Perempuan');
  assert.equal(res.errors.length, 1);
});

test('validateResetConfirmation requires exact lowercase "reset" and admin password', () => {
  assert.equal(validateResetConfirmation('RESET', 'admin123').ok, false);
  assert.equal(validateResetConfirmation('reset', '').ok, false);
  assert.equal(validateResetConfirmation('reset', 'admin123').ok, true);
});

test('maskNik and buildWhatsAppUrl format privacy masks and Indonesian WA links properly', () => {
  assert.equal(maskNik('3275011205850001', true), '327501••••••0001');
  assert.equal(maskNik('3275011205850001', false), '3275011205850001');
  assert.equal(
    buildWhatsAppUrl('0812-3456-7890', 'Halo Warga'),
    'https://wa.me/6281234567890?text=Halo%20Warga'
  );
});

test('computeDemographics computes unpaid KK and active resident metrics', () => {
  const stats = computeDemographics(
    sampleResidents,
    [
      {
        id: 'p1',
        noKK: '3275010101200001',
        namaKepalaKeluarga: 'Budi Santoso',
        bulan: '2026-11',
        jenisIuran: 'Iuran Wajib Bulanan',
        nominal: 50000,
        status: 'Lunas',
        metode: 'Transfer',
      },
    ],
    '2026-11',
    refDate
  );
  assert.equal(stats.totalAktif, 2);
  assert.equal(stats.mutasiKeluarCount, 1);
  assert.equal(stats.domisiliBerbedaCount, 1);
  assert.equal(stats.paidKKCount, 1);
  assert.equal(stats.unpaidKKList.length, 0);
  assert.equal(stats.totalIuranBulanIni, 50000);
});

test('getKepalaKeluargaKKOptions lists only Kepala Keluarga and noKK search matches KK or head name', () => {
  const options = getKepalaKeluargaKKOptions(sampleResidents);
  assert.equal(options.length, 2);
  assert.deepEqual(
    options.map((o) => ({ noKK: o.noKK, kepalaNama: o.kepalaNama, memberCount: o.memberCount })),
    [
      { noKK: '3275010101200001', kepalaNama: 'Budi Santoso', memberCount: 2 },
      { noKK: '3275010101200002', kepalaNama: 'H. Rahmat Wijaya', memberCount: 1 },
    ]
  );

  // Searching noKK by Kepala Keluarga name returns entire family in that KK
  const byHeadName = filterResidents(sampleResidents, 'noKK', 'budi', emptyFilter, refDate);
  assert.deepEqual(
    byHeadName.map((r) => r.id),
    ['r1', 'r2']
  );

  // Searching noKK by 16-digit KK number returns entire family in that KK
  const byKKNumber = filterResidents(
    sampleResidents,
    'noKK',
    '3275010101200001',
    emptyFilter,
    refDate
  );
  assert.deepEqual(
    byKKNumber.map((r) => r.id),
    ['r1', 'r2']
  );
});

test('parseBatchResidents supports exact 26-column schema (TSV/CSV) and residentTo26Row round-trip', () => {
  assert.equal(RESIDENT_26_HEADERS.length, 26);
  assert.equal(parseDDMMYYYYToISO('12/05/1990'), '1990-05-12');
  assert.equal(formatISOToDDMMYYYY('1990-05-12'), '12/05/1990');

  const tsv = [
    RESIDENT_26_HEADERS.join('\t'),
    [
      '3275011205900099',
      '3275010101200001',
      'SRI WAHYUNI',
      'Bekasi',
      '12/05/1990',
      'Perempuan',
      'Islam',
      'Kawin',
      'Ibu Rumah Tangga',
      'SMA',
      'Blok B No. 10',
      'Non Permanen',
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
      'Kontrol rutin',
      '01/03/2026',
      'Prioritas posyandu',
    ].join('\t'),
  ].join('\n');

  const parsed = parseBatchResidents(tsv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.valid.length, 1);
  const w = parsed.valid[0];
  assert.equal(w.nik, '3275011205900099');
  assert.equal(w.nama, 'SRI WAHYUNI');
  assert.equal(w.tanggalLahir, '1990-05-12');
  assert.equal(w.statusDomisili, 'Non Permanen');
  assert.equal(w.domisiliBerbeda, true);
  assert.equal(w.statusDesil, 'Desil 2');
  assert.equal(w.desil, 2);
  assert.deepEqual(w.bansosPrograms, ['PKH', 'BPNT']);
  assert.equal(w.mbgRecipient, true);
  assert.equal(w.tempatMbg, 'RW');
  assert.equal(w.bkb, true);
  assert.equal(w.bkr, false);
  assert.equal(w.bkl, false);
  assert.equal(w.ibuHamil, true);
  assert.equal(w.riwayatKesehatan, 'Kontrol rutin');
  assert.equal(w.tanggalMasuk, '2026-03-01');
  assert.equal(w.catatan, 'Prioritas posyandu');

  const exportedRow = residentTo26Row({
    ...w,
    id: 'r-test',
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  });
  assert.equal(exportedRow.length, 26);
  assert.equal(exportedRow[4], '12/05/1990');
  assert.equal(exportedRow[11], 'Non Permanen');
  assert.equal(exportedRow[15], 'Desil 2');
  assert.equal(exportedRow[18], 'RW');
  assert.equal(exportedRow[22], 'Ya');
});

test('validateMBGApplication enforces Ibu Hamil, Ibu Menyusui, and Balita rules strictly', () => {
  // 1. Valid Ibu Hamil (HPHT within 11 months of 2026-11-28)
  const validBumil = validateMBGApplication(
    {
      namaPenerima: 'SRI WAHYUNI',
      tanggalLahir: '01/01/2000',
      gender: 'P',
      tipeIdentitas: 'nik',
      nomorIdentitas: '3275014101000001',
      kategori: '3B (Ibu Hamil, Ibu Menyusui, Balita)',
      subKategori: 'Ibu Hamil',
      hpht: '02/06/2026',
    },
    refDate
  );
  assert.equal(validBumil.ok, true);

  // Reject Ibu Hamil with HPHT older than 11 months & lowercase name
  const badBumil = validateMBGApplication(
    {
      namaPenerima: 'Sri Wahyuni',
      tanggalLahir: '01/01/2000',
      gender: 'P',
      tipeIdentitas: 'nik',
      nomorIdentitas: '3275014101000001',
      kategori: '3B (Ibu Hamil, Ibu Menyusui, Balita)',
      subKategori: 'Ibu Hamil',
      hpht: '01/10/2025',
    },
    refDate
  );
  assert.equal(badBumil.ok, false);
  assert.ok(badBumil.errors.namaPenerima);
  assert.ok(badBumil.errors.hpht);

  // 2. Valid Ibu Menyusui (child born within 2 years)
  const validBusui = validateMBGApplication(
    {
      namaPenerima: 'SITI RAHMAWATI',
      tanggalLahir: '12/09/1995',
      gender: 'P',
      tipeIdentitas: 'nik',
      nomorIdentitas: '3275015209950002',
      kategori: '3B (Ibu Hamil, Ibu Menyusui, Balita)',
      subKategori: 'Ibu Menyusui',
      namaAnak: 'NAOMI',
      tipeIdentitasAnak: 'nik',
      nomorIdentitasAnak: '3275014101260003',
      tanggalLahirAnak: '01/01/2026',
    },
    refDate
  );
  assert.equal(validBusui.ok, true);

  // Reject Ibu Menyusui when child > 2 years old
  const badBusui = validateMBGApplication(
    {
      namaPenerima: 'SITI RAHMAWATI',
      tanggalLahir: '12/09/1995',
      gender: 'P',
      tipeIdentitas: 'nik',
      nomorIdentitas: '3275015209950002',
      kategori: '3B (Ibu Hamil, Ibu Menyusui, Balita)',
      subKategori: 'Ibu Menyusui',
      namaAnak: 'NAOMI',
      tipeIdentitasAnak: 'nik',
      nomorIdentitasAnak: '3275014101260003',
      tanggalLahirAnak: '01/01/2024',
    },
    refDate
  );
  assert.equal(badBusui.ok, false);
  assert.ok(badBusui.errors.tanggalLahirAnak);

  // 3. Valid Balita (6-59 months) & reject > 59 months
  const validBalita = validateMBGApplication(
    {
      namaPenerima: 'NAYLA AZZAHRA',
      tanggalLahir: '25/06/2023',
      gender: 'P',
      tipeIdentitas: 'nik',
      nomorIdentitas: '3275016506230006',
      kategori: '3B (Ibu Hamil, Ibu Menyusui, Balita)',
      subKategori: 'Balita',
      namaIbu: 'SRI WAHYUNI',
      tipeIdentitasIbu: 'nik',
      nomorIdentitasIbu: '3275014101000001',
    },
    refDate
  );
  assert.equal(validBalita.ok, true);

  const tooOldBalita = validateMBGApplication(
    {
      namaPenerima: 'NAYLA AZZAHRA',
      tanggalLahir: '01/01/2020',
      gender: 'P',
      tipeIdentitas: 'nik',
      nomorIdentitas: '3275016506230006',
      kategori: '3B (Ibu Hamil, Ibu Menyusui, Balita)',
      subKategori: 'Balita',
      namaIbu: 'SRI WAHYUNI',
      tipeIdentitasIbu: 'nik',
      nomorIdentitasIbu: '3275014101000001',
    },
    refDate
  );
  assert.equal(tooOldBalita.ok, false);
  assert.ok(tooOldBalita.errors.tanggalLahir);
});

test('period report filters support monthly, yearly, and custom date ranges accurately', () => {
  assert.equal(formatIndonesianDate('2026-11-28'), '28 November 2026');

  const monthlyFilter = {
    type: 'monthly' as const,
    month: '2026-11',
    year: '2026',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
  };
  assert.equal(formatPeriodLabel(monthlyFilter), 'Bulanan — November 2026');
  assert.equal(isDateInReportPeriod('2026-11', monthlyFilter), true);
  assert.equal(isDateInReportPeriod('2026-11-15', monthlyFilter), true);
  assert.equal(isDateInReportPeriod('2026-10-31', monthlyFilter), false);

  const yearlyFilter = {
    type: 'yearly' as const,
    month: '2026-11',
    year: '2026',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
  };
  assert.equal(formatPeriodLabel(yearlyFilter), 'Tahunan — Tahun 2026');
  assert.equal(isDateInReportPeriod('2026-02-10', yearlyFilter), true);
  assert.equal(isDateInReportPeriod('2025-12-31', yearlyFilter), false);

  const customFilter = {
    type: 'custom' as const,
    month: '2026-11',
    year: '2026',
    startDate: '2026-06-01',
    endDate: '2026-11-30',
  };
  assert.equal(isDateInReportPeriod('2026-07-05', customFilter), true);
  assert.equal(isDateInReportPeriod('2026-05-31', customFilter), false);

  const mockDb = {
    residents: sampleResidents,
    payments: [
      {
        id: 'p1',
        noKK: '3275010101200001',
        namaKepalaKeluarga: 'Budi Santoso',
        bulan: '2026-11',
        jenisIuran: 'Iuran Wajib Bulanan',
        nominal: 50000,
        status: 'Lunas',
        tanggalBayar: '2026-11-05',
        metode: 'Transfer',
      },
      {
        id: 'p2',
        noKK: '3275010101200002',
        namaKepalaKeluarga: 'H. Rahmat Wijaya',
        bulan: '2026-03',
        jenisIuran: 'Iuran Wajib Bulanan',
        nominal: 75000,
        status: 'Lunas',
        tanggalBayar: '2026-03-10',
        metode: 'Tunai',
      },
      {
        id: 'p3',
        noKK: '3275010101200001',
        namaKepalaKeluarga: 'Budi Santoso',
        bulan: '2025-12',
        jenisIuran: 'Iuran Wajib Bulanan',
        nominal: 50000,
        status: 'Lunas',
        tanggalBayar: '2025-12-10',
        metode: 'Tunai',
      },
    ],
    mutations: [
      {
        id: 'm1',
        residentId: 'r3',
        nik: '3275011001580003',
        noKK: '3275010101200002',
        nama: 'H. Rahmat Wijaya',
        jenis: 'Keluar',
        tanggal: '2026-11-12',
        alasan: 'Pindah',
        alamatAsalTujuan: 'Bandung',
      },
      {
        id: 'm2',
        residentId: 'r2',
        nik: '3275015508230002',
        noKK: '3275010101200001',
        nama: 'Aisyah Putri',
        jenis: 'Masuk',
        tanggal: '2026-04-01',
        alasan: 'Pindah Masuk',
        alamatAsalTujuan: 'Jakarta',
      },
    ],
    letters: [
      {
        id: 'l1',
        nomorSurat: '001/RT/2026',
        jenisSurat: 'Surat Pengantar KTP/KK',
        penerimaNama: 'Budi Santoso',
        keperluan: 'KTP',
        tanggalSurat: '2026-11-20',
        isiRingkas: '-',
        createdBy: 'Admin',
        createdAt: '2026-11-20T00:00:00Z',
      },
    ],
    requests: [],
    mbgApplications: [],
  } as unknown as RTDatabase;

  const monthlyRes = filterReportDataByPeriod(mockDb, monthlyFilter);
  assert.equal(monthlyRes.totalIuranMasuk, 50000);
  assert.equal(monthlyRes.mutasiKeluarCount, 1);
  assert.equal(monthlyRes.mutasiMasukCount, 0);
  assert.equal(monthlyRes.lettersCount, 1);

  const yearlyRes = filterReportDataByPeriod(mockDb, yearlyFilter);
  assert.equal(yearlyRes.totalIuranMasuk, 125000);
  assert.equal(yearlyRes.mutasiKeluarCount, 1);
  assert.equal(yearlyRes.mutasiMasukCount, 1);
});

test('buildPublicResidentRow returns only non-sensitive name, gender, domicile, and differing KK address', () => {
  const sameAddr = buildPublicResidentRow(sampleResidents[0]);
  assert.equal(sameAddr.nama, 'Budi Santoso');
  assert.equal(sameAddr.gender, 'L');
  assert.equal(sameAddr.alamatDomisili, 'Jl. Melati No. 12');
  assert.equal(sameAddr.alamatKKBerbeda, '-');
  assert.equal('nik' in sameAddr, false);
  assert.equal('noKK' in sameAddr, false);

  const diffAddr = buildPublicResidentRow({
    ...sampleResidents[1],
    domisiliBerbeda: true,
    alamatDomisili: 'Kontrakan Blok C No. 03, RT 004/RW 007',
    alamatKtp: 'Jl. Cempaka Putih No. 88, Jakarta Pusat',
  });
  assert.equal(diffAddr.gender, 'P');
  assert.equal(diffAddr.alamatDomisili, 'Kontrakan Blok C No. 03, RT 004/RW 007');
  assert.equal(diffAddr.alamatKKBerbeda, 'Jl. Cempaka Putih No. 88, Jakarta Pusat');
});

test('buildRTKopSuratLines builds RT-level letterhead and buildOfficialLetterIdentityRows includes all 8 resident fields', () => {
  const kop = buildRTKopSuratLines({
    nomorRT: '002',
    nomorRW: '018',
    namaLingkungan: 'Perumahan Bukit Pancir Indah',
    alamatSekretariat: 'Jl. Pancir Utama Blok A No. 1',
    alamatLingkungan: 'Blok A-D Bukit Pancir Indah',
    kelurahan: 'Harapan Jaya',
    kecamatan: 'Bekasi Utara',
    kota: 'Kota Bekasi',
    provinsi: 'Jawa Barat',
    kodePos: '17124',
    nomorTeleponSekretariat: '021-88901234',
    namaKetuaRT: 'H. Hendra',
    hpKetuaRT: '0812',
    namaSekretaris: 'Rizal',
    hpSekretaris: '0812',
    namaBendahara: 'Nur',
    hpBendahara: '0812',
    namaKetuaRW: 'Bambang',
    hpKetuaRW: '0812',
    namaBidanDesa: 'Ratna',
    hpBidanDesa: '0812',
    nominalIuranDefault: 50000,
  });

  assert.equal(kop.line1, 'PENGURUS RUKUN TETANGGA (RT) 002 / RUKUN WARGA (RW) 018');
  assert.equal(kop.line1.includes('PEMERINTAH'), false);
  assert.equal(kop.line2, 'PERUMAHAN BUKIT PANCIR INDAH');
  assert.ok(kop.line3.includes('KELURAHAN/DESA HARAPAN JAYA'));
  assert.ok(kop.line4.includes('Kode Pos 17124'));
  assert.ok(
    buildAlamatWilayahTinggal({
      nomorRT: '002',
      nomorRW: '018',
      namaLingkungan: 'Perumahan Bukit Pancir Indah',
      alamatSekretariat: '',
      alamatLingkungan: '',
      kelurahan: 'Harapan Jaya',
      kecamatan: 'Bekasi Utara',
      kota: 'Kota Bekasi',
      nomorTeleponSekretariat: '',
      namaKetuaRT: '',
      hpKetuaRT: '',
      namaSekretaris: '',
      hpSekretaris: '',
      namaBendahara: '',
      hpBendahara: '',
      namaKetuaRW: '',
      hpKetuaRW: '',
      namaBidanDesa: '',
      hpBidanDesa: '',
      nominalIuranDefault: 50000,
    }).includes('RT 002 / RW 018')
  );

  const rows = buildOfficialLetterIdentityRows({
    penerimaNama: 'Budi Santoso',
    penerimaNik: '3275011205850001',
    penerimaTempatTanggalLahir: 'Bekasi, 12 Mei 1985',
    penerimaJenisKelamin: 'Laki-laki',
    penerimaAgama: 'Islam',
    penerimaStatusWargaNegara: 'Warga Negara Indonesia (WNI)',
    penerimaAlamatWilayahTinggal: kop.alamatWilayahTinggal,
    penerimaAlamatDomisili: 'Blok A No. 10',
    keperluan: 'Pengurusan KTP',
  });
  const labels = rows.map(([k]) => k);
  assert.deepEqual(labels, [
    'Nama Lengkap',
    'NIK',
    'Tempat, Tanggal Lahir',
    'Jenis Kelamin',
    'Agama',
    'Status Warga Negara',
    'Alamat Wilayah Tinggal',
    'Alamat Domisili',
    'Keperluan',
  ]);
});



