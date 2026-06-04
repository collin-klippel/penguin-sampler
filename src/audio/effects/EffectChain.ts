import type { AudioContext, GainNode } from 'react-native-audio-api';
import type { Effect, EffectConfig } from './types';
import { createEffect } from './registry';

function safeDisconnect(node: { disconnect?: () => void }): void {
  try {
    node.disconnect?.();
  } catch {
    /* already disconnected */
  }
}

interface ChainEntry {
  config: EffectConfig;
  effect: Effect;
}

/**
 * An ordered, reconfigurable series of effects.
 *
 *   input ─▶ e0 ─▶ e1 ─▶ … ─▶ eN ─▶ output   (empty: input ─▶ output)
 *
 * `setConfigs` reconciles against the current entries by instance id: existing
 * effects are reused (params applied in place), new ones created, removed ones
 * disposed. The audio graph is only re-wired when the set/order of effects
 * changes, so param tweaks are cheap.
 */
export class EffectChain {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly ctx: AudioContext;
  private entries: ChainEntry[] = [];
  private signature = '';

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    // Start as a passthrough.
    this.input.connect(this.output);
  }

  getConfigs(): EffectConfig[] {
    return this.entries.map((e) => e.config);
  }

  setConfigs(configs: EffectConfig[]): void {
    const previous = new Map<string, ChainEntry>();
    for (const entry of this.entries) {
      previous.set(entry.config.id, entry);
    }

    const next: ChainEntry[] = [];
    for (const config of configs) {
      const existing = previous.get(config.id);
      if (existing && existing.effect.type === config.type) {
        previous.delete(config.id);
        existing.config = config;
        existing.effect.applyConfig(config);
        next.push(existing);
      } else {
        const effect = createEffect(this.ctx, config.type);
        effect.applyConfig(config);
        next.push({ config, effect });
      }
    }

    // Anything left in `previous` was removed from the chain.
    for (const leftover of previous.values()) {
      safeDisconnect(leftover.effect.output);
      leftover.effect.dispose();
    }

    const nextSignature = configs.map((c) => `${c.id}:${c.type}`).join('|');
    this.entries = next;

    if (nextSignature !== this.signature) {
      this.signature = nextSignature;
      this.rewire();
    }
  }

  private rewire(): void {
    safeDisconnect(this.input);
    for (const entry of this.entries) {
      safeDisconnect(entry.effect.output);
    }

    if (this.entries.length === 0) {
      this.input.connect(this.output);
      return;
    }

    this.input.connect(this.entries[0].effect.input);
    for (let i = 0; i < this.entries.length - 1; i++) {
      this.entries[i].effect.output.connect(this.entries[i + 1].effect.input);
    }
    this.entries[this.entries.length - 1].effect.output.connect(this.output);
  }

  dispose(): void {
    for (const entry of this.entries) {
      safeDisconnect(entry.effect.output);
      entry.effect.dispose();
    }
    this.entries = [];
    this.signature = '';
    safeDisconnect(this.input);
    safeDisconnect(this.output);
  }
}
