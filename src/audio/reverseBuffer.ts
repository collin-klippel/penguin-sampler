import type { AudioBuffer, AudioContext } from 'react-native-audio-api';

export function createReversedBuffer(ctx: AudioContext, source: AudioBuffer): AudioBuffer {
  const { numberOfChannels, length, sampleRate } = source;
  const reversed = ctx.createBuffer(numberOfChannels, length, sampleRate);

  for (let channel = 0; channel < numberOfChannels; channel++) {
    const src = source.getChannelData(channel);
    const dst = reversed.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      dst[i] = src[length - 1 - i];
    }
  }

  return reversed;
}

/** Map original timeline position to offset in a time-reversed buffer. */
export function toReversedBufferOffset(originalOffset: number, duration: number): number {
  if (originalOffset <= 0) {
    return 0;
  }
  return Math.min(duration, duration - originalOffset);
}

/** Map position in a time-reversed buffer back to the original timeline. */
export function toOriginalTimelinePosition(
  reversedPosition: number,
  duration: number
): number {
  return Math.min(Math.max(0, duration - reversedPosition), duration);
}
