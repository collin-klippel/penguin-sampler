import type { MasterFxSettings } from '../../store/types';
import { defaultMasterFxSettings } from '../../store/types';
import type { EffectConfig } from './types';
import { normalizeEffectConfigs } from './registry';

/**
 * Stable instance ids for the two effects that back the legacy master FX
 * controls. Keeping them fixed lets the chain reconcile in place as the flat
 * delay/reverb settings change, and gives P4.3 a known id to migrate onto.
 */
export const MASTER_DELAY_ID = 'master-delay';
export const MASTER_REVERB_ID = 'master-reverb';

/**
 * Migration seam: express the flat `MasterFxSettings` as an effect chain
 * (delay → reverb). This is what actually drives the audio graph today via
 * `MasterFxBus.applySettings`, so the chain engine is exercised in the live
 * signal path even while the store still holds the flat shape (until P4.3).
 */
export function masterFxSettingsToConfigs(settings: MasterFxSettings): EffectConfig[] {
  return normalizeEffectConfigs([
    {
      id: MASTER_DELAY_ID,
      type: 'delay',
      enabled: settings.delayEnabled,
      params: {
        time: settings.delayTimeMs,
        feedback: settings.delayFeedback,
        mix: settings.delayMix,
      },
    },
    {
      id: MASTER_REVERB_ID,
      type: 'reverb',
      enabled: settings.reverbEnabled,
      params: {
        size: settings.reverbSize,
        decay: settings.reverbDecay,
        mix: settings.reverbMix,
      },
    },
  ]);
}

/**
 * Reverse mapping — read the delay/reverb effects back out of a chain into the
 * flat shape. Used by the future UI/store migration to preserve existing user
 * settings when flipping the store over to the chain model.
 */
export function configsToMasterFxSettings(configs: EffectConfig[]): MasterFxSettings {
  const base = defaultMasterFxSettings();
  const delay = configs.find((c) => c.id === MASTER_DELAY_ID && c.type === 'delay');
  const reverb = configs.find((c) => c.id === MASTER_REVERB_ID && c.type === 'reverb');

  return {
    delayEnabled: delay ? delay.enabled : base.delayEnabled,
    delayTimeMs: delay?.params.time ?? base.delayTimeMs,
    delayFeedback: delay?.params.feedback ?? base.delayFeedback,
    delayMix: delay?.params.mix ?? base.delayMix,
    reverbEnabled: reverb ? reverb.enabled : base.reverbEnabled,
    reverbSize: reverb?.params.size ?? base.reverbSize,
    reverbDecay: reverb?.params.decay ?? base.reverbDecay,
    reverbMix: reverb?.params.mix ?? base.reverbMix,
  };
}
