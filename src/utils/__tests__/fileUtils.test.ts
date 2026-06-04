import {
  buildExportFileName,
  extensionFromMimeType,
  getAudioMimeType,
  getWebSampleFilePath,
  isWebStoredSamplePath,
  parsePadKey,
} from '../fileUtils';

describe('fileUtils web sample paths', () => {
  it('parses pad keys into bank and index', () => {
    expect(parsePadKey('A-0')).toEqual({ bankId: 'A', padIndex: 0 });
    expect(parsePadKey('C-12')).toEqual({ bankId: 'C', padIndex: 12 });
  });

  it('creates stable web sample file paths', () => {
    expect(getWebSampleFilePath('B', 7)).toBe('web-sample://B/7');
  });

  it('detects persisted web sample paths', () => {
    expect(isWebStoredSamplePath('web-sample://A/0')).toBe(true);
    expect(isWebStoredSamplePath('blob:http://localhost:8081/abc')).toBe(true);
    expect(isWebStoredSamplePath('/var/mobile/sample.wav')).toBe(false);
  });
});

describe('buildExportFileName', () => {
  it('uses display name with extension from file name', () => {
    expect(
      buildExportFileName({
        bankId: 'A',
        padIndex: 0,
        displayName: 'kick',
        fileName: 'kick-loop.mp3',
        filePath: null,
      })
    ).toBe('kick.mp3');
  });

  it('falls back to file name when display name is missing', () => {
    expect(
      buildExportFileName({
        bankId: 'B',
        padIndex: 3,
        displayName: null,
        fileName: 'snare.wav',
        filePath: null,
      })
    ).toBe('snare.wav');
  });

  it('falls back to pad label with extension from file path', () => {
    expect(
      buildExportFileName({
        bankId: 'C',
        padIndex: 11,
        displayName: null,
        fileName: null,
        filePath: '/data/samples/C_11.m4a',
      })
    ).toBe('C-12.m4a');
  });
});

describe('extensionFromMimeType', () => {
  it('maps mime types to file extensions', () => {
    expect(extensionFromMimeType('audio/webm;codecs=opus')).toBe('webm');
    expect(extensionFromMimeType('audio/mpeg')).toBe('mp3');
  });
});

describe('getAudioMimeType', () => {
  it('maps common audio extensions', () => {
    expect(getAudioMimeType('wav')).toBe('audio/wav');
    expect(getAudioMimeType('mp3')).toBe('audio/mpeg');
    expect(getAudioMimeType('.m4a')).toBe('audio/mp4');
  });

  it('returns generic audio mime for unknown extensions', () => {
    expect(getAudioMimeType('xyz')).toBe('audio/*');
  });
});
