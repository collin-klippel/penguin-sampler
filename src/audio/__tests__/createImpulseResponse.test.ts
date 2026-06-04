jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

const mockSampleRate = 44100;

function createMockAudioParam(defaultValue = 0) {
  return {
    value: defaultValue,
    defaultValue,
    setValueAtTime: jest.fn(function (this: { value: number }, v: number) {
      this.value = v;
    }),
  };
}

function createMockGain() {
  const gain = createMockAudioParam(1);
  return {
    gain,
    connect: jest.fn(),
  };
}

function createMockDelay() {
  const delayTime = createMockAudioParam(0);
  return {
    delayTime,
    connect: jest.fn(),
  };
}

function createMockConvolver() {
  return {
    buffer: null as unknown,
    connect: jest.fn(),
  };
}

jest.mock('react-native-audio-api', () => ({
  AudioContext: jest.fn(),
}));

import { createImpulseResponse } from '../createImpulseResponse';

describe('createImpulseResponse', () => {
  it('creates a stereo buffer with the expected length', () => {
    const ctx = {
      sampleRate: mockSampleRate,
      createBuffer: (channels: number, length: number, sampleRate: number) => ({
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => new Float32Array(length),
      }),
    };

    const impulse = createImpulseResponse(ctx as never, 1.5, 2);

    expect(impulse.numberOfChannels).toBe(2);
    expect(impulse.length).toBe(Math.floor(mockSampleRate * 1.5));
    expect(impulse.sampleRate).toBe(mockSampleRate);
  });

  it('uses at least one sample for very short durations', () => {
    const ctx = {
      sampleRate: mockSampleRate,
      createBuffer: (channels: number, length: number, sampleRate: number) => ({
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => new Float32Array(length),
      }),
    };

    const impulse = createImpulseResponse(ctx as never, 0, 2);
    expect(impulse.length).toBe(1);
  });
});
