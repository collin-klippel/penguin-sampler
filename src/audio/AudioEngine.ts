import { Platform } from 'react-native';
import { AudioContext, type AudioBuffer, type GainNode, type AudioBufferSourceNode } from 'react-native-audio-api';
import { loadWebSampleBlob, parsePadKey, isWebStoredSamplePath } from '../utils/fileUtils';
import {
  createReversedBuffer,
  toOriginalTimelinePosition,
  toReversedBufferOffset,
} from './reverseBuffer';
import { MasterFxBus } from './MasterFxBus';
import type { MasterFxSettings } from '../store/types';
import { semitonesToDetuneCents, clampSemitones } from './pitchUtils';

interface PadState {
  buffer: AudioBuffer | null;
  reversedBuffer: AudioBuffer | null;
  gainNode: GainNode;
  activeSource: AudioBufferSourceNode | null;
  loop: boolean;
  reverse: boolean;
  pitchSemitones: number;
  endTimerId: ReturnType<typeof globalThis.setTimeout> | null;
  sourceStartTime: number | null;
  sourceStartOffset: number;
  playbackOffset: number;
  trimStart: number | null;
  trimEnd: number | null;
}

type SourceWithPitchParams = AudioBufferSourceNode & {
  detune?: { value: number };
  asAudioBufferSourceNodeWeb?: () => {
    detune?: { value: number };
    node?: { detune?: { value: number } };
  };
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private fxBus: MasterFxBus | null = null;
  private pads: Map<string, PadState> = new Map();
  private onPlayEndCallbacks: Map<string, () => void> = new Map();

  getContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    return this.ctx;
  }

  async ensureResumed(): Promise<void> {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }

  private getFxBus(): MasterFxBus {
    if (!this.fxBus) {
      this.fxBus = new MasterFxBus(this.getContext());
      this.fxBus.connectToDestination();
    }
    return this.fxBus;
  }

  setMasterFx(settings: MasterFxSettings): void {
    this.getFxBus().applySettings(settings);
  }

  setMasterFxChain(configs: import('./effects/types').EffectConfig[]): void {
    this.getFxBus().setChain(configs);
  }

  private getPadState(padKey: string): PadState {
    let pad = this.pads.get(padKey);
    if (!pad) {
      const ctx = this.getContext();
      pad = {
        buffer: null,
        reversedBuffer: null,
        gainNode: ctx.createGain(),
        activeSource: null,
        loop: false,
        reverse: false,
        pitchSemitones: 0,
        endTimerId: null,
        sourceStartTime: null,
        sourceStartOffset: 0,
        playbackOffset: 0,
        trimStart: null,
        trimEnd: null,
      };
      pad.gainNode.connect(this.getFxBus().input);
      this.pads.set(padKey, pad);
    }
    return pad;
  }

  private getPlaybackBuffer(pad: PadState): AudioBuffer | null {
    if (!pad.buffer) return null;
    if (!pad.reverse) return pad.buffer;

    if (!pad.reversedBuffer) {
      const ctx = this.getContext();
      pad.reversedBuffer = createReversedBuffer(ctx, pad.buffer);
    }
    return pad.reversedBuffer;
  }

  private clearReversedBuffer(pad: PadState): void {
    pad.reversedBuffer = null;
  }

  async loadSample(padKey: string, filePath: string): Promise<void> {
    const ctx = this.getContext();
    let arrayBuffer: ArrayBuffer;

    if (Platform.OS === 'web' && isWebStoredSamplePath(filePath)) {
      const { bankId, padIndex } = parsePadKey(padKey);
      const blob = await loadWebSampleBlob(bankId, padIndex);
      if (!blob) {
        throw new Error(`Sample not found in web storage for ${padKey}`);
      }
      arrayBuffer = await blob.arrayBuffer();
    } else {
      try {
        const response = await fetch(filePath);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        arrayBuffer = await response.arrayBuffer();
      } catch (fetchErr) {
        if (Platform.OS === 'web') {
          const { bankId, padIndex } = parsePadKey(padKey);
          const blob = await loadWebSampleBlob(bankId, padIndex);
          if (!blob) {
            throw fetchErr;
          }
          arrayBuffer = await blob.arrayBuffer();
        } else {
          throw fetchErr;
        }
      }
    }

    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const pad = this.getPadState(padKey);
    pad.buffer = audioBuffer;
    this.clearReversedBuffer(pad);
  }

  setVolume(padKey: string, volume: number): void {
    const pad = this.getPadState(padKey);
    const ctx = this.getContext();
    pad.gainNode.gain.setValueAtTime(volume, ctx.currentTime);
  }

  setLoop(padKey: string, loop: boolean): void {
    const pad = this.getPadState(padKey);
    pad.loop = loop;
    // Loop mode now uses timer-based restarts; no need to set source.loop directly
  }

  setTrimPoints(padKey: string, trimStart: number | null, trimEnd: number | null): void {
    const pad = this.getPadState(padKey);
    pad.trimStart = trimStart;
    pad.trimEnd = trimEnd;

    // Clamp playbackOffset into the new trim region
    if (pad.buffer) {
      const duration = pad.buffer.duration;
      const lo = trimStart ?? 0;
      const hi = trimEnd ?? duration;
      pad.playbackOffset = Math.max(lo, Math.min(hi, pad.playbackOffset));
    }

    // Restart if currently playing so trim takes effect immediately
    if (pad.activeSource) {
      this.startSourceAt(padKey);
    }
  }

  setReverse(padKey: string, reverse: boolean): void {
    const pad = this.getPadState(padKey);
    pad.reverse = reverse;
    if (pad.activeSource) {
      const current = this.getCurrentTime(padKey);
      if (current !== null) {
        pad.playbackOffset = current;
      }
      this.startSourceAt(padKey);
    }
  }

  setPitchSemitones(padKey: string, semitones: number): void {
    const pad = this.getPadState(padKey);
    pad.pitchSemitones = clampSemitones(semitones);
    if (pad.activeSource) {
      const current = this.getCurrentTime(padKey);
      if (current !== null) {
        pad.playbackOffset = current;
      }
      this.startSourceAt(padKey);
    }
  }

  private applyDetune(source: AudioBufferSourceNode, semitones: number): void {
    const cents = semitonesToDetuneCents(semitones);
    const s = source as SourceWithPitchParams;
    let detuneParam: { value: number } | undefined = s.detune;
    if (!detuneParam && typeof s.asAudioBufferSourceNodeWeb === 'function') {
      const inner = s.asAudioBufferSourceNodeWeb();
      detuneParam = inner?.detune;
      if (!detuneParam && inner?.node?.detune) {
        inner.node.detune.value = cents;
        return;
      }
    }
    if (detuneParam) {
      detuneParam.value = cents;
      return;
    }
    if (cents !== 0) {
      console.warn('[AudioEngine] detune unavailable; pitch correction may not work');
    }
  }

  getBufferDuration(padKey: string): number | null {
    return this.pads.get(padKey)?.buffer?.duration ?? null;
  }

  getPlaybackOffset(padKey: string): number {
    return this.pads.get(padKey)?.playbackOffset ?? 0;
  }

  getDefaultPlaybackOffset(padKey: string): number {
    const pad = this.pads.get(padKey);
    if (!pad?.buffer) return 0;
    if (pad.reverse) {
      return pad.trimEnd ?? pad.buffer.duration;
    }
    return pad.trimStart ?? 0;
  }

  resetPlaybackOffset(padKey: string): void {
    const pad = this.pads.get(padKey);
    if (!pad?.buffer) return;
    pad.playbackOffset = this.getDefaultPlaybackOffset(padKey);
  }

  stopAndResetPad(padKey: string): boolean {
    const pad = this.pads.get(padKey);
    if (!pad) return false;

    const wasPlaying = pad.activeSource !== null;
    if (wasPlaying) {
      this.stopActiveSource(pad, padKey, false);
    }
    this.resetPlaybackOffset(padKey);
    return wasPlaying;
  }

  onPlayEnd(padKey: string, callback: () => void): void {
    this.onPlayEndCallbacks.set(padKey, callback);
  }

  private clearEndTimer(pad: PadState): void {
    if (pad.endTimerId !== null) {
      globalThis.clearTimeout(pad.endTimerId);
      pad.endTimerId = null;
    }
  }

  private stopActiveSource(pad: PadState, padKey: string, firePlayEnd: boolean): void {
    this.clearEndTimer(pad);
    if (!pad.activeSource) return;

    if (firePlayEnd) {
      const current = this.getCurrentTime(padKey);
      if (current !== null) {
        pad.playbackOffset = current;
      }
    }

    try {
      pad.activeSource.stop();
    } catch {
      /* already stopped */
    }
    pad.activeSource = null;
    pad.sourceStartTime = null;
    pad.sourceStartOffset = 0;

    if (firePlayEnd) {
      this.onPlayEndCallbacks.get(padKey)?.();
    }
  }

  private startSourceAt(padKey: string): boolean {
    const pad = this.getPadState(padKey);
    if (!pad.buffer) return false;

    const playbackBuffer = this.getPlaybackBuffer(pad);
    if (!playbackBuffer) return false;

    const ctx = this.getContext();
    const duration = pad.buffer.duration;
    const effectiveTrimStart = pad.trimStart ?? 0;
    const effectiveTrimEnd = pad.trimEnd ?? duration;

    // Clamp playbackOffset within trim region
    const clampedOriginalOffset = Math.max(effectiveTrimStart, Math.min(effectiveTrimEnd, pad.playbackOffset));

    this.stopActiveSource(pad, padKey, false);

    // Web pitch-correction WASM creates a separate AudioContext and cannot connect
    // to nodes in the app's context (react-native-audio-api#web stretcher bug).
    const usePitchCorrection = Platform.OS !== 'web';
    const source = usePitchCorrection
      ? ctx.createBufferSource({ pitchCorrection: true })
      : ctx.createBufferSource();
    source.buffer = playbackBuffer;
    // For loop+trim we manage restarts manually via timer rather than using
    // source.loop (which loops the whole buffer with no loop-point support).
    source.loop = false;
    this.applyDetune(source, pad.pitchSemitones);
    source.connect(pad.gainNode);
    pad.activeSource = source;
    pad.sourceStartTime = ctx.currentTime;

    let startOffset: number;
    let playDuration: number;

    if (pad.reverse) {
      // Reversed buffer offset for the clamped original position
      startOffset = toReversedBufferOffset(clampedOriginalOffset, duration);
      // In reversed buffer, trimStart maps to the furthest point we play to
      const reversedTrimEnd = toReversedBufferOffset(effectiveTrimStart, duration);
      playDuration = Math.max(0, reversedTrimEnd - startOffset);
      pad.sourceStartOffset = startOffset;
    } else {
      startOffset = clampedOriginalOffset;
      playDuration = Math.max(0, effectiveTrimEnd - startOffset);
      pad.sourceStartOffset = startOffset;
    }

    const defaultOffset = pad.reverse ? effectiveTrimEnd : effectiveTrimStart;

    const notifyEnd = () => {
      if (pad.activeSource === source) {
        pad.activeSource = null;
        pad.sourceStartTime = null;
        pad.sourceStartOffset = 0;
        if (pad.loop) {
          // Loop: restart from trim start
          pad.playbackOffset = defaultOffset;
          this.startSourceAt(padKey);
        } else {
          pad.playbackOffset = defaultOffset;
          this.onPlayEndCallbacks.get(padKey)?.();
        }
      }
    };

    try {
      if (playDuration <= 0) {
        pad.activeSource = null;
        pad.sourceStartTime = null;
        pad.sourceStartOffset = 0;
        pad.playbackOffset = defaultOffset;
        if (pad.loop) {
          // Avoid infinite recursion if trim region is zero-length
          this.onPlayEndCallbacks.get(padKey)?.();
        } else {
          this.onPlayEndCallbacks.get(padKey)?.();
        }
        return true;
      }
      source.start(ctx.currentTime, startOffset, playDuration);
    } catch {
      pad.activeSource = null;
      pad.sourceStartTime = null;
      pad.sourceStartOffset = 0;
      return false;
    }

    if (Platform.OS === 'web') {
      const wallDurationMs = playDuration * 1000;
      pad.endTimerId = globalThis.setTimeout(() => {
        pad.endTimerId = null;
        notifyEnd();
      }, wallDurationMs);
    } else {
      source.onEnded = notifyEnd;
    }

    return true;
  }

  triggerPad(padKey: string): boolean {
    return this.startSourceAt(padKey);
  }

  seekTo(padKey: string, seconds: number): boolean {
    const pad = this.pads.get(padKey);
    if (!pad?.buffer) return false;

    const duration = pad.buffer.duration;
    const lo = pad.trimStart ?? 0;
    const hi = pad.trimEnd ?? duration;
    const clamped = Math.max(lo, Math.min(seconds, hi));
    pad.playbackOffset = clamped;

    if (pad.activeSource) {
      return this.startSourceAt(padKey);
    }

    return true;
  }

  stopPad(padKey: string): void {
    const pad = this.pads.get(padKey);
    if (!pad?.activeSource) return;
    this.stopActiveSource(pad, padKey, true);
  }

  stopAllPads(): void {
    for (const [padKey, pad] of this.pads) {
      if (pad.activeSource) {
        this.stopActiveSource(pad, padKey, true);
      }
    }
  }

  isPlaying(padKey: string): boolean {
    return this.pads.get(padKey)?.activeSource !== null;
  }

  unloadPad(padKey: string): void {
    const pad = this.pads.get(padKey);
    if (!pad) return;

    this.clearEndTimer(pad);
    if (pad.activeSource) {
      try {
        pad.activeSource.stop();
      } catch {
        /* already stopped */
      }
    }
    pad.buffer = null;
    this.clearReversedBuffer(pad);
    pad.activeSource = null;
    pad.sourceStartTime = null;
    pad.sourceStartOffset = 0;
    pad.playbackOffset = 0;
    pad.trimStart = null;
    pad.trimEnd = null;
  }

  unloadAll(): void {
    for (const [key] of this.pads) {
      this.unloadPad(key);
    }
  }

  hasBuffer(padKey: string): boolean {
    return this.pads.get(padKey)?.buffer !== null;
  }

  getWaveformData(padKey: string, numPoints: number): number[] | null {
    const pad = this.pads.get(padKey);
    if (!pad?.buffer) return null;
    const data = pad.buffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(data.length / numPoints));
    const peaks: number[] = [];
    for (let i = 0; i < numPoints; i++) {
      let max = 0;
      const start = i * blockSize;
      const end = Math.min(start + blockSize, data.length);
      for (let j = start; j < end; j++) {
        const abs = Math.abs(data[j]);
        if (abs > max) max = abs;
      }
      peaks.push(max);
    }
    return peaks;
  }

  getCurrentTime(padKey: string): number | null {
    const pad = this.pads.get(padKey);
    if (!pad?.buffer) return null;

    if (!pad.activeSource || pad.sourceStartTime === null) {
      return pad.playbackOffset;
    }

    const ctx = this.getContext();
    const duration = pad.buffer.duration;
    const effectiveTrimStart = pad.trimStart ?? 0;
    const effectiveTrimEnd = pad.trimEnd ?? duration;
    const trimDuration = Math.max(0, effectiveTrimEnd - effectiveTrimStart);
    const elapsed = ctx.currentTime - pad.sourceStartTime;

    if (pad.reverse) {
      let reversedPosition = pad.sourceStartOffset + elapsed;
      if (pad.loop && trimDuration > 0) {
        // Wrap within the reversed trim region
        const reversedTrimStart = toReversedBufferOffset(effectiveTrimEnd, duration);
        const reversedTrimEnd = toReversedBufferOffset(effectiveTrimStart, duration);
        const revTrimDuration = reversedTrimEnd - reversedTrimStart;
        if (revTrimDuration > 0) {
          reversedPosition = reversedTrimStart + ((reversedPosition - reversedTrimStart) % revTrimDuration);
        }
      } else {
        reversedPosition = Math.min(reversedPosition, duration);
      }
      return toOriginalTimelinePosition(reversedPosition, duration);
    }

    let position = pad.sourceStartOffset + elapsed;
    if (pad.loop && trimDuration > 0) {
      // Wrap within the trim region
      position = effectiveTrimStart + ((position - effectiveTrimStart) % trimDuration);
    } else {
      position = Math.min(Math.max(effectiveTrimStart, position), effectiveTrimEnd);
    }

    return position;
  }

  /** @internal Test helper — resets singleton state between unit tests. */
  resetForTests(): void {
    this.unloadAll();
    this.pads.clear();
    this.onPlayEndCallbacks.clear();
    this.fxBus = null;
    this.ctx = null;
  }
}

export const audioEngine = new AudioEngine();
