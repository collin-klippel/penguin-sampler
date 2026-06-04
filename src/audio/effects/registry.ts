import type { AudioContext } from 'react-native-audio-api';
import type { Effect, EffectConfig, EffectDescriptor, EffectType } from './types';
import { clamp } from './types';
import { delayDescriptor } from './delayEffect';
import { reverbDescriptor } from './reverbEffect';
import { filterDescriptor } from './filterEffect';

/**
 * Central registry of every effect type. Adding a signature effect (P4.5) is a
 * one-line addition here plus its descriptor file — the chain engine, config
 * normalization, and (later) the UI all read from this map.
 */
export const EFFECT_REGISTRY: Record<EffectType, EffectDescriptor> = {
  delay: delayDescriptor,
  reverb: reverbDescriptor,
  filter: filterDescriptor,
};

export const EFFECT_TYPES: EffectType[] = Object.keys(EFFECT_REGISTRY) as EffectType[];

export function getEffectDescriptor(type: EffectType): EffectDescriptor | undefined {
  return EFFECT_REGISTRY[type];
}

export function isKnownEffectType(type: string): type is EffectType {
  return Object.prototype.hasOwnProperty.call(EFFECT_REGISTRY, type);
}

export function createEffect(ctx: AudioContext, type: EffectType): Effect {
  const descriptor = EFFECT_REGISTRY[type];
  if (!descriptor) {
    throw new Error(`Unknown effect type: ${type}`);
  }
  return descriptor.create(ctx);
}

/** Default param map for an effect type, taken from its descriptor. */
export function defaultParamsFor(type: EffectType): Record<string, number> {
  const descriptor = EFFECT_REGISTRY[type];
  if (!descriptor) return {};
  const params: Record<string, number> = {};
  for (const p of descriptor.params) {
    params[p.id] = p.defaultValue;
  }
  return params;
}

let instanceCounter = 0;

/** Create a fresh, fully-defaulted config for an effect type. */
export function createEffectConfig(type: EffectType, id?: string): EffectConfig {
  return {
    id: id ?? `fx-${type}-${Date.now().toString(36)}-${(instanceCounter++).toString(36)}`,
    type,
    enabled: true,
    params: defaultParamsFor(type),
  };
}

/**
 * Clamp a single config to its descriptor: fills missing params with defaults,
 * clamps to [min, max], and applies any `step` quantization. Used when loading
 * persisted / migrated data so out-of-range values can never reach the engine.
 */
export function normalizeEffectConfig(config: EffectConfig): EffectConfig | null {
  const descriptor = EFFECT_REGISTRY[config.type];
  if (!descriptor) return null;

  const params: Record<string, number> = {};
  for (const p of descriptor.params) {
    const raw = config.params?.[p.id];
    let value = typeof raw === 'number' && Number.isFinite(raw) ? raw : p.defaultValue;
    value = clamp(value, p.min, p.max);
    if (p.step && p.step > 0) {
      value = Math.round(value / p.step) * p.step;
      // Guard against binary floating-point drift (e.g. 1.2000000000000002).
      value = Math.round(value * 1e6) / 1e6;
      value = clamp(value, p.min, p.max);
    }
    params[p.id] = value;
  }

  return {
    id: config.id,
    type: config.type,
    enabled: Boolean(config.enabled),
    params,
  };
}

/** Normalize a whole chain, dropping any configs with unknown types. */
export function normalizeEffectConfigs(configs: EffectConfig[] | null | undefined): EffectConfig[] {
  if (!Array.isArray(configs)) return [];
  const result: EffectConfig[] = [];
  for (const config of configs) {
    const normalized = normalizeEffectConfig(config);
    if (normalized) result.push(normalized);
  }
  return result;
}
