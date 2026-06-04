import type { BankId } from '../constants/theme';
import type { EffectConfig } from '../audio/effects/types';

export type { EffectConfig };

export interface PadConfig {
  bankId: BankId;
  padIndex: number;
  fileName: string | null;
  displayName: string | null;
  volume: number;
  loop: boolean;
  reverse: boolean;
  gate: boolean;
  pitchSemitones: number;
  filePath: string | null;
  trimStart: number | null;
  trimEnd: number | null;
}

export interface PlaybackInfo {
  currentTime: number;
  duration: number;
}

/** @deprecated Use `fxChain: EffectConfig[]` on `SamplerState` instead. Kept for migration reads. */
export interface MasterFxSettings {
  delayEnabled: boolean;
  delayTimeMs: number;
  delayFeedback: number;
  delayMix: number;
  reverbEnabled: boolean;
  reverbSize: number;
  reverbDecay: number;
  reverbMix: number;
}

export interface SamplerState {
  activeBank: BankId;
  pads: Record<string, PadConfig>;
  playingPads: Set<string>;
  padPlaybackInfo: Map<string, PlaybackInfo>;
  recordingState: RecordingState;
  selectedPadForSettings: string | null;
  mostRecentlyInteractedPad: string | null;
  fxChain: EffectConfig[];
}

export interface RecordingState {
  isRecording: boolean;
  isSelectingTarget: boolean;
  targetPadKey: string | null;
  startTime: number | null;
}

export type SamplerAction =
  | { type: 'SET_BANK'; bankId: BankId }
  | { type: 'SET_PAD_CONFIG'; padKey: string; config: Partial<PadConfig> }
  | { type: 'PAD_PLAY_START'; padKey: string }
  | { type: 'PAD_PLAY_STOP'; padKey: string }
  | { type: 'PAD_PLAYBACK_UPDATE'; padKey: string; currentTime: number; duration: number }
  | { type: 'START_RECORD_SELECT' }
  | { type: 'SELECT_RECORD_TARGET'; padKey: string }
  | { type: 'START_RECORDING' }
  | { type: 'STOP_RECORDING' }
  | { type: 'CANCEL_RECORDING' }
  | { type: 'CLEAR_PAD'; padKey: string }
  | { type: 'SELECT_PAD_SETTINGS'; padKey: string | null }
  | { type: 'SET_MOST_RECENTLY_INTERACTED_PAD'; padKey: string | null }
  | { type: 'LOAD_PADS'; pads: Record<string, PadConfig> }
  /** Replace the entire master FX chain (add/remove/reorder effects). */
  | { type: 'SET_FX_CHAIN'; configs: EffectConfig[] }
  /** Update params or enabled state of a single effect by id. */
  | { type: 'UPDATE_FX_EFFECT'; id: string; patch: Partial<Omit<EffectConfig, 'id' | 'type'>> }
  /** Load a persisted chain on startup. */
  | { type: 'LOAD_FX_CHAIN'; configs: EffectConfig[] };

export function padKey(bankId: string, padIndex: number): string {
  return `${bankId}-${padIndex}`;
}

/** @deprecated Used only for migration reads from old `penguin_master_fx` storage. */
export function defaultMasterFxSettings(): MasterFxSettings {
  return {
    delayEnabled: false,
    delayTimeMs: 375,
    delayFeedback: 0.35,
    delayMix: 0,
    reverbEnabled: false,
    reverbSize: 1.5,
    reverbDecay: 2,
    reverbMix: 0,
  };
}

export function defaultPadConfig(bankId: BankId, padIndex: number): PadConfig {
  return {
    bankId,
    padIndex,
    fileName: null,
    displayName: null,
    volume: 0.8,
    loop: false,
    reverse: false,
    gate: false,
    pitchSemitones: 0,
    filePath: null,
    trimStart: null,
    trimEnd: null,
  };
}

export function normalizePadConfig(config: Partial<PadConfig> & Pick<PadConfig, 'bankId' | 'padIndex'>): PadConfig {
  const defaults = defaultPadConfig(config.bankId, config.padIndex);
  // Filter out null/undefined values to ensure defaults are used
  const filtered: Partial<PadConfig> = {};
  for (const [key, value] of Object.entries(config)) {
    if (value != null) {
      filtered[key as keyof PadConfig] = value as any;
    }
  }
  return {
    ...defaults,
    ...filtered,
    pitchSemitones:
      typeof filtered.pitchSemitones === 'number' && Number.isFinite(filtered.pitchSemitones)
        ? Math.max(-12, Math.min(12, Math.round(filtered.pitchSemitones)))
        : defaults.pitchSemitones,
  };
}
