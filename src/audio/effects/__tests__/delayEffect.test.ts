import { DelayEffect, MAX_DELAY_SECONDS } from '../delayEffect';
import type { EffectConfig } from '../types';
import { createMockContext, isConnected, type MockAudioContext } from './mockAudioContext';

function config(overrides: Partial<EffectConfig> = {}): EffectConfig {
  return {
    id: 'd1',
    type: 'delay',
    enabled: false,
    params: { time: 375, feedback: 0.35, mix: 0 },
    ...overrides,
  };
}

describe('DelayEffect', () => {
  let ctx: MockAudioContext;

  beforeEach(() => {
    ctx = createMockContext();
  });

  it('creates a delay line with the max delay time and wires feedback', () => {
    const effect = new DelayEffect(ctx as never);
    expect(ctx.createDelay).toHaveBeenCalledWith(MAX_DELAY_SECONDS);
    const delay = ctx.delays[0];
    // Feedback loop: delay -> feedback gain -> delay (bidirectional connection)
    const feedbackGain = ctx.gains.find((g) => isConnected(delay, g) && isConnected(g, delay));
    expect(feedbackGain).toBeDefined();
    // Effect exposes input/output
    expect(effect.input).toBeDefined();
    expect(effect.output).toBeDefined();
  });

  it('routes fully dry (bypass) when disabled', () => {
    const effect = new DelayEffect(ctx as never);
    effect.applyConfig(config({ enabled: false, params: { time: 375, feedback: 0.5, mix: 0.5 } }));
    // dry is the first gain connected from input to output
    // Assert via param values: dry = 1, wet = 0, feedback = 0
    const wetOrDry = ctx.gains.map((g) => g.gain!.value);
    expect(wetOrDry).toContain(1); // dry
    expect(wetOrDry).toContain(0); // wet + feedback
  });

  it('applies mix, time, and feedback when active', () => {
    const effect = new DelayEffect(ctx as never);
    effect.applyConfig(
      config({ enabled: true, params: { time: 500, feedback: 0.4, mix: 0.5 } }),
    );
    expect(ctx.delays[0].delayTime!.value).toBeCloseTo(0.5);
    const values = ctx.gains.map((g) => g.gain!.value);
    expect(values).toContain(0.5); // wet (and dry = 0.5)
    expect(values).toContain(0.4); // feedback
  });

  it('caps feedback at 0.85', () => {
    const effect = new DelayEffect(ctx as never);
    effect.applyConfig(
      config({ enabled: true, params: { time: 300, feedback: 0.99, mix: 0.5 } }),
    );
    const values = ctx.gains.map((g) => g.gain!.value);
    expect(values).toContain(0.85);
  });

  it('treats enabled + zero mix as inactive (no feedback runaway)', () => {
    const effect = new DelayEffect(ctx as never);
    effect.applyConfig(
      config({ enabled: true, params: { time: 300, feedback: 0.8, mix: 0 } }),
    );
    const values = ctx.gains.map((g) => g.gain!.value);
    // feedback forced to 0 when inactive
    const nonDryWet = values.filter((v) => v !== 1);
    expect(nonDryWet.every((v) => v === 0)).toBe(true);
  });
});
