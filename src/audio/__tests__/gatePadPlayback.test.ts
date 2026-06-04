jest.mock('../AudioEngine', () => ({
  audioEngine: {},
}));

import { getGateResetPlaybackOffset } from '../gatePadPlayback';

describe('getGateResetPlaybackOffset', () => {
  const duration = 12.5;

  it('returns 0 for forward playback', () => {
    expect(getGateResetPlaybackOffset(false, duration)).toBe(0);
  });

  it('returns duration for reverse playback', () => {
    expect(getGateResetPlaybackOffset(true, duration)).toBe(duration);
  });
});
