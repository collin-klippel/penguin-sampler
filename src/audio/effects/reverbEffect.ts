import type { AudioContext, ConvolverNode, AudioBuffer } from 'react-native-audio-api';
import { BaseEffect } from './BaseEffect';
import { createImpulseResponse } from '../createImpulseResponse';
import type { EffectConfig, EffectDescriptor, EffectType } from './types';
import { clamp } from './types';

const MIN_SIZE = 0.3;
const MAX_SIZE = 3;
const MIN_DECAY = 1;
const MAX_DECAY = 4;

/**
 * Convolution reverb with dry/wet mix. Params: size (s), decay, mix.
 *
 * Unlike the previous implementation, the impulse response is cached and only
 * regenerated when `size` or `decay` actually change — building an IR allocates
 * a full stereo buffer, so this avoids churn on every mix tweak.
 */
export class ReverbEffect extends BaseEffect {
  readonly type: EffectType = 'reverb';
  private readonly convolver: ConvolverNode;
  private cachedBuffer: AudioBuffer | null = null;
  private cachedSize: number | null = null;
  private cachedDecay: number | null = null;

  constructor(ctx: AudioContext) {
    super(ctx);
    this.convolver = ctx.createConvolver();
    this.input.connect(this.convolver);
    this.connectWet(this.convolver);
  }

  applyConfig(config: EffectConfig): void {
    const mix = clamp(config.params.mix ?? 0, 0, 1);
    const active = config.enabled && mix > 0;

    this.setMix(active ? mix : 0);

    if (!active) {
      this.convolver.buffer = null;
      return;
    }

    const size = clamp(config.params.size ?? MIN_SIZE, MIN_SIZE, MAX_SIZE);
    const decay = clamp(config.params.decay ?? MIN_DECAY, MIN_DECAY, MAX_DECAY);

    if (this.cachedBuffer === null || size !== this.cachedSize || decay !== this.cachedDecay) {
      this.cachedBuffer = createImpulseResponse(this.ctx, size, decay);
      this.cachedSize = size;
      this.cachedDecay = decay;
    }
    this.convolver.buffer = this.cachedBuffer;
  }

  dispose(): void {
    try {
      this.convolver.disconnect?.();
    } catch {
      /* noop */
    }
    this.cachedBuffer = null;
    super.dispose();
  }
}

export const reverbDescriptor: EffectDescriptor = {
  type: 'reverb',
  label: 'Reverb',
  shortLabel: 'REV',
  params: [
    {
      id: 'size',
      label: 'SIZE',
      min: MIN_SIZE,
      max: MAX_SIZE,
      defaultValue: 1.5,
      step: 0.1,
      format: (v) => `${v.toFixed(1)}s`,
    },
    {
      id: 'decay',
      label: 'DECAY',
      min: MIN_DECAY,
      max: MAX_DECAY,
      defaultValue: 2,
      step: 0.1,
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
  create: (ctx) => new ReverbEffect(ctx),
};
