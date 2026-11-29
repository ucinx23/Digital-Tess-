import type { RTDatabase } from '../types/rt';

// File System Access API types (Chromium / Edge / Desktop PWA)
interface FSFileWritable {
  write: (data: Blob | string) => Promise<void>;
  close: () => Promise<void>;
}
interface FSFileHandle {
  name: string;
  createWritable: () => Promise<FSFileWritable>;
  getFile: () => Promise<File>;
}
export interface FSDirectoryHandle {
  name: string;
  getDirectoryHandle: (name: string, options?: { create?: boolean }) => Promise<FSDirectoryHandle>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FSFileHandle>;
}

const FOLDER_TREE = [
  'Data_Warga',
  'Kartu_Keluarga',
  'Foto_KK',
  'Arsip_Surat',
  'Laporan_PDF',
  'Backup_Harian',
] as const;

let activeDirectoryHandle: FSDirectoryHandle | null = null;

export function isLocalFolderApiSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'showDirectoryPicker' in window &&
    window.self === window.top
  );
}

export function getActiveLocalFolderName(): string | null {
  return activeDirectoryHandle?.name ?? null;
}

export async function pickLocalDeviceFolder(): Promise<{
  ok: boolean;
  folderName?: string;
  fallbackRequired?: boolean;
  message: string;
}> {
  if (typeof window === 'undefined' || !('showDirectoryPicker' in window)) {
    return {
      ok: false,
      fallbackRequired: true,
      message:
        'Browser ini belum mendukung File System Access API secara langsung. Gunakan ekspor/impor paket folder lokal.',
    };
  }
  try {
    const picker = (window as unknown as {
      showDirectoryPicker: (opts?: { mode?: string }) => Promise<FSDirectoryHandle>;
    }).showDirectoryPicker;
    const handle = await picker({ mode: 'readwrite' });
    activeDirectoryHandle = handle;
    // Create structured subfolders right away
    const rootApp = await handle.getDirectoryHandle('RT_Digital_Storage', { create: true });
    for (const sub of FOLDER_TREE) {
      await rootApp.getDirectoryHandle(sub, { create: true });
    }
    return {
      ok: true,
      folderName: `${handle.name}/RT_Digital_Storage`,
      message: `Folder perangkat "${handle.name}/RT_Digital_Storage" berhasil terhubung dengan 6 subfolder terstruktur.`,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errMsg.toLowerCase().includes('cross origin') || errMsg.toLowerCase().includes('security')) {
      return {
        ok: false,
        fallbackRequired: true,
        message:
          'Akses picker folder langsung dibatasi dalam pratinjau iframe. Buka di tab penuh/PWA terinstal atau gunakan tombol Simpan Paket Folder Lokal.',
      };
    }
    return {
      ok: false,
      message: 'Pemilihan folder dibatalkan.',
    };
  }
}

async function writeTextFile(dir: FSDirectoryHandle, fileName: string, content: string): Promise<void> {
  const fh = await dir.getFileHandle(fileName, { create: true });
  const writable = await fh.createWritable();
  await writable.write(content);
  await writable.close();
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [meta, b64] = dataUrl.split(',');
    const mimeMatch = meta.match(/data:(.*?);base64/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export async function syncDatabaseToLocalFolder(db: RTDatabase): Promise<{
  ok: boolean;
  message: string;
  filesWritten: number;
}> {
  const today = new Date().toISOString().slice(0, 10);

  if (activeDirectoryHandle) {
    const rootApp = await activeDirectoryHandle.getDirectoryHandle('RT_Digital_Storage', {
      create: true,
    });
    const dirWarga = await rootApp.getDirectoryHandle('Data_Warga', { create: true });
    const dirKK = await rootApp.getDirectoryHandle('Kartu_Keluarga', { create: true });
    const dirFoto = await rootApp.getDirectoryHandle('Foto_KK', { create: true });
    const dirSurat = await rootApp.getDirectoryHandle('Arsip_Surat', { create: true });
    const dirBackup = await rootApp.getDirectoryHandle('Backup_Harian', { create: true });

    let filesWritten = 0;
    await writeTextFile(dirWarga, 'data_warga.json', JSON.stringify(db.residents, null, 2));
    filesWritten++;
    await writeTextFile(dirKK, 'kartu_keluarga.json', JSON.stringify(db.familyCards, null, 2));
    filesWritten++;
    await writeTextFile(dirSurat, 'arsip_surat.json', JSON.stringify(db.letters, null, 2));
    filesWritten++;
    await writeTextFile(dirBackup, `backup_rt_${today}.json`, JSON.stringify(db, null, 2));
    filesWritten++;

    // Save KK images as structured image files
    for (const [noKK, meta] of Object.entries(db.familyCards)) {
      if (meta.fotoKKDataUrl) {
        const blob = dataUrlToBlob(meta.fotoKKDataUrl);
        if (blob) {
          const ext = blob.type.includes('png') ? 'png' : 'jpg';
          const fh = await dirFoto.getFileHandle(`KK_${noKK}.${ext}`, { create: true });
          const w = await fh.createWritable();
          await w.write(blob);
          await w.close();
          filesWritten++;
        }
      }
    }

    return {
      ok: true,
      filesWritten,
      message: `${filesWritten} berkas tersimpan ke folder lokal perangkat (${activeDirectoryHandle.name}/RT_Digital_Storage).`,
    };
  }

  // Fallback: Download structured local backup file directly to device Downloads folder
  const fileName = `RT_Digital_Backup_${today}.json`;
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return {
    ok: true,
    filesWritten: 1,
    message: `Berkas cadangan terstruktur "${fileName}" telah disimpan ke perangkat Anda.`,
  };
}
