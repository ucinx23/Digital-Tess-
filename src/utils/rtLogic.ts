import type {
  AgeCategory,
  DesilStatus,
  DomicileStatus,
  FamilyCardMeta,
  FamilyGroup,
  MBGApplicationRecord,
  MbgPlace,
  PaymentRecord,
  Resident,
  ResidentFilterState,
  RTDatabase,
  RTProfileSettings,
  SearchField,
} from '../types/rt';

export const AGE_CATEGORIES: AgeCategory[] = [
  'Balita',
  'Anak',
  'Remaja',
  'Dewasa',
  'Lansia',
];

export function calculateAge(birthDate: string, referenceDate: Date = new Date()): number {
  if (!birthDate) return 0;
  const parts = birthDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const [year, month, day] = parts;
  let age = referenceDate.getFullYear() - year;
  const monthDiff = referenceDate.getMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < day)) {
    age--;
  }
  return Math.max(0, age);
}

export function getAgeCategory(age: number): AgeCategory {
  if (age <= 5) return 'Balita';
  if (age <= 12) return 'Anak';
  if (age <= 17) return 'Remaja';
  if (age <= 59) return 'Dewasa';
  return 'Lansia';
}

export function maskNik(nik: string, enabled: boolean): string {
  if (!enabled || !nik || nik.length < 8) return nik;
  return `${nik.slice(0, 6)}••••••${nik.slice(-4)}`;
}

export function filterResidents(
  residents: Resident[],
  searchField: SearchField,
  searchQuery: string,
  filters: ResidentFilterState,
  referenceDate: Date = new Date()
): Resident[] {
  const q = searchQuery.trim().toLowerCase();
  const minAge = filters.minAge.trim() === '' ? null : Number(filters.minAge);
  const maxAge = filters.maxAge.trim() === '' ? null : Number(filters.maxAge);

  const kkHeadNames =
    searchField === 'noKK' && q
      ? residents.reduce<Record<string, string>>((acc, item) => {
          if (item.hubunganKeluarga === 'Kepala Keluarga' && item.noKK) {
            acc[item.noKK.trim()] = item.nama.toLowerCase();
          }
          return acc;
        }, {})
      : null;

  return residents.filter((r) => {
    // 1. Dropbox field-based search
    if (q) {
      const targetText = (() => {
        switch (searchField) {
          case 'nama':
            return r.nama;
          case 'nik':
            return r.nik;
          case 'noKK':
            return `${r.noKK} ${kkHeadNames?.[r.noKK?.trim() ?? ''] ?? ''}`;
          case 'alamat':
            return `${r.alamatKtp} ${r.alamatDomisili}`;
          case 'pekerjaan':
            return r.pekerjaan;
          case 'noHp':
            return `${r.noHp} ${r.noDarurat ?? ''}`;
          case 'all':
          default:
            return `${r.nama} ${r.nik} ${r.noKK} ${r.alamatKtp} ${r.alamatDomisili} ${r.pekerjaan} ${r.noHp}`;
        }
      })().toLowerCase();

      if (!targetText.includes(q)) return false;
    }

    // 2. Age range filter
    const age = calculateAge(r.tanggalLahir, referenceDate);
    if (minAge !== null && !Number.isNaN(minAge) && age < minAge) return false;
    if (maxAge !== null && !Number.isNaN(maxAge) && age > maxAge) return false;

    // 3. Multi-select Age Category (OR within selected subset)
    if (filters.ageCategories.length > 0) {
      const cat = getAgeCategory(age);
      if (!filters.ageCategories.includes(cat)) return false;
    }

    // 4. Multi-select Benefit & Status categories (OR within selected subset so user can pick several but not all)
    if (filters.benefitKeys.length > 0) {
      const matchesBenefitKey = filters.benefitKeys.some((key) => {
        switch (key) {
          case 'bansos_any':
            return r.bansosPrograms.length > 0;
          case 'mbg':
            return r.mbgRecipient;
          case 'kepala_keluarga':
            return r.hubunganKeluarga === 'Kepala Keluarga';
          case 'domisili_berbeda':
            return r.domisiliBerbeda;
          case 'ktp_verified':
            return r.ktpStatus === 'Terverifikasi';
          case 'ktp_pending':
            return r.ktpStatus !== 'Terverifikasi';
          case 'mutasi_masuk':
            return r.statusWarga === 'Mutasi Masuk';
          case 'mutasi_keluar':
            return r.statusWarga === 'Mutasi Keluar';
          default:
            return false;
        }
      });
      if (!matchesBenefitKey) return false;
    }

    // 5. Multi-select specific Bansos programs
    if (filters.bansosPrograms.length > 0) {
      const hasAnySelectedBansos = filters.bansosPrograms.some((prog) =>
        r.bansosPrograms.includes(prog)
      );
      if (!hasAnySelectedBansos) return false;
    }

    // 6. Multi-select specific MBG categories
    if (filters.mbgCategories.length > 0) {
      if (!r.mbgRecipient || !r.mbgKategori || !filters.mbgCategories.includes(r.mbgKategori)) {
        return false;
      }
    }

    return true;
  });
}

export function countFamilyMembersByKK(residents: Resident[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of residents) {
    const kk = r.noKK?.trim();
    if (!kk) continue;
    counts[kk] = (counts[kk] ?? 0) + 1;
  }
  return counts;
}

export interface KepalaKeluargaKKOption {
  noKK: string;
  kepalaNama: string;
  memberCount: number;
  alamat: string;
}

/**
 * Menghasilkan daftar pilihan otomatis Dropbox khusus Kepala Keluarga (unik per Nomor KK).
 */
export function getKepalaKeluargaKKOptions(residents: Resident[]): KepalaKeluargaKKOption[] {
  const counts = countFamilyMembersByKK(residents);
  const seen = new Set<string>();
  const list: KepalaKeluargaKKOption[] = [];

  for (const r of residents) {
    if (r.hubunganKeluarga !== 'Kepala Keluarga') continue;
    const noKK = r.noKK?.trim();
    if (!noKK || seen.has(noKK)) continue;
    seen.add(noKK);
    list.push({
      noKK,
      kepalaNama: r.nama,
      memberCount: counts[noKK] ?? 1,
      alamat: r.alamatKtp || r.alamatDomisili || '',
    });
  }

  return list.sort((a, b) => a.kepalaNama.localeCompare(b.kepalaNama, 'id'));
}

