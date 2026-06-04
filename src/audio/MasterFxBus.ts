import type { AudioContext, GainNode } from 'react-native-audio-api';
import type { MasterFxSettings } from '../store/types';
import { defaultMasterFxSettings } from '../store/types';
import { EffectChain } from './effects/EffectChain';
import type { EffectConfig } from './effects/types';
import { masterFxSettingsToConfigs } from './effects/masterFxCompat';

/**
 * Master effect bus. Now a thin host around a generic {@link EffectChain};
 * `input` is the chain entry that pads connect to, and `output` feeds the
 * destination.
 *
 * `applySettings` remains the compatibility entry point for the current flat
 * `MasterFxSettings` — it converts those into an effect chain (delay → reverb).
 * `setChain` is the forward-looking API for the P4.3 store migration.
 */
export class MasterFxBus {
  readonly input: GainNode;
  private readonly output: GainNode;
  private readonly chain: EffectChain;
  private readonly ctx: AudioContext;
  private settings: MasterFxSettings = defaultMasterFxSettings();
  private connectedToDestination = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.chain = new EffectChain(ctx);
    this.input = this.chain.input;
    this.output = ctx.createGain();
    this.chain.output.connect(this.output);

    this.applySettings(this.settings);
  }

  connectToDestination(): void {
    if (this.connectedToDestination) return;
    this.output.connect(this.ctx.destination);
    this.connectedToDestination = true;
  }

  getSettings(): MasterFxSettings {
    return { ...this.settings };
  }

  applySettings(settings: MasterFxSettings): void {
    this.settings = { ...settings };
    this.chain.setConfigs(masterFxSettingsToConfigs(settings));
  }

  /** Drive the bus directly from an effect chain (forward-looking API). */
  setChain(configs: EffectConfig[]): void {
    this.chain.setConfigs(configs);
  }

  getChain(): EffectConfig[] {
    return this.chain.getConfigs();
  }
}
