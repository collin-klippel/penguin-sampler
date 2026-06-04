import { audioBufferToWav } from '../wavEncode';

function createTestBuffer(
  length: number,
  sampleRate: number,
  channels: number
): AudioBuffer {
  const channelData = Array.from({ length: channels }, () => new Float32Array(length).fill(0.25));
  return {
    length,
    sampleRate,
    numberOfChannels: channels,
    duration: length / sampleRate,
    getChannelData: (channel: number) => channelData[channel],
  } as AudioBuffer;
}

describe('audioBufferToWav', () => {
  it('writes a valid WAV header and PCM data length', () => {
    const buffer = createTestBuffer(100, 44100, 2);
    const wav = audioBufferToWav(buffer);
    const view = new DataView(wav);

    expect(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))).toBe(
      'RIFF'
    );
    expect(String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11))).toBe(
      'WAVE'
    );
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(40, true)).toBe(400);
    expect(wav.byteLength).toBe(44 + 400);
  });
});
