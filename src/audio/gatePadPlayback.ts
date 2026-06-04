import type { Dispatch } from 'react';
import { audioEngine } from './AudioEngine';
import type { SamplerAction } from '../store/types';

export function getGateResetPlaybackOffset(reverse: boolean, duration: number): number {
  return reverse ? duration : 0;
}

export function resetGatePadPlayback(
  padKey: string,
  reverse: boolean,
  wasPlaying: boolean,
  dispatch: Dispatch<SamplerAction>
): void {
  audioEngine.setReverse(padKey, reverse);
  audioEngine.stopAndResetPad(padKey);

  if (wasPlaying) {
    dispatch({ type: 'PAD_PLAY_STOP', padKey });
  }

  const duration = audioEngine.getBufferDuration(padKey);
  if (duration !== null) {
    dispatch({
      type: 'PAD_PLAYBACK_UPDATE',
      padKey,
      currentTime: getGateResetPlaybackOffset(reverse, duration),
      duration,
    });
  }
}
