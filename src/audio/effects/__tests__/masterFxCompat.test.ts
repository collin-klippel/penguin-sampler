import {
  masterFxSettingsToConfigs,
  configsToMasterFxSettings,
  MASTER_DELAY_ID,
  MASTER_REVERB_ID,
} from '../masterFxCompat';
import { defaultMasterFxSettings, type MasterFxSettings } from '../../../store/types';

describe('masterFx <-> chain converters', () => {
  it('maps flat settings to a delay -> reverb chain with stable ids', () => {
    const settings: MasterFxSettings = {
      delayEnabled: true,
      delayTimeMs: 500,
      delayFeedback: 0.4,
      delayMix: 0.5,
      reverbEnabled: true,
      reverbSize: 2,
      reverbDecay: 2.5,
      reverbMix: 0.3,
    };
    const configs = masterFxSettingsToConfigs(settings);
    expect(configs.map((c) => c.id)).toEqual([MASTER_DELAY_ID, MASTER_REVERB_ID]);
    expect(configs[0]).toMatchObject({
      type: 'delay',
      enabled: true,
      params: { time: 500, feedback: 0.4, mix: 0.5 },
    });
    expect(configs[1]).toMatchObject({
      type: 'reverb',
      enabled: true,
      params: { size: 2, decay: 2.5, mix: 0.3 },
    });
  });

  it('clamps out-of-range flat settings during conversion', () => {
    const settings: MasterFxSettings = {
      ...defaultMasterFxSettings(),
      delayEnabled: true,
      delayFeedback: 5,
      delayTimeMs: 99999,
    };
    const [delay] = masterFxSettingsToConfigs(settings);
    expect(delay.params.feedback).toBe(0.85);
    expect(delay.params.time).toBe(1000);
  });

  it('round-trips flat -> chain -> flat', () => {
    const settings: MasterFxSettings = {
      delayEnabled: true,
      delayTimeMs: 400,
      delayFeedback: 0.5,
      delayMix: 0.6,
      reverbEnabled: false,
      reverbSize: 1.2,
      reverbDecay: 3,
      reverbMix: 0.2,
    };
    const roundTripped = configsToMasterFxSettings(masterFxSettingsToConfigs(settings));
    expect(roundTripped).toEqual(settings);
  });

  it('falls back to defaults when a chain is missing effects', () => {
    const result = configsToMasterFxSettings([]);
    expect(result).toEqual(defaultMasterFxSettings());
  });
});
