jest.mock('../../createImpulseResponse', () => ({
  createImpulseResponse: jest.fn(() => ({ id: 'ir' })),
}));

import {
  EFFECT_TYPES,
  createEffectConfig,
  defaultParamsFor,
  normalizeEffectConfig,
  normalizeEffectConfigs,
  isKnownEffectType,
  createEffect,
} from '../registry';
import type { EffectConfig } from '../types';
import { createMockContext } from './mockAudioContext';

describe('effect registry', () => {
  it('exposes the registered effect types', () => {
    expect(EFFECT_TYPES).toEqual(expect.arrayContaining(['delay', 'reverb']));
  });

  it('reports known vs unknown types', () => {
    expect(isKnownEffectType('delay')).toBe(true);
    expect(isKnownEffectType('bogus')).toBe(false);
  });

  it('builds default params from the descriptor', () => {
    expect(defaultParamsFor('delay')).toEqual({ time: 375, feedback: 0.35, mix: 0 });
    expect(defaultParamsFor('reverb')).toEqual({ size: 1.5, decay: 2, mix: 0 });
  });

  it('creates a fully-defaulted, enabled config with a unique id', () => {
    const a = createEffectConfig('delay');
    const b = createEffectConfig('delay');
    expect(a.type).toBe('delay');
    expect(a.enabled).toBe(true);
    expect(a.params).toEqual({ time: 375, feedback: 0.35, mix: 0 });
    expect(a.id).not.toEqual(b.id);
  });

  it('throws when creating an unknown effect', () => {
    const ctx = createMockContext();
    expect(() => createEffect(ctx as never, 'nope' as never)).toThrow();
  });

  describe('normalizeEffectConfig', () => {
    it('clamps out-of-range params and fills missing with defaults', () => {
      const raw: EffectConfig = {
        id: 'x',
        type: 'delay',
        enabled: true,
        params: { time: 99999, feedback: 5 },
      };
      const normalized = normalizeEffectConfig(raw)!;
      expect(normalized.params.time).toBe(1000);
      expect(normalized.params.feedback).toBe(0.85);
      expect(normalized.params.mix).toBe(0); // filled from default
    });

    it('returns null for unknown effect types', () => {
      const raw = { id: 'x', type: 'ghost', enabled: true, params: {} } as unknown as EffectConfig;
      expect(normalizeEffectConfig(raw)).toBeNull();
    });

    it('coerces non-finite params to defaults', () => {
      const raw: EffectConfig = {
        id: 'x',
        type: 'reverb',
        enabled: true,
        params: { size: NaN, decay: Infinity, mix: 0.5 },
      };
      const normalized = normalizeEffectConfig(raw)!;
      expect(normalized.params.size).toBe(1.5);
      expect(normalized.params.decay).toBe(2);
      expect(normalized.params.mix).toBe(0.5);
    });
  });

  describe('normalizeEffectConfigs', () => {
    it('drops unknown entries and normalizes the rest', () => {
      const result = normalizeEffectConfigs([
        { id: 'a', type: 'delay', enabled: true, params: {} },
        { id: 'b', type: 'ghost', enabled: true, params: {} } as unknown as EffectConfig,
      ]);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('a');
    });

    it('returns [] for non-array input', () => {
      expect(normalizeEffectConfigs(null)).toEqual([]);
      expect(normalizeEffectConfigs(undefined)).toEqual([]);
    });
  });
});
