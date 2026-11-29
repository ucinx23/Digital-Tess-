# RT Digital — Sistem Administrasi Warga & Keuangan RT (100% Offline PWA)

Aplikasi PWA administrasi RT 100% offline-first (tanpa Google Cloud, tanpa server berlangganan) yang dapat dijalankan langsung melalui **GitHub Pages** secara gratis serta diinstal ke HP maupun Laptop.

## Cara Publikasi Gratis di GitHub Pages

1. **Unggah proyek ini ke repositori GitHub Anda** (branch `main` atau `master`).
2. Di halaman repositori GitHub, buka menu **Settings** → **Pages**.
3. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
4. Setiap kali ada perubahan ke branch `main`/`master` (atau jalankan manual lewat tab **Actions → Deploy RT Digital PWA to GitHub Pages → Run workflow**), GitHub otomatis membangun dan menayangkan aplikasi.
5. Aplikasi dapat langsung diakses melalui alamat:
   - `https://<username>.github.io/<nama-repo>/`
   - (atau `https://<username>.github.io/` jika menggunakan repositori utama pengguna).

## Menjalankan Lokal (Pengembangan)

```bash
npm install
npm run dev
```

Build produksi statis (portabel untuk GitHub Pages maupun hosting statis lainnya):

```bash
npm run build
```

## Penyimpanan Data 100% Offline

- Seluruh data warga, Kartu Keluarga, keuangan kas RT, Bansos & MBG, surat pengantar, serta kredensial keamanan tersimpan secara lokal di **IndexedDB** perangkat.
- Gunakan menu **Sync & Pengaturan → Penyimpanan & Folder Lokal** untuk mencadangkan atau memulihkan data via **Folder Lokal** maupun file **Backup JSON**.
