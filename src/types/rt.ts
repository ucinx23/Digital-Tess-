export type Gender = 'Laki-laki' | 'Perempuan';

export type AgeCategory = 'Balita' | 'Anak' | 'Remaja' | 'Dewasa' | 'Lansia';

export type KtpStatus = 'Terverifikasi' | 'Belum Verifikasi' | 'Perlu Perbaikan';

export type ResidentStatus = 'Aktif' | 'Mutasi Masuk' | 'Mutasi Keluar';

export type FamilyRole = 'Kepala Keluarga' | 'Istri' | 'Anak' | 'Orang Tua' | 'Famili Lain';

export type SearchField =
  | 'all'
  | 'nama'
  | 'nik'
  | 'noKK'
  | 'alamat'
  | 'pekerjaan'
  | 'noHp';

export type BenefitFilterKey =
  | 'bansos_any'
  | 'mbg'
  | 'kepala_keluarga'
  | 'domisili_berbeda'
  | 'ktp_verified'
  | 'ktp_pending'
  | 'mutasi_masuk'
  | 'mutasi_keluar';

export type DomicileStatus = 'Permanen' | 'Non Permanen' | 'Tamu';

export type DesilStatus =
  | 'Desil 1'
  | 'Desil 2'
  | 'Desil 3'
  | 'Desil 4'
  | 'Non-Desil'
  | 'Belum Cek Desil';

export type MbgPlace = 'Sekolah' | 'RW' | 'Tempat Lain' | '';

export type MbgIdentityType = 'nik';

export type MbgApplicationStatus = 'Diajukan' | 'Terverifikasi' | 'Perlu Perbaikan';

