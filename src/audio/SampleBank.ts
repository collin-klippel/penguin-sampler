import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { audioEngine } from './AudioEngine';
import { padKey, normalizePadConfig } from '../store/types';
import type { PadConfig } from '../store/types';
import type { BankId } from '../constants/theme';
import { PADS_PER_BANK, BANK_IDS } from '../constants/theme';
import {
  copySampleToStorage,
  getFileNameFromUri,
  deleteSampleFile,
  extensionFromMimeType,
} from '../utils/fileUtils';
import { STORAGE_KEY } from '../constants/storage';

export async function loadBankSamples(bankId: BankId): Promise<void> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  const pads: Record<string, PadConfig> = stored ? normalizeStoredPads(JSON.parse(stored)) : {};

  await audioEngine.ensureResumed();

  const loadPromises: Promise<void>[] = [];

  for (let i = 0; i < PADS_PER_BANK; i++) {
    const key = padKey(bankId, i);
    const config = pads[key];

    if (config?.filePath) {
      try {
        // On web, we can't check file existence, just try to load
        if (Platform.OS === 'web') {
          loadPromises.push(
            audioEngine.loadSample(key, config.filePath).then(() => {
              audioEngine.setVolume(key, config.volume);
              audioEngine.setLoop(key, config.loop);
              audioEngine.setReverse(key, config.reverse);
              audioEngine.setPitchSemitones(key, config.pitchSemitones ?? 0);
              audioEngine.setTrimPoints(key, config.trimStart ?? null, config.trimEnd ?? null);
            }).catch(err => {
              console.warn(`Failed to load sample for ${key}:`, err);
            })
          );
        } else {
          const fileInfo = await FileSystem.getInfoAsync(config.filePath);
          if (fileInfo.exists) {
            loadPromises.push(
              audioEngine.loadSample(key, config.filePath).then(() => {
                audioEngine.setVolume(key, config.volume);
                audioEngine.setLoop(key, config.loop);
                audioEngine.setReverse(key, config.reverse);
                audioEngine.setPitchSemitones(key, config.pitchSemitones ?? 0);
                audioEngine.setTrimPoints(key, config.trimStart ?? null, config.trimEnd ?? null);
              }).catch(err => {
                console.warn(`Failed to load sample for ${key}:`, err);
              })
            );
          }
        }
      } catch (err) {
        console.warn(`Error checking sample for ${key}:`, err);
      }
    }
  }

  await Promise.all(loadPromises);
}

export async function assignSampleToPad(
  sourceUri: string,
  bankId: BankId,
  padIndex: number
): Promise<PadConfig> {
  const key = padKey(bankId, padIndex);
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  const existingPads: Record<string, PadConfig> = stored ? normalizeStoredPads(JSON.parse(stored)) : {};
  const existing = existingPads[key];

  if (existing?.filePath) {
    await deleteSampleFile(existing.filePath, bankId, padIndex);
    audioEngine.unloadPad(key);
  }

  const filePath = await copySampleToStorage(sourceUri, bankId, padIndex);
  let fileName = getFileNameFromUri(sourceUri);
  if (Platform.OS === 'web' && sourceUri.startsWith('blob:')) {
    try {
      const response = await fetch(sourceUri);
      const blob = await response.blob();
      const ext = extensionFromMimeType(blob.type) ?? 'webm';
      if (!fileName.includes('.')) {
        fileName = `recording.${ext}`;
      }
    } catch {
      if (!fileName.includes('.')) {
        fileName = 'recording.webm';
      }
    }
  }
  const displayName = fileName.replace(/\.[^.]+$/, '');

  const config: PadConfig = {
    bankId,
    padIndex,
    fileName,
    displayName,
    volume: 0.8,
    loop: false,
    reverse: false,
    gate: false,
    pitchSemitones: 0,
    filePath,
    trimStart: null,
    trimEnd: null,
  };

  await audioEngine.ensureResumed();
  await audioEngine.loadSample(key, filePath);
  audioEngine.setVolume(key, config.volume);

  await savePadConfig(key, config);
  return config;
}

export async function clearPadSample(
  bankId: BankId,
  padIndex: number
): Promise<void> {
  const key = padKey(bankId, padIndex);

  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  const pads: Record<string, PadConfig> = stored ? normalizeStoredPads(JSON.parse(stored)) : {};
  const existing = pads[key];

  if (existing?.filePath) {
    await deleteSampleFile(existing.filePath, bankId, padIndex);
  }

  audioEngine.unloadPad(key);

  delete pads[key];
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pads));
}

async function savePadConfig(key: string, config: PadConfig): Promise<void> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  const pads: Record<string, PadConfig> = stored ? normalizeStoredPads(JSON.parse(stored)) : {};
  pads[key] = config;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pads));
}

export async function updatePadConfig(
  key: string,
  updates: Partial<PadConfig>
): Promise<void> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  const pads: Record<string, PadConfig> = stored ? normalizeStoredPads(JSON.parse(stored)) : {};
  const existing = pads[key];
  if (!existing) return;

  pads[key] = { ...existing, ...updates };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pads));

  if (updates.volume !== undefined) {
    audioEngine.setVolume(key, updates.volume);
  }
  if (updates.loop !== undefined) {
    audioEngine.setLoop(key, updates.loop);
  }
  if (updates.reverse !== undefined) {
    audioEngine.setReverse(key, updates.reverse);
  }
  if (updates.pitchSemitones !== undefined) {
    audioEngine.setPitchSemitones(key, updates.pitchSemitones);
  }
  if (updates.trimStart !== undefined || updates.trimEnd !== undefined) {
    const updated = pads[key];
    audioEngine.setTrimPoints(key, updated.trimStart ?? null, updated.trimEnd ?? null);
  }
}

export async function getAllPadConfigs(): Promise<Record<string, PadConfig>> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  return stored ? normalizeStoredPads(JSON.parse(stored)) : {};
}

function normalizeStoredPads(raw: Record<string, Partial<PadConfig> & Pick<PadConfig, 'bankId' | 'padIndex'>>): Record<string, PadConfig> {
  const result: Record<string, PadConfig> = {};
  for (const [key, pad] of Object.entries(raw)) {
    result[key] = normalizePadConfig(pad);
  }
  return result;
}

export function getBankPopulation(): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const bankId of BANK_IDS) {
    result[bankId] = false;
  }
  return result;
}
