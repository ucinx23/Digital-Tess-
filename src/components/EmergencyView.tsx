import React, { useMemo, useState } from 'react';
import { MessageCircle, PhoneCall, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type { EmergencyContact, RTDatabase } from '../types/rt';
import { buildWhatsAppUrl } from '../utils/rtLogic';
import { assetUrl } from '../utils/assetUrl';

interface EmergencyViewProps {
  db: RTDatabase;
  onAddEmergency: (contact: EmergencyContact) => void;
  onRequestDeleteEmergency: (contact: EmergencyContact) => void;
}

export const EmergencyView: React.FC<EmergencyViewProps> = ({
  db,
  onAddEmergency,
  onRequestDeleteEmergency,
}) => {
  const [nama, setNama] = useState('');
  const [kategori, setKategori] = useState<EmergencyContact['kategori']>('Ambulan Desa');
  const [nomor, setNomor] = useState('');
  const [keterangan, setKeterangan] = useState('');

  const residentEmergencies = useMemo(
    () => db.residents.filter((r) => r.noDarurat && r.noDarurat.trim().length > 0),
    [db.residents]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim() || !nomor.trim()) return;
    onAddEmergency({
      id: `em-${Date.now()}`,
      nama: nama.trim(),
      kategori,
      nomor: nomor.trim(),
      keterangan: keterangan.trim() || 'Layanan darurat lingkungan RT/RW',
      prioritas: true,
    });
    setNama('');
    setNomor('');
    setKeterangan('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-red-200/80 bg-white/90 p-5 backdrop-blur-md dark:border-red-900/50 dark:bg-slate-900/85 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src={assetUrl('assets/png/icon-darurat.png')}
            alt="Ikon Kontak Darurat"
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Pusat Nomor Darurat Wilayah &amp; Warga
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ambulan Desa, Mobil Relawan RW, Pemadam Kebakaran, Bidan Desa &amp; kontak darurat warga yang dapat disesuaikan
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Emergency Services Cards */}
        <div className="space-y-4 xl:col-span-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {db.emergencyContacts.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/90 p-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
                        {c.kategori}
                      </p>
                      <h2 className="font-display mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                        {c.nama}
                      </h2>
                    </div>
                    <button
                      type="button"
                      aria-label={`Hapus kontak darurat ${c.nama}`}
                      onClick={() => onRequestDeleteEmergency(c)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="font-mono mt-2 text-lg font-bold text-slate-900 dark:text-white">
                    {c.nomor}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{c.keterangan}</p>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <a
                    href={`tel:${c.nomor.replace(/\s+/g, '')}`}
                    className="btn-3d btn-3d-danger flex-1 py-2 text-xs"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    <span>Panggil</span>
                  </a>
                  {c.nomor.replace(/\D/g, '').length >= 8 && (
                    <a
                      href={buildWhatsAppUrl(
                        c.nomor,
                        `DARURAT RT ${db.profile.nomorRT}/RW ${db.profile.nomorRW} ${db.profile.namaLingkungan}: Mohon bantuan segera dari ${c.nama}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-3d btn-3d-emerald flex-1 py-2 text-xs"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Resident Emergency Phones Table */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Nomor Telepon Darurat Warga ({residentEmergencies.length} Tercatat)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Opsional diisi pada profil masing-masing warga di menu Data Warga.
            </p>
            <div className="mt-3 divide-y divide-slate-200/80 dark:divide-slate-800">
              {residentEmergencies.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">
                  Belum ada warga yang mencantumkan nomor telepon darurat.
                </p>
              ) : (
                residentEmergencies.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{r.nama}</p>
                      <p className="text-slate-500">
                        Kontak Darurat: {r.namaKontakDarurat || 'Keluarga'} ·{' '}
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {r.noDarurat}
                        </span>
                      </p>
                    </div>
                    <a
                      href={`tel:${r.noDarurat}`}
                      className="btn-3d btn-3d-surface px-3 py-1.5 text-[11px]"
                    >
                      <PhoneCall className="h-3.5 w-3.5 text-red-500" />
                      <span>Hubungi</span>
                    </a>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Add Custom Emergency Contact Form */}
        <form
          onSubmit={handleSubmit}
          className="h-fit space-y-3.5 rounded-2xl border border-slate-200/80 bg-white/90 p-5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 xl:col-span-4"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Tambah Nomor Penting / Darurat
          </h2>
          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Instansi / Relawan *</label>
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Posko Siaga PLN / Ambulan Masjid"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Kategori</label>
            <select
              value={kategori}
              onChange={(e) => setKategori(e.target.value as EmergencyContact['kategori'])}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Ambulan Desa">Ambulan Desa</option>
              <option value="Relawan RW">Relawan RW</option>
              <option value="Pemadam Kebakaran">Pemadam Kebakaran</option>
              <option value="Kesehatan">Kesehatan / Bidan Desa</option>
              <option value="Keamanan">Keamanan / Polisi</option>
              <option value="Lainnya">Nomor Penting Lainnya</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Nomor Telepon / HP *</label>
            <input
              type="tel"
              required
              value={nomor}
              onChange={(e) => setNomor(e.target.value)}
              placeholder="113 / 0812..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Keterangan Layanan</label>
            <textarea
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Jam siaga, lokasi pos, dll..."
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <button type="submit" className="btn-3d btn-3d-primary w-full py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            <span>Simpan Nomor Darurat</span>
          </button>
        </form>
      </div>
    </div>
  );
};