export function groupResidentsByKK(
  residents: Resident[],
  familyCards: Record<string, FamilyCardMeta>,
  defaultRt = '004',
  defaultRw = '007'
): FamilyGroup[] {
  const map = new Map<string, Resident[]>();
  for (const r of residents) {
    if (!r.noKK) continue;
    const list = map.get(r.noKK) ?? [];
    list.push(r);
    map.set(r.noKK, list);
  }

  const groups: FamilyGroup[] = [];
  for (const [noKK, members] of map.entries()) {
    const sorted = [...members].sort((a, b) => {
      if (a.hubunganKeluarga === 'Kepala Keluarga') return -1;
      if (b.hubunganKeluarga === 'Kepala Keluarga') return 1;
      return a.tanggalLahir.localeCompare(b.tanggalLahir);
    });
    const kepalaKeluarga =
      sorted.find((m) => m.hubunganKeluarga === 'Kepala Keluarga') ?? sorted[0] ?? null;
    const domisiliBerbedaCount = sorted.filter((m) => m.domisiliBerbeda).length;
    const existingMeta = familyCards[noKK];
    const meta: FamilyCardMeta = existingMeta ?? {
      noKK,
      alamatRumah: kepalaKeluarga?.alamatKtp ?? '',
      rt: defaultRt,
      rw: defaultRw,
      updatedAt: new Date().toISOString(),
    };

    groups.push({
      noKK,
      kepalaKeluarga,
      members: sorted,
      hasDomisiliBerbeda: domisiliBerbedaCount > 0,
      domisiliBerbedaCount,
      meta,
    });
  }

  return groups.sort((a, b) => a.noKK.localeCompare(b.noKK));
}

export const RESIDENT_26_HEADERS = [
  'NIK',
  'No. KK',
  'Nama Lengkap',
  'Tempat Lahir',
  'Tanggal Lahir (dd/mm/yyyy)',
  'Jenis Kelamin (Laki-laki/Perempuan)',
  'Agama',
  'Status Nikah (Belum Kawin/Kawin/Cerai)',
  'Pekerjaan',
  'Pendidikan',
  'Alamat Blok (e.g. Blok B No. 10)',
  'Status Domisili (Permanen/Non Permanen/Tamu)',
  'Kepala Keluarga (Ya/Tidak)',
  'No. HP',
  'No. HP Darurat',
  'Status Desil (Desil 1/Desil 2/Desil 3/Desil 4/Non-Desil/Belum Cek Desil)',
  'Bansos Diterima (Pisahkan koma)',
  'Penerima MBG (Ya/Tidak)',
  'Tempat MBG (Sekolah/RW/Tempat Lain)',
  'BKB (Ya/Tidak)',
  'BKR (Ya/Tidak)',
  'BKL (Ya/Tidak)',
  'Ibu Hamil (Ya/Tidak)',
  'Riwayat Kesehatan',
  'Tanggal Masuk (dd/mm/yyyy)',
  'Catatan',
] as const;

export const DESIL_STATUS_OPTIONS: DesilStatus[] = [
  'Desil 1',
  'Desil 2',
  'Desil 3',
  'Desil 4',
  'Non-Desil',
  'Belum Cek Desil',
];

export const DOMICILE_STATUS_OPTIONS: DomicileStatus[] = [
  'Permanen',
  'Non Permanen',
  'Tamu',
];

export const MBG_PLACE_OPTIONS: MbgPlace[] = ['', 'Sekolah', 'RW', 'Tempat Lain'];

export const MBG_CATEGORY_SUBCATEGORIES: Record<string, string[]> = {
  '3B (Ibu Hamil, Ibu Menyusui, Balita)': ['Ibu Hamil', 'Ibu Menyusui', 'Balita'],
  'Peserta Didik': ['PAUD / TK', 'SD / MI', 'SMP / MTs', 'SMA / SMK / MA'],
  'Kelompok Khusus / Pesantren': ['Santri / Pesantren', 'Lansia / Rentan'],
};

export const MBG_APPLICATION_HEADERS = [
  'Nama Penerima Manfaat',
  'Tanggal Lahir (DD/MM/YYYY)',
  'Gender (L/P)',
  'Tipe Identitas',
  'Nomor Identitas',
  'Kategori Kelompok',
  'Sub-Kategori',
  'Tanggal HPHT (Ibu Hamil)',
  'Nama Anak (Ibu Menyusui)',
  'Tipe Identitas Anak',
  'Nomor Identitas Anak',
  'Tanggal Lahir Anak (DD/MM/YYYY)',
  'Nama Ibu (Balita)',
  'Tipe Identitas Ibu',
  'Nomor Identitas Ibu',
] as const;

