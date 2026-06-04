jest.mock('../../createImpulseResponse', () => ({
  createImpulseResponse: jest.fn(() => ({ id: 'ir' })),
}));

import { EffectChain } from '../EffectChain';
import type { EffectConfig } from '../types';
import { createMockContext, isConnected, type MockAudioContext } from './mockAudioContext';

function delay(id: string, mix = 0.5): EffectConfig {
  return { id, type: 'delay', enabled: true, params: { time: 300, feedback: 0.3, mix } };
}
function reverb(id: string, mix = 0.3): EffectConfig {
  return { id, type: 'reverb', enabled: true, params: { size: 1.5, decay: 2, mix } };
}

describe('EffectChain', () => {
  let ctx: MockAudioContext;

  beforeEach(() => {
    ctx = createMockContext();
  });

  it('passes through input to output when empty', () => {
    const chain = new EffectChain(ctx as never);
    expect(isConnected(chain.input, chain.output)).toBe(true);
  });

  it('wires input -> effect -> output for a single effect', () => {
    const chain = new EffectChain(ctx as never);
    chain.setConfigs([delay('d1')]);
    // input no longer connects straight to output
    expect(isConnected(chain.input, chain.output)).toBe(false);
    const configs = chain.getConfigs();
    expect(configs).toHaveLength(1);
    expect(configs[0].id).toBe('d1');
  });

  it('wires effects in series in order', () => {
    const chain = new EffectChain(ctx as never);
    chain.setConfigs([delay('d1'), reverb('r1')]);
    expect(chain.getConfigs().map((c) => c.id)).toEqual(['d1', 'r1']);
    // two effect instances created
    expect(ctx.createDelay).toHaveBeenCalledTimes(1);
    expect(ctx.createConvolver).toHaveBeenCalledTimes(1);
  });

  it('reuses effect instances on param-only updates (no rebuild)', () => {
    const chain = new EffectChain(ctx as never);
    chain.setConfigs([delay('d1', 0.5)]);
    chain.setConfigs([delay('d1', 0.8)]);
    // still only one delay node created
    expect(ctx.createDelay).toHaveBeenCalledTimes(1);
    expect(ctx.delays[0].delayTime!.value).toBeCloseTo(0.3);
  });

  it('creates a new instance when the id changes', () => {
    const chain = new EffectChain(ctx as never);
    chain.setConfigs([delay('d1')]);
    chain.setConfigs([delay('d2')]);
    expect(ctx.createDelay).toHaveBeenCalledTimes(2);
    expect(chain.getConfigs().map((c) => c.id)).toEqual(['d2']);
  });

  it('disposes effects removed from the chain', () => {
    const chain = new EffectChain(ctx as never);
    chain.setConfigs([delay('d1'), reverb('r1')]);
    chain.setConfigs([delay('d1')]);
    expect(chain.getConfigs().map((c) => c.id)).toEqual(['d1']);
    // reverb convolver was disconnected on removal
    expect(ctx.convolvers[0].disconnect).toHaveBeenCalled();
  });

  it('returns to passthrough when all effects are removed', () => {
    const chain = new EffectChain(ctx as never);
    chain.setConfigs([delay('d1')]);
    chain.setConfigs([]);
    expect(isConnected(chain.input, chain.output)).toBe(true);
    expect(chain.getConfigs()).toHaveLength(0);
  });
});
