jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

jest.mock('../../audio/AudioEngine', () => ({
  audioEngine: {
    setMasterFxChain: jest.fn(),
  },
}));

import { samplerReducer } from '../SamplerContext';
import { defaultPadConfig, SamplerState } from '../types';
import type { EffectConfig } from '../../audio/effects/types';

function defaultFxChain(): EffectConfig[] {
  return [
    { id: 'master-delay', type: 'delay', enabled: false, params: { time: 375, feedback: 0.35, mix: 0 } },
    { id: 'master-reverb', type: 'reverb', enabled: false, params: { size: 1.5, decay: 2, mix: 0 } },
  ];
}

function baseState(overrides: Partial<SamplerState> = {}): SamplerState {
  return {
    activeBank: 'A',
    pads: { 'A-0': defaultPadConfig('A', 0) },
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
    ...overrides,
  };
}

describe('samplerReducer SET_BANK', () => {
  it('clears pad selection when switching to a different bank', () => {
    const state = baseState({
      mostRecentlyInteractedPad: 'A-0',
      selectedPadForSettings: 'A-0',
    });

    const next = samplerReducer(state, { type: 'SET_BANK', bankId: 'B' });

    expect(next.activeBank).toBe('B');
    expect(next.mostRecentlyInteractedPad).toBeNull();
    expect(next.selectedPadForSettings).toBeNull();
  });

  it('keeps pad selection when SET_BANK targets the active bank', () => {
    const state = baseState({
      mostRecentlyInteractedPad: 'A-0',
      selectedPadForSettings: 'A-0',
    });

    const next = samplerReducer(state, { type: 'SET_BANK', bankId: 'A' });

    expect(next).toBe(state);
    expect(next.mostRecentlyInteractedPad).toBe('A-0');
    expect(next.selectedPadForSettings).toBe('A-0');
  });
});

describe('samplerReducer SET_FX_CHAIN', () => {
  it('replaces the chain and normalizes configs', () => {
    const state = baseState();
    const newChain: EffectConfig[] = [
      { id: 'd1', type: 'delay', enabled: true, params: { time: 500, feedback: 0.4, mix: 0.5 } },
    ];

    const next = samplerReducer(state, { type: 'SET_FX_CHAIN', configs: newChain });

    expect(next.fxChain).toHaveLength(1);
    expect(next.fxChain[0].id).toBe('d1');
    expect(next.fxChain[0].params.time).toBe(500);
  });

  it('clamps out-of-range params', () => {
    const state = baseState();
    const newChain: EffectConfig[] = [
      { id: 'd1', type: 'delay', enabled: true, params: { time: 99999, feedback: 5, mix: 0.5 } },
    ];

    const next = samplerReducer(state, { type: 'SET_FX_CHAIN', configs: newChain });

    expect(next.fxChain[0].params.time).toBe(1000);
    expect(next.fxChain[0].params.feedback).toBe(0.85);
  });

  it('drops configs with unknown types', () => {
    const state = baseState();
    const newChain = [
      { id: 'd1', type: 'delay', enabled: true, params: { time: 300, feedback: 0.3, mix: 0.5 } },
      { id: 'x1', type: 'ghost', enabled: true, params: {} },
    ] as EffectConfig[];

    const next = samplerReducer(state, { type: 'SET_FX_CHAIN', configs: newChain });

    expect(next.fxChain).toHaveLength(1);
    expect(next.fxChain[0].id).toBe('d1');
  });
});

describe('samplerReducer UPDATE_FX_EFFECT', () => {
  it('toggles enabled state for a single effect', () => {
    const state = baseState();

    const next = samplerReducer(state, {
      type: 'UPDATE_FX_EFFECT',
      id: 'master-delay',
      patch: { enabled: true },
    });

    expect(next.fxChain.find((c) => c.id === 'master-delay')?.enabled).toBe(true);
    expect(next.fxChain.find((c) => c.id === 'master-reverb')?.enabled).toBe(false);
  });

  it('merges params without clobbering unrelated ones', () => {
    const state = baseState();

    const next = samplerReducer(state, {
      type: 'UPDATE_FX_EFFECT',
      id: 'master-delay',
      patch: { params: { mix: 0.5 } },
    });

    const delay = next.fxChain.find((c) => c.id === 'master-delay')!;
    expect(delay.params.mix).toBe(0.5);
    expect(delay.params.time).toBe(375);
    expect(delay.params.feedback).toBe(0.35);
  });

  it('is a no-op for an unknown id', () => {
    const state = baseState();
    const next = samplerReducer(state, {
      type: 'UPDATE_FX_EFFECT',
      id: 'nonexistent',
      patch: { enabled: true },
    });
    expect(next.fxChain).toEqual(state.fxChain);
  });
});