export function parseDDMMYYYYToISO(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Already ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  // DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (!dmyMatch) return null;
  const day = Number(dmyMatch[1]);
  const month = Number(dmyMatch[2]);
  const year = Number(dmyMatch[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatISOToDDMMYYYY(iso?: string): string {
  if (!iso) return '';
  const trimmed = iso.trim();
  if (!trimmed) return '';
  const dmyCheck = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmyCheck) return trimmed;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function calculateAgeInMonths(
  birthDateIsoOrDmy: string,
  referenceDate: Date = new Date()
): number | null {
  const iso = parseDDMMYYYYToISO(birthDateIsoOrDmy);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  if (birth > ref) return -1;
  let months = (ref.getFullYear() - birth.getFullYear()) * 12 + (ref.getMonth() - birth.getMonth());
  if (ref.getDate() < birth.getDate()) {
    months -= 1;
  }
  return months;
}

export function deriveDesilStatus(resident: Pick<Resident, 'desil' | 'statusDesil'>): DesilStatus {
  if (resident.statusDesil) return resident.statusDesil;
  if (resident.desil >= 1 && resident.desil <= 4) {
    return `Desil ${resident.desil}` as DesilStatus;
  }
  return 'Non-Desil';
}

export function desilStatusToNumber(status?: DesilStatus): number {
  switch (status) {
    case 'Desil 1':
      return 1;
    case 'Desil 2':
      return 2;
    case 'Desil 3':
      return 3;
    case 'Desil 4':
      return 4;
    case 'Non-Desil':
      return 7;
    case 'Belum Cek Desil':
    default:
      return 5;
  }
}

export function residentTo26Row(r: Resident, maskSensitive = false): string[] {
  const statusNikah =
    r.statusPerkawinan === 'Cerai Hidup' || r.statusPerkawinan === 'Cerai Mati'
      ? 'Cerai'
      : r.statusPerkawinan;
  const statusDomisili: DomicileStatus =
    r.statusDomisili ?? (r.domisiliBerbeda ? 'Non Permanen' : 'Permanen');

  return [
    maskNik(r.nik, maskSensitive),
    r.noKK,
    r.nama,
    r.tempatLahir || '',
    formatISOToDDMMYYYY(r.tanggalLahir),
    r.jenisKelamin,
    r.agama || 'Islam',
    statusNikah,
    r.pekerjaan || '',
    r.pendidikan || '',
    r.domisiliBerbeda ? r.alamatDomisili || r.alamatKtp : r.alamatKtp,
    statusDomisili,
    r.hubunganKeluarga === 'Kepala Keluarga' ? 'Ya' : 'Tidak',
    r.noHp || '',
    r.noDarurat || '',
    deriveDesilStatus(r),
    r.bansosPrograms.join(', '),
    r.mbgRecipient ? 'Ya' : 'Tidak',
    r.tempatMbg || '',
    r.bkb ? 'Ya' : 'Tidak',
    r.bkr ? 'Ya' : 'Tidak',
    r.bkl ? 'Ya' : 'Tidak',
    r.ibuHamil ? 'Ya' : 'Tidak',
    r.riwayatKesehatan || '',
    formatISOToDDMMYYYY(r.tanggalMasuk),
    r.catatan || '',
  ];
}

function splitDelimitedLine(line: string, sep: string): string[] {
  if (sep === '\t') {
    return line.split('\t').map((c) => c.trim().replace(/^"|"$/g, ''));
  }
  const cols: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

function parseYaTidak(raw?: string): boolean {
  const v = (raw ?? '').trim().toLowerCase();
  return v === 'ya' || v === 'y' || v === 'yes' || v === 'true' || v === '1';
}

function parseStatusDesil(raw?: string): { statusDesil: DesilStatus; desil: number } {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'desil 1' || v === '1') return { statusDesil: 'Desil 1', desil: 1 };
  if (v === 'desil 2' || v === '2') return { statusDesil: 'Desil 2', desil: 2 };
  if (v === 'desil 3' || v === '3') return { statusDesil: 'Desil 3', desil: 3 };
  if (v === 'desil 4' || v === '4') return { statusDesil: 'Desil 4', desil: 4 };
  if (v.includes('non')) return { statusDesil: 'Non-Desil', desil: 7 };
  return { statusDesil: 'Belum Cek Desil', desil: 5 };
}

function parseDomicileStatus(raw?: string): DomicileStatus {
  const v = (raw ?? '').trim().toLowerCase();
  if (v.includes('non')) return 'Non Permanen';
  if (v.includes('tamu')) return 'Tamu';
  return 'Permanen';
}

function parseMbgPlace(raw?: string): MbgPlace {
  const v = (raw ?? '').trim().toLowerCase();
  if (v.includes('sekolah')) return 'Sekolah';
  if (v === 'rw' || v.includes('pos') || v.includes('rw')) return 'RW';
  if (v.includes('lain')) return 'Tempat Lain';
  return '';
}

function parseMaritalStatus(raw?: string): Resident['statusPerkawinan'] {
  const v = (raw ?? '').trim().toLowerCase();
  if (v.includes('belum')) return 'Belum Kawin';
  if (v.includes('cerai mati')) return 'Cerai Mati';
  if (v.includes('cerai hidup')) return 'Cerai Hidup';
  if (v.includes('cerai')) return 'Cerai';
  if (v.includes('kawin')) return 'Kawin';
  return 'Belum Kawin';
}

export interface BatchParseResult {
  valid: Omit<Resident, 'id' | 'createdAt' | 'updatedAt'>[];
  errors: { line: number; message: string }[];
}

export function parseBatchResidents(rawText: string): BatchParseResult {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const valid: Omit<Resident, 'id' | 'createdAt' | 'updatedAt'>[] = [];
  const errors: { line: number; message: string }[] = [];

  let is26ColSchema = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cols = splitDelimitedLine(line, sep);
    const lowerLine = line.toLowerCase();

    // Detect header row & schema type
    if (i === 0 && lowerLine.includes('nik') && lowerLine.includes('nama')) {
      if (
        cols.length >= 12 ||
        lowerLine.includes('tempat lahir') ||
        lowerLine.includes('status domisili') ||
        lowerLine.includes('bkb')
      ) {
        is26ColSchema = true;
      }
      continue;
    }

    const use26 = is26ColSchema || cols.length >= 12;

    if (use26) {
      const [
        nikRaw = '',
        noKKRaw = '',
        nama = '',
        tempatLahir = 'Indonesia',
        tanggalLahirRaw = '',
        jkRaw = 'Laki-laki',
        agama = 'Islam',
        statusNikahRaw = 'Belum Kawin',
        pekerjaan = '-',
        pendidikan = 'SMA',
        alamatBlok = 'Jl. Lingkungan RT',
        statusDomisiliRaw = 'Permanen',
        kepalaKeluargaRaw = 'Tidak',
        noHp = '',
        noDarurat = '',
        statusDesilRaw = 'Belum Cek Desil',
        bansosRaw = '',
        penerimaMbgRaw = 'Tidak',
        tempatMbgRaw = '',
        bkbRaw = 'Tidak',
        bkrRaw = 'Tidak',
        bklRaw = 'Tidak',
        ibuHamilRaw = 'Tidak',
        riwayatKesehatan = '',
        tanggalMasukRaw = '',
        catatan = '',
      ] = cols;

      const nik = nikRaw.replace(/^'/, '').replace(/\D/g, '');
      const noKK = noKKRaw.replace(/^'/, '').replace(/\D/g, '');

      if (!/^\d{16}$/.test(nik)) {
        errors.push({ line: i + 1, message: `NIK "${nikRaw}" harus 16 digit angka` });
        continue;
      }
      if (!/^\d{16}$/.test(noKK)) {
        errors.push({ line: i + 1, message: `No. KK "${noKKRaw}" harus 16 digit angka` });
        continue;
      }
      if (!nama.trim() || nama.trim().length < 2) {
        errors.push({ line: i + 1, message: 'Nama Lengkap wajib diisi' });
        continue;
      }

      const tanggalLahirIso = parseDDMMYYYYToISO(tanggalLahirRaw) ?? '1990-01-01';
      if (tanggalLahirRaw.trim() && !parseDDMMYYYYToISO(tanggalLahirRaw)) {
        errors.push({
          line: i + 1,
          message: `Tanggal Lahir "${tanggalLahirRaw}" harus berformat dd/mm/yyyy`,
        });
        continue;
      }

      const jk = jkRaw.trim().toLowerCase().startsWith('p') ? 'Perempuan' : 'Laki-laki';
      const statusPerkawinan = parseMaritalStatus(statusNikahRaw);
      const statusDomisili = parseDomicileStatus(statusDomisiliRaw);
      const isKepala = parseYaTidak(kepalaKeluargaRaw);
      const hubunganKeluarga: Resident['hubunganKeluarga'] = isKepala
        ? 'Kepala Keluarga'
        : statusPerkawinan === 'Kawin' && jk === 'Perempuan'
          ? 'Istri'
          : 'Anak';
      const { statusDesil, desil } = parseStatusDesil(statusDesilRaw);
      const bansosPrograms = bansosRaw
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s !== '-');
      const mbgRecipient = parseYaTidak(penerimaMbgRaw);
      const tempatMbg = parseMbgPlace(tempatMbgRaw);
      const bkb = parseYaTidak(bkbRaw);
      const bkr = parseYaTidak(bkrRaw);
      const bkl = parseYaTidak(bklRaw);
      const ibuHamil = parseYaTidak(ibuHamilRaw);
      const tanggalMasuk = parseDDMMYYYYToISO(tanggalMasukRaw) ?? undefined;
      const domisiliBerbeda = statusDomisili !== 'Permanen';

      valid.push({
        nik,
        noKK,
        nama: nama.trim(),
        tempatLahir: tempatLahir.trim() || 'Indonesia',
        tanggalLahir: tanggalLahirIso,
        jenisKelamin: jk,
        agama: agama.trim() || 'Islam',
        statusPerkawinan,
        pekerjaan: pekerjaan.trim() || '-',
        pendidikan: pendidikan.trim() || '-',
        hubunganKeluarga,
        alamatKtp: alamatBlok.trim() || 'Jl. Lingkungan RT',
        statusDomisili,
        domisiliBerbeda,
        alamatDomisili: alamatBlok.trim() || 'Jl. Lingkungan RT',
        ktpStatus: 'Belum Verifikasi',
        statusWarga: 'Aktif',
        noHp: noHp.replace(/^'/, '').trim(),
        noDarurat: noDarurat.replace(/^'/, '').trim() || undefined,
        statusDesil,
        desil,
        bansosPrograms,
        mbgRecipient,
        mbgKategori: mbgRecipient
          ? ibuHamil
            ? 'Ibu Hamil'
            : tempatMbg === 'Sekolah'
              ? 'Pelajar SD/MI'
              : 'Balita (0-5 Tahun)'
          : undefined,
        tempatMbg: tempatMbg || undefined,
        bkb,
        bkr,
        bkl,
        ibuHamil,
        riwayatKesehatan: riwayatKesehatan.trim() || undefined,
        tanggalMasuk,
        catatan: catatan.trim() || undefined,
      });
      continue;
    }

    // Legacy 9-column compact fallback:
    // NIK, NoKK, Nama, TglLahir(YYYY-MM-DD or dd/mm/yyyy), JK(L/P), Hubungan, Alamat, NoHP, Pekerjaan
    const [
      nikRaw = '',
      noKKRaw = '',
      nama = '',
      tanggalLahirRaw = '1990-01-01',
      jkRaw = 'Laki-laki',
      hubunganRaw = 'Anak',
      alamatKtp = 'Jl. Lingkungan RT',
      noHp = '',
      pekerjaan = 'Wiraswasta',
    ] = cols;

    const nik = nikRaw.replace(/^'/, '').replace(/\D/g, '');
    const noKK = noKKRaw.replace(/^'/, '').replace(/\D/g, '');

    if (!/^\d{16}$/.test(nik)) {
      errors.push({ line: i + 1, message: `NIK "${nikRaw}" harus 16 digit angka` });
      continue;
    }
    if (!/^\d{16}$/.test(noKK)) {
      errors.push({ line: i + 1, message: `No KK "${noKKRaw}" harus 16 digit angka` });
      continue;
    }
    if (!nama || nama.length < 2) {
      errors.push({ line: i + 1, message: 'Nama lengkap wajib diisi' });
      continue;
    }

    const jk = jkRaw.toLowerCase().startsWith('p') ? 'Perempuan' : 'Laki-laki';
    const validRoles = ['Kepala Keluarga', 'Istri', 'Anak', 'Orang Tua', 'Famili Lain'] as const;
    const hubungan =
      validRoles.find((r) => r.toLowerCase() === hubunganRaw.toLowerCase()) ?? 'Anak';

    valid.push({
      nik,
      noKK,
      nama,
      tempatLahir: 'Indonesia',
      tanggalLahir: parseDDMMYYYYToISO(tanggalLahirRaw) ?? '1990-01-01',
      jenisKelamin: jk,
      agama: 'Islam',
      pendidikan: 'SMA/Sederajat',
      pekerjaan: pekerjaan || 'Wiraswasta',
      statusPerkawinan:
        hubungan === 'Kepala Keluarga' || hubungan === 'Istri' ? 'Kawin' : 'Belum Kawin',
      hubunganKeluarga: hubungan,
      alamatKtp,
      statusDomisili: 'Permanen',
      domisiliBerbeda: false,
      alamatDomisili: alamatKtp,
      ktpStatus: 'Belum Verifikasi',
      statusWarga: 'Aktif',
      noHp,
      bansosPrograms: [],
      mbgRecipient: false,
      desil: 5,
      statusDesil: 'Belum Cek Desil',
    });
  }

  return { valid, errors };
}

export interface MBGValidationResult {
  ok: boolean;
  errors: Record<string, string>;
}

/**
 * Validasi ketat form Pengajuan Penerima MBG (15 kolom standar BGN/3B).
 */
export function validateMBGApplication(
  draft: Partial<MBGApplicationRecord>,
  referenceDate: Date = new Date()
): MBGValidationResult {
  const errors: Record<string, string> = {};
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  // 1. Nama Penerima Manfaat (WAJIB, HURUF KAPITAL)
  const nama = (draft.namaPenerima ?? '').trim();
  if (!nama || nama.length < 2) {
    errors.namaPenerima = 'Nama penerima manfaat wajib diisi dengan HURUF KAPITAL (min. 2 huruf).';
  } else if (nama !== nama.toUpperCase()) {
    errors.namaPenerima = 'Nama penerima manfaat wajib menggunakan HURUF KAPITAL (Contoh: SRI WAHYUNI).';
  }

  // 2. Tanggal Lahir (WAJIB DD/MM/YYYY, usia min 6 bulan; untuk Balita max 59 bulan)
  const tglLahirRaw = (draft.tanggalLahir ?? '').trim();
  const tglLahirIso = /^\d{2}\/\d{2}\/\d{4}$/.test(tglLahirRaw)
    ? parseDDMMYYYYToISO(tglLahirRaw)
    : null;
  let ageMonths: number | null = null;
  if (!tglLahirRaw) {
    errors.tanggalLahir = 'Tanggal lahir wajib diisi dengan format DD/MM/YYYY (Contoh: 01/01/2000).';
  } else if (!tglLahirIso) {
    errors.tanggalLahir = 'Format tanggal lahir tidak valid. Gunakan DD/MM/YYYY (Contoh: 01/01/2000).';
  } else {
    ageMonths = calculateAgeInMonths(tglLahirIso, referenceDate);
    if (ageMonths === null || ageMonths < 6) {
      errors.tanggalLahir = 'Usia penerima manfaat minimal 6 bulan.';
    } else if (draft.subKategori === 'Balita' && ageMonths > 59) {
      errors.tanggalLahir = 'Untuk Sub-Kategori "Balita", usia maksimal 59 bulan (saat ini ' + ageMonths + ' bulan).';
    }
  }

  // 3. Gender (WAJIB L / P)
  if (draft.gender !== 'L' && draft.gender !== 'P') {
    errors.gender = 'Gender wajib dipilih (L = Laki-laki / P = Perempuan).';
  }

  // 4. Tipe Identitas (WAJIB nik)
  if (draft.tipeIdentitas !== 'nik') {
    errors.tipeIdentitas = 'Tipe identitas wajib dipilih (nik).';
  }

  // 5. Nomor Identitas (WAJIB, pastikan tanggal_lahir, gender, tipeIdentitas terisi dahulu)
  const noId = (draft.nomorIdentitas ?? '').trim();
  if (!tglLahirIso || !draft.gender || !draft.tipeIdentitas) {
    errors.nomorIdentitas =
      'Pastikan Tanggal Lahir, Gender, dan Tipe Identitas terisi terlebih dahulu.';
  } else if (!/^\d{16}$/.test(noId)) {
    errors.nomorIdentitas = 'Nomor identitas (NIK) wajib tepat 16 digit angka.';
  }

  // 6. Kategori Kelompok (WAJIB)
  const kategori = (draft.kategori ?? '').trim();
  if (!kategori) {
    errors.kategori = 'Kategori kelompok penerima manfaat wajib dipilih.';
  }

  // 7. Sub-Kategori (WAJIB, pastikan tanggal_lahir, gender, kategori terisi dahulu)
  const subKategori = (draft.subKategori ?? '').trim();
  if (!tglLahirIso || !draft.gender || !kategori) {
    errors.subKategori =
      'Pastikan Tanggal Lahir, Gender, dan Kategori terisi terlebih dahulu sebelum memilih Sub-Kategori.';
  } else if (!subKategori) {
    errors.subKategori = 'Sub-Kategori penerima manfaat wajib dipilih.';
  } else if (
    (subKategori === 'Ibu Hamil' || subKategori === 'Ibu Menyusui') &&
    draft.gender !== 'P'
  ) {
    errors.subKategori = `Sub-Kategori "${subKategori}" hanya berlaku untuk gender Perempuan (P).`;
  }

  // 8. Khusus Sub-Kategori "Ibu Hamil": Tanggal HPHT (DD/MM/YYYY, max 11 bulan ke belakang)
  if (subKategori === 'Ibu Hamil') {
    const hphtRaw = (draft.hpht ?? '').trim();
    const hphtIso = /^\d{2}\/\d{2}\/\d{4}$/.test(hphtRaw) ? parseDDMMYYYYToISO(hphtRaw) : null;
    if (!hphtRaw) {
      errors.hpht = 'Tanggal HPHT wajib diisi untuk Sub-Kategori "Ibu Hamil" (format DD/MM/YYYY).';
    } else if (!hphtIso) {
      errors.hpht = 'Format tanggal HPHT tidak valid. Gunakan DD/MM/YYYY (Contoh: 02/06/2026).';
    } else {
      const [hy, hm, hd] = hphtIso.split('-').map(Number);
      const hphtDate = new Date(hy, hm - 1, hd);
      const minAllowed = new Date(today.getFullYear(), today.getMonth() - 11, today.getDate());
      if (hphtDate > today) {
        errors.hpht = 'Tanggal HPHT tidak boleh melebihi tanggal hari ini.';
      } else if (hphtDate < minAllowed) {
        errors.hpht = 'Tanggal HPHT maksimal 11 bulan ke belakang dari hari ini.';
      }
    }
  }

  // 9-12. Khusus Sub-Kategori "Ibu Menyusui"
  if (subKategori === 'Ibu Menyusui') {
    const namaAnak = (draft.namaAnak ?? '').trim();
    if (!namaAnak || namaAnak.length < 2) {
      errors.namaAnak = 'Nama anak wajib diisi dengan HURUF KAPITAL (Contoh: NAOMI).';
    } else if (namaAnak !== namaAnak.toUpperCase()) {
      errors.namaAnak = 'Nama anak wajib menggunakan HURUF KAPITAL (Contoh: NAOMI).';
    }

    if (draft.tipeIdentitasAnak !== 'nik') {
      errors.tipeIdentitasAnak = 'Tipe identitas anak wajib dipilih (nik).';
    }

    const noIdAnak = (draft.nomorIdentitasAnak ?? '').trim();
    if (draft.tipeIdentitasAnak !== 'nik') {
      errors.nomorIdentitasAnak = 'Pastikan Tipe Identitas Anak terisi terlebih dahulu.';
    } else if (!/^\d{16}$/.test(noIdAnak)) {
      errors.nomorIdentitasAnak = 'Nomor identitas anak (NIK) wajib tepat 16 digit angka.';
    }

    const tglAnakRaw = (draft.tanggalLahirAnak ?? '').trim();
    const tglAnakIso = /^\d{2}\/\d{2}\/\d{4}$/.test(tglAnakRaw)
      ? parseDDMMYYYYToISO(tglAnakRaw)
      : null;
    if (!tglAnakRaw) {
      errors.tanggalLahirAnak = 'Tanggal lahir anak wajib diisi (format DD/MM/YYYY).';
    } else if (!tglAnakIso) {
      errors.tanggalLahirAnak =
        'Format tanggal lahir anak tidak valid. Gunakan DD/MM/YYYY (Contoh: 01/01/2026).';
    } else {
      const [ay, am, ad] = tglAnakIso.split('-').map(Number);
      const anakDate = new Date(ay, am - 1, ad);
      const minTwoYears = new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());
      if (anakDate > today) {
        errors.tanggalLahirAnak = 'Tanggal lahir anak tidak boleh melebihi hari ini.';
      } else if (anakDate < minTwoYears) {
        errors.tanggalLahirAnak = 'Tanggal lahir anak maksimal 2 tahun ke belakang dari hari ini.';
      }
    }
  }

  // 13-15. Khusus Sub-Kategori "Balita"
  if (subKategori === 'Balita') {
    const namaIbu = (draft.namaIbu ?? '').trim();
    if (!namaIbu || namaIbu.length < 2) {
      errors.namaIbu = 'Nama ibu wajib diisi dengan HURUF KAPITAL (Contoh: SRI WAHYUNI).';
    } else if (namaIbu !== namaIbu.toUpperCase()) {
      errors.namaIbu = 'Nama ibu wajib menggunakan HURUF KAPITAL (Contoh: SRI WAHYUNI).';
    }

    if (draft.tipeIdentitasIbu !== 'nik') {
      errors.tipeIdentitasIbu = 'Tipe identitas ibu wajib dipilih (nik).';
    }

    const noIdIbu = (draft.nomorIdentitasIbu ?? '').trim();
    if (draft.tipeIdentitasIbu !== 'nik') {
      errors.nomorIdentitasIbu = 'Pastikan Tipe Identitas Ibu terisi terlebih dahulu.';
    } else if (!/^\d{16}$/.test(noIdIbu)) {
      errors.nomorIdentitasIbu = 'Nomor identitas ibu (NIK) wajib tepat 16 digit angka.';
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateResetConfirmation(
  typedWord: string,
  password: string
): { ok: boolean; error?: string } {
  if (typedWord.trim() !== 'reset') {
    return {
      ok: false,
      error: 'Ketik kata "reset" (huruf kecil) dengan tepat untuk melanjutkan.',
    };
  }
  if (!password || password.trim().length < 4) {
    return {
      ok: false,
      error: 'Masukkan password admin untuk memverifikasi reset data.',
    };
  }
  return { ok: true };
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : digits
        ? `62${digits}`
        : '';
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function computeDemographics(
  residents: Resident[],
  payments: PaymentRecord[],
  currentMonth: string,
  referenceDate: Date = new Date()
) {
  const activeResidents = residents.filter((r) => r.statusWarga !== 'Mutasi Keluar');
  const mutasiKeluar = residents.filter((r) => r.statusWarga === 'Mutasi Keluar');
  const mutasiMasuk = residents.filter((r) => r.statusWarga === 'Mutasi Masuk');
  const domisiliBerbeda = activeResidents.filter((r) => r.domisiliBerbeda);
  const ktpVerified = activeResidents.filter((r) => r.ktpStatus === 'Terverifikasi');
  const bansosCount = activeResidents.filter((r) => r.bansosPrograms.length > 0).length;
  const mbgCount = activeResidents.filter((r) => r.mbgRecipient).length;
  const maleCount = activeResidents.filter((r) => r.jenisKelamin === 'Laki-laki').length;
  const femaleCount = activeResidents.filter((r) => r.jenisKelamin === 'Perempuan').length;

  const uniqueActiveKK = new Set(activeResidents.map((r) => r.noKK));
  const paidKKSet = new Set(
    payments
      .filter((p) => p.bulan === currentMonth && p.status === 'Lunas')
      .map((p) => p.noKK)
  );
  const unpaidKKList = Array.from(uniqueActiveKK).filter((kk) => !paidKKSet.has(kk));

  const ageDist: Record<AgeCategory, number> = {
    Balita: 0,
    Anak: 0,
    Remaja: 0,
    Dewasa: 0,
    Lansia: 0,
  };
  for (const r of activeResidents) {
    const cat = getAgeCategory(calculateAge(r.tanggalLahir, referenceDate));
    ageDist[cat]++;
  }

  const totalIuranBulanIni = payments
    .filter((p) => p.bulan === currentMonth && p.status === 'Lunas')
    .reduce((sum, p) => sum + p.nominal, 0);

  return {
    totalAktif: activeResidents.length,
    totalKK: uniqueActiveKK.size,
    mutasiKeluarCount: mutasiKeluar.length,
    mutasiMasukCount: mutasiMasuk.length,
    domisiliBerbedaCount: domisiliBerbeda.length,
    ktpVerifiedCount: ktpVerified.length,
    bansosCount,
    mbgCount,
    maleCount,
    femaleCount,
    ageDist,
    paidKKCount: paidKKSet.size,
    unpaidKKList,
    totalIuranBulanIni,
  };
}

export type ReportPeriodType = 'monthly' | 'yearly' | 'custom';

export interface ReportPeriodFilter {
  type: ReportPeriodType;
  /** YYYY-MM */
  month: string;
  /** YYYY */
  year: string;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatIndonesianDate(dateStr?: string): string {
  const iso = dateStr ? dateStr.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return dateStr ?? '';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = INDONESIAN_MONTHS[monthIdx] ?? match[2];
  return `${day} ${monthName} ${year}`;
}

export function formatIndonesianMonth(yyyyMm: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm.trim());
  if (!match) return yyyyMm;
  const monthIdx = Number(match[2]) - 1;
  const monthName = INDONESIAN_MONTHS[monthIdx] ?? match[2];
  return `${monthName} ${match[1]}`;
}

export function createDefaultReportPeriod(referenceDate: Date = new Date()): ReportPeriodFilter {
  const y = String(referenceDate.getFullYear());
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  return {
    type: 'monthly',
    month: `${y}-${m}`,
    year: y,
    startDate: `${y}-${m}-01`,
    endDate: `${y}-${m}-${String(new Date(Number(y), Number(m), 0).getDate()).padStart(2, '0')}`,
  };
}

export function formatPeriodLabel(filter: ReportPeriodFilter): string {
  if (filter.type === 'monthly') {
    return `Bulanan — ${formatIndonesianMonth(filter.month)}`;
  }
  if (filter.type === 'yearly') {
    return `Tahunan — Tahun ${filter.year}`;
  }
  const start = filter.startDate ? formatIndonesianDate(filter.startDate) : '-';
  const end = filter.endDate ? formatIndonesianDate(filter.endDate) : '-';
  return `Periode ${start} s.d. ${end}`;
}

export function formatPeriodFileSlug(filter: ReportPeriodFilter): string {
  if (filter.type === 'monthly') return `Bulanan_${filter.month}`;
  if (filter.type === 'yearly') return `Tahunan_${filter.year}`;
  return `Periode_${filter.startDate || 'awal'}_sd_${filter.endDate || 'akhir'}`;
}

/**
 * Mengecek apakah tanggal ISO (YYYY-MM-DD / YYYY-MM / ISO timestamp) berada dalam periode laporan.
 */
export function isDateInReportPeriod(
  dateStr: string | undefined,
  filter: ReportPeriodFilter
): boolean {
  if (!dateStr) return false;
  const trimmed = dateStr.trim();
  if (!trimmed) return false;

  if (filter.type === 'monthly') {
    return trimmed.slice(0, 7) === filter.month;
  }

  if (filter.type === 'yearly') {
    return trimmed.slice(0, 4) === filter.year;
  }

  // Custom range (startDate..endDate)
  const start = filter.startDate?.trim() || '0000-01-01';
  const end = filter.endDate?.trim() || '9999-12-31';

  // If input is YYYY-MM (e.g. PaymentRecord.bulan), check month overlap with [start, end]
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const startMonth = start.slice(0, 7);
    const endMonth = end.slice(0, 7);
    return trimmed >= startMonth && trimmed <= endMonth;
  }

  const dayIso = trimmed.slice(0, 10);
  return dayIso >= start && dayIso <= end;
}

export function filterReportDataByPeriod(db: RTDatabase, filter: ReportPeriodFilter) {
  const payments = db.payments.filter((p) =>
    isDateInReportPeriod(p.tanggalBayar || p.bulan, filter) ||
    isDateInReportPeriod(p.bulan, filter)
  );
  const mutations = db.mutations.filter((m) => isDateInReportPeriod(m.tanggal, filter));
  const letters = db.letters.filter((l) => isDateInReportPeriod(l.tanggalSurat, filter));
  const requests = db.requests.filter((r) => isDateInReportPeriod(r.createdAt, filter));
  const mbgApplications = (db.mbgApplications ?? []).filter((a) =>
    isDateInReportPeriod(a.createdAt, filter)
  );
  const newResidents = db.residents.filter((r) =>
    isDateInReportPeriod(r.tanggalMasuk || r.createdAt, filter)
  );

  const paidPayments = payments.filter((p) => p.status === 'Lunas');
  const unpaidPayments = payments.filter((p) => p.status !== 'Lunas');
  const totalIuranMasuk = paidPayments.reduce((sum, p) => sum + p.nominal, 0);
  const paidKKCount = new Set(paidPayments.map((p) => p.noKK)).size;
  const mutasiMasukCount = mutations.filter((m) => m.jenis === 'Masuk').length;
  const mutasiKeluarCount = mutations.filter((m) => m.jenis === 'Keluar').length;

  return {
    payments,
    mutations,
    letters,
    requests,
    mbgApplications,
    newResidents,
    totalIuranMasuk,
    paidCount: paidPayments.length,
    paidKKCount,
    unpaidCount: unpaidPayments.length,
    mutasiMasukCount,
    mutasiKeluarCount,
    lettersCount: letters.length,
    requestsCount: requests.length,
    mbgAppsCount: mbgApplications.length,
  };
}

export interface PublicResidentPrintRow {
  nama: string;
  gender: 'L' | 'P';
  genderLabel: string;
  alamatDomisili: string;
  alamatKKBerbeda: string;
}

/**
 * Menyusun baris cetak untuk umum (tanpa data sensitif NIK, No. KK, HP, Desil).
 * Hanya menampilkan Nama, Alamat Domisili (wilayah RT/RW), Alamat Kartu Keluarga (jika berbeda), dan Gender.
 */
export function buildPublicResidentRow(r: Resident): PublicResidentPrintRow {
  const domisili = (r.alamatDomisili || r.alamatKtp || '').trim() || '-';
  const kkAddr = (r.alamatKtp || '').trim();
  const isDifferent =
    Boolean(r.domisiliBerbeda) &&
    Boolean(kkAddr) &&
    kkAddr.toLowerCase() !== domisili.toLowerCase();

  const isFemale = r.jenisKelamin === 'Perempuan';
  return {
    nama: r.nama,
    gender: isFemale ? 'P' : 'L',
    genderLabel: isFemale ? 'Perempuan (P)' : 'Laki-laki (L)',
    alamatDomisili: domisili,
    alamatKKBerbeda: isDifferent ? kkAddr : '-',
  };
}

export interface RTKopSuratLines {
  line1: string;
  line2: string;
  line3: string;
  line4: string;
  alamatWilayahTinggal: string;
}

/**
 * Menyusun Alamat Wilayah Tinggal resmi setingkat RT dari Pengaturan Profil RT.
 */
export function buildAlamatWilayahTinggal(profile: RTProfileSettings): string {
  const parts: string[] = [];
  if (profile.namaLingkungan?.trim()) parts.push(profile.namaLingkungan.trim());
  parts.push(`RT ${profile.nomorRT} / RW ${profile.nomorRW}`);
  if (profile.kelurahan?.trim()) parts.push(`Kel./Desa ${profile.kelurahan.trim()}`);
  if (profile.kecamatan?.trim()) parts.push(`Kec. ${profile.kecamatan.trim()}`);
  if (profile.kota?.trim()) parts.push(profile.kota.trim());
  if (profile.provinsi?.trim()) parts.push(profile.provinsi.trim());
  if (profile.kodePos?.trim()) parts.push(`Kode Pos ${profile.kodePos.trim()}`);
  return parts.join(', ');
}

/**
 * Menyusun Kop Surat Resmi Setingkat RT (Lembaga Kemasyarakatan RT/RW).
 * Baris 1: PENGURUS RUKUN TETANGGA (RT) ... / RUKUN WARGA (RW) ...
 * Baris 2: NAMA WILAYAH TINGGAL / PERUMAHAN / LINGKUNGAN
 * Baris 3: KELURAHAN / DESA · KECAMATAN · KABUPATEN/KOTA
 * Baris 4: Sekretariat · Kode Pos · Telp · Email
 */
export function buildRTKopSuratLines(profile: RTProfileSettings): RTKopSuratLines {
  const line1 =
    profile.kopJudulUtama?.trim() ||
    `PENGURUS RUKUN TETANGGA (RT) ${profile.nomorRT} / RUKUN WARGA (RW) ${profile.nomorRW}`;

  const line2 =
    profile.kopSubJudul?.trim() ||
    (profile.namaLingkungan?.trim() || 'LINGKUNGAN WARGA').toUpperCase();

  const wilayahParts = [
    profile.kelurahan?.trim() ? `KELURAHAN/DESA ${profile.kelurahan.trim().toUpperCase()}` : '',
    profile.kecamatan?.trim() ? `KECAMATAN ${profile.kecamatan.trim().toUpperCase()}` : '',
    profile.kota?.trim() ? profile.kota.trim().toUpperCase() : '',
    profile.provinsi?.trim() ? profile.provinsi.trim().toUpperCase() : '',
  ].filter(Boolean);

  const line3 = profile.kopWilayahBaris?.trim() || wilayahParts.join(' · ');

  const contactParts = [
    profile.alamatSekretariat?.trim() ? `Sekretariat: ${profile.alamatSekretariat.trim()}` : '',
    profile.kodePos?.trim() ? `Kode Pos ${profile.kodePos.trim()}` : '',
    profile.nomorTeleponSekretariat?.trim()
      ? `Telp: ${profile.nomorTeleponSekretariat.trim()}`
      : '',
    profile.emailSekretariat?.trim() ? `Email: ${profile.emailSekretariat.trim()}` : '',
  ].filter(Boolean);

  const line4 = contactParts.join(' · ');

  return {
    line1,
    line2,
    line3,
    line4,
    alamatWilayahTinggal: buildAlamatWilayahTinggal(profile),
  };
}

export interface OfficialLetterIdentityInput {
  penerimaNama: string;
  penerimaNik?: string;
  penerimaTempatTanggalLahir?: string;
  penerimaJenisKelamin?: string;
  penerimaAgama?: string;
  penerimaStatusWargaNegara?: string;
  penerimaAlamatWilayahTinggal?: string;
  penerimaAlamatDomisili?: string;
  keperluan: string;
}

/**
 * Menyusun baris data identitas warga resmi pada isi surat RT:
 * Nama, NIK, Tempat/Tanggal Lahir, Jenis Kelamin, Agama, Status Warga Negara,
 * Alamat Wilayah Tinggal, Alamat Domisili, dan Keperluan.
 */
export function buildOfficialLetterIdentityRows(
  opts: OfficialLetterIdentityInput
): [string, string][] {
  return [
    ['Nama Lengkap', opts.penerimaNama || '-'],
    ['NIK', opts.penerimaNik || '-'],
    ['Tempat, Tanggal Lahir', opts.penerimaTempatTanggalLahir || '-'],
    ['Jenis Kelamin', opts.penerimaJenisKelamin || '-'],
    ['Agama', opts.penerimaAgama || '-'],
    ['Status Warga Negara', opts.penerimaStatusWargaNegara || 'Warga Negara Indonesia (WNI)'],
    ['Alamat Wilayah Tinggal', opts.penerimaAlamatWilayahTinggal || '-'],
    ['Alamat Domisili', opts.penerimaAlamatDomisili || '-'],
    ['Keperluan', opts.keperluan || '-'],
  ];
}