export interface MBGApplicationRecord {
  id: string;
  namaPenerima: string; // HURUF KAPITAL
  tanggalLahir: string; // DD/MM/YYYY
  gender: 'L' | 'P';
  tipeIdentitas: MbgIdentityType;
  nomorIdentitas: string; // 16 digit untuk nik
  kategori: string;
  subKategori: string;
  // Khusus Sub-Kategori "Ibu Hamil"
  hpht?: string; // DD/MM/YYYY, max 11 bulan ke belakang
  // Khusus Sub-Kategori "Ibu Menyusui"
  namaAnak?: string; // HURUF KAPITAL
  tipeIdentitasAnak?: MbgIdentityType | '';
  nomorIdentitasAnak?: string;
  tanggalLahirAnak?: string; // DD/MM/YYYY, max 2 tahun ke belakang
  // Khusus Sub-Kategori "Balita"
  namaIbu?: string; // HURUF KAPITAL
  tipeIdentitasIbu?: MbgIdentityType | '';
  nomorIdentitasIbu?: string;
  // Metadata administrasi
  residentId?: string;
  status: MbgApplicationStatus;
  catatanVerifikasi?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Resident {
  id: string;
  nik: string;
  noKK: string;
  nama: string;
  tempatLahir: string;
  tanggalLahir: string; // YYYY-MM-DD
  jenisKelamin: Gender;
  agama: string;
  pendidikan: string;
  pekerjaan: string;
  statusPerkawinan: 'Belum Kawin' | 'Kawin' | 'Cerai' | 'Cerai Hidup' | 'Cerai Mati';
  hubunganKeluarga: FamilyRole;
  alamatKtp: string;
  statusDomisili?: DomicileStatus;
  domisiliBerbeda: boolean;
  alamatDomisili: string;
  ktpStatus: KtpStatus;
  ktpVerifiedAt?: string;
  ktpCatatan?: string;
  statusWarga: ResidentStatus;
  noHp: string;
  noDarurat?: string;
  namaKontakDarurat?: string;
  bansosPrograms: string[];
  mbgRecipient: boolean;
  mbgKategori?: string;
  tempatMbg?: MbgPlace;
  desil: number; // 1-10
  statusDesil?: DesilStatus;
  bkb?: boolean;
  bkr?: boolean;
  bkl?: boolean;
  ibuHamil?: boolean;
  riwayatKesehatan?: string;
  tanggalMasuk?: string; // YYYY-MM-DD
  tanggalKeluar?: string; // YYYY-MM-DD
  catatan?: string;
  iuranTahunan?: Record<string, boolean[]>;
  iuranTahunanTanggal?: Record<string, (string | null)[]>;
  iuranBebasKewajiban?: Record<string, boolean[]>;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyCardMeta {
  noKK: string;
  alamatRumah: string;
  rt: string;
  rw: string;
  fotoKKDataUrl?: string;
  fotoKKFileName?: string;
  catatan?: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  noKK: string;
  namaKepalaKeluarga: string;
  bulan: string; // YYYY-MM
  jenisIuran: 'Iuran Wajib Bulanan' | 'Keamanan & Kebersihan' | 'Dana Sosial' | 'Lainnya';
  nominal: number;
  status: 'Lunas' | 'Belum Lunas';
  tanggalBayar?: string;
  metode: 'Tunai' | 'Transfer' | 'QRIS';
  catatan?: string;
}

export type FinanceTransactionType = 'Pemasukan' | 'Pengeluaran';

export interface FinanceTransaction {
  id: string;
  tanggal: string; // YYYY-MM-DD
  tipe: FinanceTransactionType;
  kategori: string;
  jumlah: number;
  keterangan: string;
  wargaId?: string;
  namaPembayar?: string;
  periodeIuran?: string;
  nomorKwitansi?: string;
  buktiFotoBukuKas?: string; // Data URI
  createdAt: string;
}

export interface AnnualMonthSummary {
  monthIndex: number; // 0..11
  monthNum: string; // '01'..'12'
  monthName: string; // 'Januari'..'Desember'
  initialBalance: number;
  totalDebet: number;
  totalKredit: number;
  netChange: number;
  endingBalance: number;
  transactionCount: number;
}

export interface MutationRecord {
  id: string;
  residentId: string;
  nik: string;
  noKK: string;
  nama: string;
  jenis: 'Masuk' | 'Keluar';
  tanggal: string; // YYYY-MM-DD
  alasan: string;
  alamatAsalTujuan: string;
  nomorSuratPindah?: string;
  catatan?: string;
}

export type RequestCategory =
  | 'Pengajuan Bansos'
  | 'Pengajuan MBG'
  | 'Pengajuan Sanggah Desil'
  | 'Pemenuhan Data Warga';

export type RequestStatus = 'Sedang Diproses' | 'Sudah Beres' | 'Ditolak';

export interface RequestRecord {
  id: string;
  kategori: RequestCategory;
  arah: 'Warga ke Ketua RT' | 'Ketua RT ke Warga';
  pemohonNama: string;
  pemohonNik?: string;
  pemohonNoKK?: string;
  pemohonHp?: string;
  dokumenDiminta: ('KK' | 'KTP' | 'Foto' | 'Surat Pengantar' | 'Lainnya')[];
  judul: string;
  detail: string;
  desilSaatIni?: number;
  desilUsulan?: number;
  programUsulan?: string;
  status: RequestStatus;
  alarmEnabled: boolean;
  alarmAt?: string; // ISO datetime local YYYY-MM-DDTHH:mm
  alarmIntervalMenit: number;
  alarmTriggered?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LetterArchive {
  id: string;
  nomorSurat: string;
  jenisSurat:
    | 'Surat Pengantar KTP/KK'
    | 'Surat Keterangan Domisili'
    | 'Surat Keterangan Tidak Mampu (SKTM)'
    | 'Surat Keterangan Usaha (SKU)'
    | 'Surat Pengantar Nikah'
    | 'Surat Keterangan Kematian'
    | 'Surat Undangan Warga'
    | 'Formulir Kependudukan';
  penerimaNama: string;
  penerimaNik?: string;
  penerimaNoKK?: string;
  penerimaTempatTanggalLahir?: string;
  penerimaJenisKelamin?: string;
  penerimaAgama?: string;
  penerimaStatusWargaNegara?: string;
  penerimaAlamatWilayahTinggal?: string;
  penerimaAlamatDomisili?: string;
  keperluan: string;
  tanggalSurat: string;
  isiRingkas: string;
  createdBy: string;
  createdAt: string;
}

export interface EmergencyContact {
  id: string;
  nama: string;
  kategori: 'Ambulan Desa' | 'Relawan RW' | 'Pemadam Kebakaran' | 'Kesehatan' | 'Keamanan' | 'Lainnya';
  nomor: string;
  keterangan: string;
  prioritas: boolean;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'SYNC' | 'EXPORT' | 'AUTH' | 'RESET';
  module: string;
  summary: string;
}

export interface RTProfileSettings {
  nomorRT: string;
  nomorRW: string;
  namaLingkungan: string;
  alamatSekretariat: string;
  alamatLingkungan: string;
  kelurahan: string;
  kecamatan: string;
  kota: string;
  provinsi?: string;
  kodePos?: string;
  emailSekretariat?: string;
  kopJudulUtama?: string;
  kopSubJudul?: string;
  kopWilayahBaris?: string;
  nomorTeleponSekretariat: string;
  namaKetuaRT: string;
  hpKetuaRT: string;
  namaSekretaris: string;
  hpSekretaris: string;
  namaBendahara: string;
  hpBendahara: string;
  namaKetuaRW: string;
  hpKetuaRW: string;
  namaBidanDesa: string;
  hpBidanDesa: string;
  nominalIuranDefault: number;
}

export interface AppearanceSettings {
  theme: 'dark' | 'light';
  backgroundPreset: 'none' | 'civic_horizon' | 'modern_glass' | 'emerald_arch' | 'custom';
  customBackgroundDataUrl?: string;
  backgroundBlur: number; // 0-24 px
  runningTexts: string[];
}

export interface SyncPrivacySettings {
  storageMode: 'hybrid' | 'local' | 'online';
  lastLocalFolderSyncAt?: string;
  localFolderName?: string;
  maskNikInTable: boolean;
  instantNotifications: boolean;
}

export interface RTDatabase {
  residents: Resident[];
  familyCards: Record<string, FamilyCardMeta>;
  payments: PaymentRecord[];
  financeTransactions?: FinanceTransaction[];
  mutations: MutationRecord[];
  requests: RequestRecord[];
  letters: LetterArchive[];
  emergencyContacts: EmergencyContact[];
  bansosCriteria: string[];
  mbgCriteria: string[];
  mbgApplications?: MBGApplicationRecord[];
  activityLogs: ActivityLog[];
  profile: RTProfileSettings;
  appearance: AppearanceSettings;
  syncPrivacy: SyncPrivacySettings;
  version: number;
  updatedAt: string;
}

export interface ResidentFilterState {
  minAge: string;
  maxAge: string;
  ageCategories: AgeCategory[];
  benefitKeys: BenefitFilterKey[];
  bansosPrograms: string[];
  mbgCategories: string[];
}

export interface FamilyGroup {
  noKK: string;
  kepalaKeluarga: Resident | null;
  members: Resident[];
  hasDomisiliBerbeda: boolean;
  domisiliBerbedaCount: number;
  meta: FamilyCardMeta;
}

export interface CollaboratorPresence {
  id: string;
  name: string;
  role: string;
  activeTab: string;
  connectedAt: string;
}
