const mockStopAndResetPad = jest.fn(() => false);
const mockSetReverse = jest.fn();
const mockGetBufferDuration = jest.fn(() => 8);

jest.mock('../AudioEngine', () => ({
  audioEngine: {
    setReverse: (...args: unknown[]) => mockSetReverse(...args),
    stopAndResetPad: (...args: unknown[]) => mockStopAndResetPad(...args),
    getBufferDuration: (...args: unknown[]) => mockGetBufferDuration(...args),
  },
}));

import { resetGatePadPlayback } from '../gatePadPlayback';

describe('resetGatePadPlayback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetBufferDuration.mockReturnValue(8);
    mockStopAndResetPad.mockReturnValue(false);
  });

  it('stops, resets, and updates scrubber position', () => {
    const dispatch = jest.fn();
    resetGatePadPlayback('A-0', false, false, dispatch);

    expect(mockSetReverse).toHaveBeenCalledWith('A-0', false);
    expect(mockStopAndResetPad).toHaveBeenCalledWith('A-0');
    expect(dispatch).toHaveBeenCalledWith({
      type: 'PAD_PLAYBACK_UPDATE',
      padKey: 'A-0',
      currentTime: 0,
      duration: 8,
    });
    expect(dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PAD_PLAY_STOP' })
    );
  });

  it('dispatches PAD_PLAY_STOP when pad was playing', () => {
    mockStopAndResetPad.mockReturnValue(true);
    const dispatch = jest.fn();
    resetGatePadPlayback('A-0', true, true, dispatch);

    expect(dispatch).toHaveBeenCalledWith({ type: 'PAD_PLAY_STOP', padKey: 'A-0' });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'PAD_PLAYBACK_UPDATE',
      padKey: 'A-0',
      currentTime: 8,
      duration: 8,
    });
  });
});
