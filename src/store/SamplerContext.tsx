import React, { createContext, useContext, useReducer, useCallback, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SamplerState,
  SamplerAction,
  PadConfig,
  padKey,
  defaultPadConfig,
  normalizePadConfig,
  defaultMasterFxSettings,
  type MasterFxSettings,
} from './types';
import { BANK_IDS, PADS_PER_BANK } from '../constants/theme';
import { STORAGE_KEY, FX_STORAGE_KEY, FX_CHAIN_STORAGE_KEY, migratePadConfigsStorage } from '../constants/storage';
import { audioEngine } from '../audio/AudioEngine';
import {
  normalizeEffectConfigs,
  masterFxSettingsToConfigs,
  createEffectConfig,
} from '../audio/effects';

function buildInitialPads(): Record<string, PadConfig> {
  const pads: Record<string, PadConfig> = {};
  for (const bankId of BANK_IDS) {
    for (let i = 0; i < PADS_PER_BANK; i++) {
      pads[padKey(bankId, i)] = defaultPadConfig(bankId, i);
    }
  }
  return pads;
}

function defaultFxChain() {
  return [
    createEffectConfig('delay', 'master-delay'),
    createEffectConfig('reverb', 'master-reverb'),
  ];
}

const initialState: SamplerState = {
  activeBank: 'A',
  pads: buildInitialPads(),
  playingPads: new Set(),
  padPlaybackInfo: new Map(),
  recordingState: {
    isRecording: false,
    isSelectingTarget: false,
    targetPadKey: null,
    startTime: null,
  },
  selectedPadForSettings: null,
  mostRecentlyInteractedPad: null,
  fxChain: defaultFxChain(),
};

export function samplerReducer(state: SamplerState, action: SamplerAction): SamplerState {
  switch (action.type) {
    case 'SET_BANK': {
      if (action.bankId === state.activeBank) return state;
      return {
        ...state,
        activeBank: action.bankId,
        mostRecentlyInteractedPad: null,
        selectedPadForSettings: null,
      };
    }

    case 'SET_PAD_CONFIG': {
      const existing = state.pads[action.padKey] || defaultPadConfig('A', 0);
      return {
        ...state,
        pads: {
          ...state.pads,
          [action.padKey]: { ...existing, ...action.config },
        },
      };
    }

    case 'PAD_PLAY_START': {
      const next = new Set(state.playingPads);
      next.add(action.padKey);
      return { ...state, playingPads: next };
    }

    case 'PAD_PLAY_STOP': {
      const next = new Set(state.playingPads);
      next.delete(action.padKey);
      const nextPlaybackInfo = new Map(state.padPlaybackInfo);
      nextPlaybackInfo.delete(action.padKey);
      return { ...state, playingPads: next, padPlaybackInfo: nextPlaybackInfo };
    }

    case 'PAD_PLAYBACK_UPDATE': {
      const nextPlaybackInfo = new Map(state.padPlaybackInfo);
      nextPlaybackInfo.set(action.padKey, {
        currentTime: action.currentTime,
        duration: action.duration,
      });
      return { ...state, padPlaybackInfo: nextPlaybackInfo };
    }

    case 'START_RECORD_SELECT':
      return {
        ...state,
        recordingState: {
          isRecording: false,
          isSelectingTarget: true,
          targetPadKey: null,
          startTime: null,
        },
      };

    case 'SELECT_RECORD_TARGET':
      return {
        ...state,
        recordingState: {
          ...state.recordingState,
          isSelectingTarget: false,
          targetPadKey: action.padKey,
        },
      };

    case 'START_RECORDING':
      return {
        ...state,
        recordingState: {
          ...state.recordingState,
          isRecording: true,
          startTime: Date.now(),
        },
      };

    case 'STOP_RECORDING':
    case 'CANCEL_RECORDING':
      return {
        ...state,
        recordingState: {
          isRecording: false,
          isSelectingTarget: false,
          targetPadKey: null,
          startTime: null,
        },
      };

    case 'CLEAR_PAD': {
      const pad = state.pads[action.padKey];
      if (!pad) return state;
      return {
        ...state,
        pads: {
          ...state.pads,
          [action.padKey]: defaultPadConfig(pad.bankId, pad.padIndex),
        },
      };
    }

    case 'SELECT_PAD_SETTINGS':
      return { ...state, selectedPadForSettings: action.padKey };

    case 'SET_MOST_RECENTLY_INTERACTED_PAD':
      return { ...state, mostRecentlyInteractedPad: action.padKey };

    case 'LOAD_PADS':
      return { ...state, pads: { ...state.pads, ...action.pads } };

    case 'SET_FX_CHAIN':
      return { ...state, fxChain: normalizeEffectConfigs(action.configs) };

    case 'UPDATE_FX_EFFECT': {
      const fxChain = state.fxChain.map((cfg) => {
        if (cfg.id !== action.id) return cfg;
        const patched = { ...cfg, ...action.patch };
        if (action.patch.params) {
          patched.params = { ...cfg.params, ...action.patch.params };
        }
        return patched;
      });
      return { ...state, fxChain: normalizeEffectConfigs(fxChain) };
    }

    case 'LOAD_FX_CHAIN':
      return { ...state, fxChain: normalizeEffectConfigs(action.configs) };

    default:
      return state;
  }
}

