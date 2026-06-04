import type { AudioContext, DelayNode, GainNode } from 'react-native-audio-api';
import { BaseEffect } from './BaseEffect';
import type { EffectConfig, EffectDescriptor, EffectType } from './types';
import { clamp } from './types';

export const MAX_DELAY_SECONDS = 2;
const MAX_FEEDBACK = 0.85;

/** Feedback delay line with dry/wet mix. Params: time (ms), feedback, mix. */
export class DelayEffect extends BaseEffect {
  readonly type: EffectType = 'delay';
  private readonly delayNode: DelayNode;
  private readonly feedback: GainNode;

  constructor(ctx: AudioContext) {
    super(ctx);
    this.delayNode = ctx.createDelay(MAX_DELAY_SECONDS);
    this.feedback = ctx.createGain();

    this.input.connect(this.delayNode);
    this.delayNode.connect(this.feedback);
    this.feedback.connect(this.delayNode);
    this.connectWet(this.delayNode);
  }

  applyConfig(config: EffectConfig): void {
    const now = this.ctx.currentTime;
    const mix = clamp(config.params.mix ?? 0, 0, 1);
    const active = config.enabled && mix > 0;

    this.setMix(active ? mix : 0);

    const timeSec = clamp(config.params.time ?? 0, 0, 1000) / 1000;
    this.delayNode.delayTime.setValueAtTime(
      Math.min(timeSec, MAX_DELAY_SECONDS - 0.01),
      now,
    );

    const feedback = active ? clamp(config.params.feedback ?? 0, 0, MAX_FEEDBACK) : 0;
    this.feedback.gain.setValueAtTime(feedback, now);
  }

  dispose(): void {
    try {
      this.delayNode.disconnect?.();
    } catch {
      /* noop */
    }
    try {
      this.feedback.disconnect?.();
    } catch {
      /* noop */
    }
    super.dispose();
  }
}

export const delayDescriptor: EffectDescriptor = {
  type: 'delay',
  label: 'Delay',
  shortLabel: 'DLY',
  params: [
    {
      id: 'time',
      label: 'TIME',
      min: 0,
      max: 1000,
      defaultValue: 375,
      step: 1,
      format: (v) => `${Math.round(v)}ms`,
    },
    {
      id: 'feedback',
      label: 'FDBK',
      min: 0,
      max: MAX_FEEDBACK,
      defaultValue: 0.35,
      format: (v) => `${Math.round(v * 100)}%`,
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
  create: (ctx) => new DelayEffect(ctx),
};
