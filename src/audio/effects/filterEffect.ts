import type { AudioContext, BiquadFilterNode } from 'react-native-audio-api';
import { BaseEffect } from './BaseEffect';
import type { EffectConfig, EffectDescriptor, EffectType } from './types';
import { clamp } from './types';

function formatFreq(hz: number): string {
  if (hz >= 1000) {
    return `${(hz / 1000).toFixed(1)}kHz`;
  }
  return `${Math.round(hz)}Hz`;
}

/** Lowpass filter with resonance and dry/wet mix. Params: freq (Hz), res (Q), mix. */
export class FilterEffect extends BaseEffect {
  readonly type: EffectType = 'filter';
  private readonly filterNode: BiquadFilterNode;

  constructor(ctx: AudioContext) {
    super(ctx);
    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';

    this.input.connect(this.filterNode);
    this.connectWet(this.filterNode);
  }

  applyConfig(config: EffectConfig): void {
    const now = this.ctx.currentTime;
    const mix = clamp(config.params.mix ?? 0, 0, 1);
    const active = config.enabled && mix > 0;

    this.setMix(active ? mix : 0);

    const freq = clamp(config.params.freq ?? 20000, 20, 20000);
    this.filterNode.frequency.setValueAtTime(freq, now);

    const res = clamp(config.params.res ?? 1, 0.5, 15);
    this.filterNode.Q.setValueAtTime(res, now);
  }

  dispose(): void {
    try {
      this.filterNode.disconnect?.();
    } catch {
      /* noop */
    }
    super.dispose();
  }
}

export const filterDescriptor: EffectDescriptor = {
  type: 'filter',
  label: 'Filter',
  shortLabel: 'FLT',
  params: [
    {
      id: 'freq',
      label: 'FREQ',
      min: 20,
      max: 20000,
      defaultValue: 20000,
      step: 1,
      format: formatFreq,
    },
    {
      id: 'res',
      label: 'RES',
      min: 0.5,
      max: 15,
      defaultValue: 1,
      format: (v) => v.toFixed(1),
    },
    {
      id: 'mix',
      label: 'MIX',
      min: 0,
      max: 1,
      defaultValue: 0,
      format: (v) => `${Math.round(v * 100)}%`,
    },
  ],
  create: (ctx) => new FilterEffect(ctx),
};
