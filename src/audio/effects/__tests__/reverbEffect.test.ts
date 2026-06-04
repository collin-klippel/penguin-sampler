jest.mock('../../createImpulseResponse', () => ({
  createImpulseResponse: jest.fn((_ctx: unknown, size: number, decay: number) => ({
    id: 'ir',
    size,
    decay,
  })),
}));

import { createImpulseResponse } from '../../createImpulseResponse';
import { ReverbEffect } from '../reverbEffect';
import type { EffectConfig } from '../types';
import { createMockContext, type MockAudioContext } from './mockAudioContext';

const mockedIr = createImpulseResponse as unknown as jest.Mock;

function config(overrides: Partial<EffectConfig> = {}): EffectConfig {
  return {
    id: 'r1',
    type: 'reverb',
    enabled: false,
    params: { size: 1.5, decay: 2, mix: 0 },
    ...overrides,
  };
}

describe('ReverbEffect', () => {
  let ctx: MockAudioContext;

  beforeEach(() => {
    mockedIr.mockClear();
    ctx = createMockContext();
  });

  it('generates and assigns an impulse response when active', () => {
    const effect = new ReverbEffect(ctx as never);
    effect.applyConfig(config({ enabled: true, params: { size: 2, decay: 2.5, mix: 0.3 } }));
    expect(mockedIr).toHaveBeenCalledWith(ctx, 2, 2.5);
    expect(ctx.convolvers[0].buffer).toEqual({ id: 'ir', size: 2, decay: 2.5 });
  });

  it('caches the IR and does not rebuild when size/decay are unchanged', () => {
    const effect = new ReverbEffect(ctx as never);
    const active = config({ enabled: true, params: { size: 2, decay: 2.5, mix: 0.3 } });
    effect.applyConfig(active);
    effect.applyConfig({ ...active, params: { ...active.params, mix: 0.6 } });
    expect(mockedIr).toHaveBeenCalledTimes(1);
  });

  it('rebuilds the IR when size changes', () => {
    const effect = new ReverbEffect(ctx as never);
    effect.applyConfig(config({ enabled: true, params: { size: 2, decay: 2.5, mix: 0.3 } }));
    effect.applyConfig(config({ enabled: true, params: { size: 1, decay: 2.5, mix: 0.3 } }));
    expect(mockedIr).toHaveBeenCalledTimes(2);
  });

  it('clears the convolver buffer and is fully dry when disabled', () => {
    const effect = new ReverbEffect(ctx as never);
    effect.applyConfig(config({ enabled: false, params: { size: 2, decay: 2.5, mix: 0.5 } }));
    expect(ctx.convolvers[0].buffer).toBeNull();
    const values = ctx.gains.map((g) => g.gain!.value);
    expect(values).toContain(1); // dry
    expect(values).toContain(0); // wet
  });
});