interface SamplerContextValue {
  state: SamplerState;
  dispatch: React.Dispatch<SamplerAction>;
  savePads: () => Promise<void>;
}

const SamplerContext = createContext<SamplerContextValue | null>(null);

export function SamplerProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(samplerReducer, initialState);

  useEffect(() => {
    (async () => {
      try {
        await migratePadConfigsStorage();
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as Record<string, Partial<PadConfig> & Pick<PadConfig, 'bankId' | 'padIndex'>>;
          const normalized: Record<string, PadConfig> = {};
          for (const [key, pad] of Object.entries(parsed)) {
            normalized[key] = normalizePadConfig(pad);
          }
          dispatch({ type: 'LOAD_PADS', pads: normalized });
        }
      } catch {
        // First launch or corrupt data — use defaults
      }

      try {
        // Try new chain format first.
        const storedChain = await AsyncStorage.getItem(FX_CHAIN_STORAGE_KEY);
        if (storedChain) {
          const parsed = JSON.parse(storedChain) as unknown[];
          dispatch({ type: 'LOAD_FX_CHAIN', configs: parsed as never });
        } else {
          // Fall back to legacy flat FX settings and convert.
          const storedFx = await AsyncStorage.getItem(FX_STORAGE_KEY);
          if (storedFx) {
            const parsed = JSON.parse(storedFx) as Partial<MasterFxSettings>;
            const migrated = masterFxSettingsToConfigs({
              ...defaultMasterFxSettings(),
              ...parsed,
            });
            dispatch({ type: 'LOAD_FX_CHAIN', configs: migrated });
          }
        }
      } catch {
        // Use default FX chain
      }
    })();
  }, []);

  useEffect(() => {
    audioEngine.setMasterFxChain(state.fxChain);
  }, [state.fxChain]);

  const savePads = useCallback(async () => {
    try {
      const serializablePads: Record<string, PadConfig> = {};
      for (const [key, pad] of Object.entries(state.pads)) {
        if (pad.fileName) {
          serializablePads[key] = pad;
        }
      }
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(serializablePads));
    } catch {
      // Storage write failed — non-critical
    }
  }, [state.pads]);

  const saveFxChain = useCallback(async () => {
    try {
      await AsyncStorage.setItem(FX_CHAIN_STORAGE_KEY, JSON.stringify(state.fxChain));
    } catch {
      // Storage write failed — non-critical
    }
  }, [state.fxChain]);

  useEffect(() => {
    saveFxChain();
  }, [saveFxChain]);

  return (
    <SamplerContext.Provider value={{ state, dispatch, savePads }}>
      {children}
    </SamplerContext.Provider>
  );
}

export function useSampler(): SamplerContextValue {
  const ctx = useContext(SamplerContext);
  if (!ctx) throw new Error('useSampler must be used within SamplerProvider');
  return ctx;
}
