import { defaultPadConfig, normalizePadConfig, padKey } from '../types';

describe('pad config types', () => {
  it('builds stable pad keys', () => {
    expect(padKey('A', 0)).toBe('A-0');
    expect(padKey('D', 15)).toBe('D-15');
  });

  it('normalizes pad configs', () => {
    const normalized = normalizePadConfig({
      bankId: 'A',
      padIndex: 0,
      fileName: 'kick.wav',
      displayName: 'kick',
      volume: 0.8,
      filePath: 'web-sample://A/0',
    });

    expect(normalized.bankId).toBe('A');
    expect(normalized.padIndex).toBe(0);
    expect(normalized.volume).toBe(0.8);
    expect(normalized.loop).toBe(false);
    expect(normalized.reverse).toBe(false);
    expect(normalized.gate).toBe(false);
    expect(normalized.pitchSemitones).toBe(0);
  });

  it('defaults loop to false for stored configs without loop', () => {
    const normalized = normalizePadConfig({
      bankId: 'B',
      padIndex: 3,
      fileName: 'hat.wav',
      displayName: 'hat',
      volume: 0.5,
      filePath: 'web-sample://B/3',
    });

    expect(normalized.loop).toBe(false);
  });

  it('defaults reverse to false for stored configs without reverse', () => {
    const normalized = normalizePadConfig({
      bankId: 'B',
      padIndex: 3,
      fileName: 'hat.wav',
      displayName: 'hat',
      volume: 0.5,
      filePath: 'web-sample://B/3',
    });

    expect(normalized.reverse).toBe(false);
  });

  it('defaults gate to false for stored configs without gate', () => {
    const normalized = normalizePadConfig({
      bankId: 'B',
      padIndex: 3,
      fileName: 'hat.wav',
      displayName: 'hat',
      volume: 0.5,
      filePath: 'web-sample://B/3',
    });

    expect(normalized.gate).toBe(false);
  });

  it('defaults pitchSemitones to 0 for stored configs without pitch', () => {
    const normalized = normalizePadConfig({
      bankId: 'B',
      padIndex: 3,
      fileName: 'hat.wav',
      displayName: 'hat',
      volume: 0.5,
      filePath: 'web-sample://B/3',
    });

    expect(normalized.pitchSemitones).toBe(0);
  });

  it('clamps pitchSemitones to -12..+12', () => {
    const normalized = normalizePadConfig({
      bankId: 'A',
      padIndex: 0,
      pitchSemitones: 30,
    });

    expect(normalized.pitchSemitones).toBe(12);
  });
});
