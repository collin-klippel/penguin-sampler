import type { AudioContext, GainNode } from 'react-native-audio-api';
import type { Effect, EffectConfig, EffectType } from './types';
import { clamp01 } from './types';

function safeDisconnect(node: { disconnect?: () => void }): void {
  try {
    node.disconnect?.();
  } catch {
    /* already disconnected */
  }
}

/**
 * Shared dry/wet plumbing for insert effects.
 *
 * Topology:
 *   input ─┬─▶ dry ─────────────▶ output
 *          └─▶ [processing] ▶ wet ▶ output
 *
 * Subclasses build their processing subgraph in the constructor by connecting
 * `input` into their nodes and their final node into `wet` (via `connectWet`),
 * then implement `applyConfig` to update params. Bypass is uniform across all
 * effects: an effect that is disabled routes 100% dry (mix forced to 0).
 */
export abstract class BaseEffect implements Effect {
  abstract readonly type: EffectType;
  readonly input: GainNode;
  readonly output: GainNode;
  protected readonly ctx: AudioContext;
  protected readonly dry: GainNode;
  protected readonly wet: GainNode;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();

    this.input.connect(this.dry);
    this.dry.connect(this.output);
    this.wet.connect(this.output);
  }

  /** Connect the tail of the processing subgraph into the wet bus. */
  protected connectWet(node: { connect: (dest: GainNode) => void }): void {
    node.connect(this.wet);
  }

  /** Crossfade dry/wet. `mix` of 0 is full dry (bypass), 1 is full wet. */
  protected setMix(mix: number): void {
    const now = this.ctx.currentTime;
    const m = clamp01(mix);
    this.dry.gain.setValueAtTime(1 - m, now);
    this.wet.gain.setValueAtTime(m, now);
  }

  abstract applyConfig(config: EffectConfig): void;

  dispose(): void {
    safeDisconnect(this.input);
    safeDisconnect(this.dry);
    safeDisconnect(this.wet);
    safeDisconnect(this.output);
  }
}
