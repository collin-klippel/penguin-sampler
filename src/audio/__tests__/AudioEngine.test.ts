jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

const mockDuration = 10;
const mockBuffer = {
  duration: mockDuration,
  numberOfChannels: 1,
  length: 441000,
  sampleRate: 44100,
  getChannelData: () => new Float32Array(441000),
};

const createMockSource = () => ({
  buffer: null as typeof mockBuffer | null,
  loop: false,
  playbackRate: { value: 1 },
  detune: { value: 0 },
  connect: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  onEnded: null as (() => void) | null,
});

let mockCurrentTime = 0;
let mockLastCreatedSource: ReturnType<typeof createMockSource> | null = null;
const mockGainNodes: Array<{ gain: { setValueAtTime: jest.Mock }; connect: jest.Mock }> = [];

jest.mock('react-native-audio-api', () => ({
  AudioContext: jest.fn().mockImplementation(() => ({
    state: 'running',
    get currentTime() {
      return mockCurrentTime;
    },
    destination: {},
    createGain: () => {
      const node = {
        gain: { setValueAtTime: jest.fn() },
        connect: jest.fn(),
      };
      mockGainNodes.push(node);
      return node;
    },
    createDelay: () => ({
      delayTime: { setValueAtTime: jest.fn() },
      connect: jest.fn(),
    }),
    createConvolver: () => ({
      buffer: null,
      connect: jest.fn(),
    }),
    createBufferSource: () => {
      mockLastCreatedSource = createMockSource();
      return mockLastCreatedSource;
    },
    createBuffer: (channels: number, length: number, sampleRate: number) => ({
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    decodeAudioData: jest.fn().mockResolvedValue(mockBuffer),
  })),
}));

jest.mock('../../utils/fileUtils', () => ({
  loadWebSampleBlob: jest.fn(),
  parsePadKey: jest.fn(() => ({ bankId: 'A', padIndex: 0 })),
  isWebStoredSamplePath: jest.fn(() => false),
}));

import { audioEngine } from '../AudioEngine';

describe('AudioEngine gate reset', () => {
  const padKey = 'A-0';

  beforeEach(async () => {
    mockCurrentTime = 0;
    mockLastCreatedSource = null;
    mockGainNodes.length = 0;
    audioEngine.resetForTests();
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    }) as typeof fetch;

    audioEngine.unloadAll();
    await audioEngine.loadSample(padKey, 'file:///test.wav');
  });

  it('getDefaultPlaybackOffset returns 0 for forward pads', () => {
    audioEngine.setReverse(padKey, false);
    expect(audioEngine.getDefaultPlaybackOffset(padKey)).toBe(0);
  });

  it('getDefaultPlaybackOffset returns duration for reverse pads', () => {
    audioEngine.setReverse(padKey, true);
    expect(audioEngine.getDefaultPlaybackOffset(padKey)).toBe(mockDuration);
  });

  it('resetPlaybackOffset moves playhead to start for forward pads', () => {
    audioEngine.setReverse(padKey, false);
    audioEngine.seekTo(padKey, 4);
    audioEngine.resetPlaybackOffset(padKey);
    expect(audioEngine.getPlaybackOffset(padKey)).toBe(0);
  });

  it('resetPlaybackOffset moves playhead to end for reverse pads', () => {
    audioEngine.setReverse(padKey, true);
    audioEngine.seekTo(padKey, 2);
    audioEngine.resetPlaybackOffset(padKey);
    expect(audioEngine.getPlaybackOffset(padKey)).toBe(mockDuration);
  });

  it('stopAndResetPad does not preserve mid-playback position', () => {
    audioEngine.setReverse(padKey, false);
    audioEngine.triggerPad(padKey);
    mockCurrentTime = 3;

    const wasPlaying = audioEngine.stopAndResetPad(padKey);

    expect(wasPlaying).toBe(true);
    expect(audioEngine.isPlaying(padKey)).toBe(false);
    expect(audioEngine.getPlaybackOffset(padKey)).toBe(0);
  });

  it('stopAndResetPad resets reverse pads to duration', () => {
    audioEngine.setReverse(padKey, true);
    audioEngine.triggerPad(padKey);
    mockCurrentTime = 2;

    audioEngine.stopAndResetPad(padKey);

    expect(audioEngine.getPlaybackOffset(padKey)).toBe(mockDuration);
  });

  it('routes pad gain through the master FX bus input', async () => {
    await audioEngine.loadSample('A-0', 'file:///test.wav');
    const padGain = mockGainNodes[0];
    const fxInput = mockGainNodes[1];
    expect(padGain.connect).toHaveBeenCalledWith(fxInput);
  });

  it('applies detune from pitch semitones on trigger', () => {
    audioEngine.setPitchSemitones(padKey, 12);
    audioEngine.triggerPad(padKey);
    expect(mockLastCreatedSource?.detune.value).toBe(1200);
  });

  it('getCurrentTime advances at 1x when pitch is raised', () => {
    audioEngine.setPitchSemitones(padKey, 12);
    audioEngine.triggerPad(padKey);
    mockCurrentTime = 1;
    expect(audioEngine.getCurrentTime(padKey)).toBeCloseTo(1);
  });
});
