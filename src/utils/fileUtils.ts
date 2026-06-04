import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { PadConfig } from '../store/types';
import { blobToWavBlob } from './wavEncode';

const SAMPLES_DIR = Platform.OS === 'web' ? 'samples/' : `${FileSystem.documentDirectory}samples/`;

// Web storage for audio blobs (in-memory session cache + IndexedDB persistence)
const webAudioCache = new Map<string, Blob>();

import { migrateWebSampleDb, WEB_DB_NAME, WEB_STORE_NAME } from './webSampleDbMigration';

function webSampleStorageKey(bankId: string, padIndex: number): string {
  return `${bankId}_${padIndex}`;
}

async function openWebSampleDB(): Promise<IDBDatabase> {
  await migrateWebSampleDb();
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(WEB_DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(WEB_STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export function getWebSampleFilePath(bankId: string, padIndex: number): string {
  return `web-sample://${bankId}/${padIndex}`;
}

export function isWebStoredSamplePath(filePath: string): boolean {
  return filePath.startsWith('web-sample://') || filePath.startsWith('blob:');
}

export function parsePadKey(padKey: string): { bankId: string; padIndex: number } {
  const lastDash = padKey.lastIndexOf('-');
  return {
    bankId: padKey.slice(0, lastDash),
    padIndex: parseInt(padKey.slice(lastDash + 1), 10),
  };
}

export async function saveWebSampleBlob(
  bankId: string,
  padIndex: number,
  blob: Blob
): Promise<void> {
  if (Platform.OS !== 'web') return;

  const db = await openWebSampleDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WEB_STORE_NAME, 'readwrite');
    tx.objectStore(WEB_STORE_NAME).put(blob, webSampleStorageKey(bankId, padIndex));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadWebSampleBlob(
  bankId: string,
  padIndex: number
): Promise<Blob | null> {
  if (Platform.OS !== 'web') return null;

  const cached = webAudioCache.get(getSamplePath(bankId, padIndex, 'wav'));
  if (cached) return cached;

  try {
    const db = await openWebSampleDB();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(WEB_STORE_NAME, 'readonly');
      const request = tx.objectStore(WEB_STORE_NAME).get(webSampleStorageKey(bankId, padIndex));
      request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

export async function deleteWebSampleBlob(
  bankId: string,
  padIndex: number
): Promise<void> {
  if (Platform.OS !== 'web') return;

  try {
    const db = await openWebSampleDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WEB_STORE_NAME, 'readwrite');
      tx.objectStore(WEB_STORE_NAME).delete(webSampleStorageKey(bankId, padIndex));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore delete failures
  }
}

export async function ensureSamplesDir(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  const info = await FileSystem.getInfoAsync(SAMPLES_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(SAMPLES_DIR, { intermediates: true });
  }
}

export function getSamplePath(bankId: string, padIndex: number, ext: string): string {
  return `${SAMPLES_DIR}${bankId}_${padIndex}.${ext}`;
}

export async function copySampleToStorage(
  sourceUri: string,
  bankId: string,
  padIndex: number
): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      const response = await fetch(sourceUri);
      const blob = await response.blob();
      const destPath = getSamplePath(bankId, padIndex, 'wav');
      webAudioCache.set(destPath, blob);
      await saveWebSampleBlob(bankId, padIndex, blob);
      return getWebSampleFilePath(bankId, padIndex);
    } catch (err) {
      throw err;
    }
  }

  await ensureSamplesDir();
  const ext = sourceUri.split('.').pop() || 'wav';
  const destPath = getSamplePath(bankId, padIndex, ext);

  const existing = await FileSystem.getInfoAsync(destPath);
  if (existing.exists) {
    await FileSystem.deleteAsync(destPath);
  }

  try {
    await FileSystem.copyAsync({ from: sourceUri, to: destPath });
    return destPath;
  } catch (err) {
    throw err;
  }
}

export async function deleteSampleFile(
  filePath: string,
  bankId?: string,
  padIndex?: number
): Promise<void> {
  if (Platform.OS === 'web') {
    if (bankId !== undefined && padIndex !== undefined) {
      webAudioCache.delete(getSamplePath(bankId, padIndex, 'wav'));
      await deleteWebSampleBlob(bankId, padIndex);
    }
    try {
      if (filePath.startsWith('blob:')) {
        URL.revokeObjectURL(filePath);
      }
    } catch {
      // Ignore errors
    }
    return;
  }
  const info = await FileSystem.getInfoAsync(filePath);
  if (info.exists) {
    await FileSystem.deleteAsync(filePath);
  }
}

export function getFileNameFromUri(uri: string): string {
  const parts = uri.split('/');
  const fileName = parts[parts.length - 1];
  return decodeURIComponent(fileName);
}

export function truncateName(name: string, maxLen: number = 10): string {
  if (name.length <= maxLen) return name;
  const ext = name.includes('.') ? name.split('.').pop() : '';
  const base = name.replace(`.${ext}`, '');
  const truncated = base.substring(0, maxLen - 3);
  return `${truncated}...`;
}

function getExtensionFromSources(
  fileName: string | null,
  filePath: string | null
): string {
  if (fileName) {
    const match = fileName.match(/\.([^.]+)$/);
    if (match) return match[1].toLowerCase();
  }
  if (filePath) {
    const parts = filePath.split('.');
    if (parts.length > 1) {
      return parts[parts.length - 1].toLowerCase();
    }
  }
  return 'wav';
}

export function buildExportFileName(
  config: Pick<PadConfig, 'displayName' | 'fileName' | 'bankId' | 'padIndex'> & {
    filePath?: string | null;
  }
): string {
  const ext = getExtensionFromSources(config.fileName, config.filePath ?? null);
  const baseName =
    config.displayName ||
    (config.fileName ? config.fileName.replace(/\.[^.]+$/, '') : null) ||
    `${config.bankId}-${config.padIndex + 1}`;
  return `${baseName}.${ext}`;
}

export function getAudioMimeType(ext: string): string {
  const normalized = ext.toLowerCase().replace(/^\./, '');
  const mimeTypes: Record<string, string> = {
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    ogg: 'audio/ogg',
    flac: 'audio/flac',
    aiff: 'audio/aiff',
    caf: 'audio/x-caf',
  };
  return mimeTypes[normalized] ?? 'audio/*';
}

export function extensionFromMimeType(mimeType: string): string | null {
  const normalized = mimeType.split(';')[0].trim().toLowerCase();
  const map: Record<string, string> = {
    'audio/wav': 'wav',
    'audio/wave': 'wav',
    'audio/x-wav': 'wav',
    'audio/webm': 'webm',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/aac': 'aac',
    'audio/ogg': 'ogg',
    'audio/flac': 'flac',
  };
  return map[normalized] ?? null;
}

async function exportPadSampleWeb(config: PadConfig, fileName: string): Promise<void> {
  const blob = await loadWebSampleBlob(config.bankId, config.padIndex);
  if (!blob) {
    throw new Error('Sample not found');
  }

  const wavBlob = await blobToWavBlob(blob);
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const wavFileName = `${baseName}.wav`;

  const url = URL.createObjectURL(wavBlob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = wavFileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function exportPadSampleNative(config: PadConfig, fileName: string): Promise<void> {
  const filePath = config.filePath!;
  const fileInfo = await FileSystem.getInfoAsync(filePath);
  if (!fileInfo.exists) {
    throw new Error('Sample file not found');
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Sharing is not available on this device');
  }

  const ext = getExtensionFromSources(config.fileName, filePath);
  await Sharing.shareAsync(filePath, {
    mimeType: getAudioMimeType(ext),
    dialogTitle: `Export ${fileName}`,
  });
}

export async function exportPadSample(config: PadConfig): Promise<void> {
  if (!config.filePath) {
    throw new Error('No sample loaded on this pad');
  }

  const fileName = buildExportFileName(config);

  if (Platform.OS === 'web') {
    await exportPadSampleWeb(config, fileName);
    return;
  }

  await exportPadSampleNative(config, fileName);
}
