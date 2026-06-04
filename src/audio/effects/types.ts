import type { AudioContext, GainNode } from 'react-native-audio-api';

/**
 * Identifier for a kind of effect. New signature effects (filter, lofi, …) are
 * added here and registered in `registry.ts`. The chain engine and UI are
 * driven entirely by these types + their descriptors, so adding an effect never
 * requires touching the chain or the panel.
 */
export type EffectType = 'delay' | 'reverb' | 'filter';

/**
 * A single serializable effect instance in a chain. This is the persisted /
 * store-facing shape (P4.2 model). `id` is a stable instance id so the chain
 * engine can reconcile updates without rebuilding the whole graph.
 */
export interface EffectConfig {
  id: string;
  type: EffectType;
  enabled: boolean;
  params: Record<string, number>;
}

/** Metadata for one tweakable parameter — drives clamping and (later) the UI. */
export interface EffectParamDescriptor {
  id: string;
  label: string;
  min: number;
  max: number;
  defaultValue: number;
  /** Optional quantization step applied on normalization. */
  step?: number;
  /** Human-readable formatting for the value (used by the future FX UI). */
  format: (value: number) => string;
}

/** Static description of an effect type: label, params, and how to build it. */
export interface EffectDescriptor {
  type: EffectType;
  label: string;
  /** Short mono label for status readouts, e.g. `DLY`. */
  shortLabel: string;
  params: EffectParamDescriptor[];
  create: (ctx: AudioContext) => Effect;
}

/**
 * A live audio effect. Exposes a single `input`/`output` pair so effects can be
 * chained uniformly regardless of their internal topology. `applyConfig` is the
 * only way to change an effect — it reads `enabled` + `params` and updates the
 * underlying nodes.
 */
export interface Effect {
  readonly type: EffectType;
  readonly input: GainNode;
  readonly output: GainNode;
  applyConfig(config: EffectConfig): void;
  dispose(): void;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
