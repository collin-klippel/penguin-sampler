import {
  clampSemitones,
  semitonesToDetuneCents,
  semitonesToPlaybackRate,
  playbackRateToSemitones,
  semitonesToSliderRatio,
  sliderRatioToSemitones,
  formatPitchSemitones,
} from '../pitchUtils';

describe('pitchUtils', () => {
  it('converts semitones to detune cents', () => {
    expect(semitonesToDetuneCents(0)).toBe(0);
    expect(semitonesToDetuneCents(12)).toBe(1200);
    expect(semitonesToDetuneCents(-12)).toBe(-1200);
  });

  it('converts semitones to playback rate', () => {
    expect(semitonesToPlaybackRate(0)).toBeCloseTo(1);
    expect(semitonesToPlaybackRate(12)).toBeCloseTo(2);
    expect(semitonesToPlaybackRate(-12)).toBeCloseTo(0.5);
  });

  it('converts playback rate back to semitones', () => {
    expect(playbackRateToSemitones(2)).toBe(12);
    expect(playbackRateToSemitones(0.5)).toBe(-12);
    expect(playbackRateToSemitones(1)).toBe(0);
  });

  it('clamps semitones to -12..+12', () => {
    expect(clampSemitones(30)).toBe(12);
    expect(clampSemitones(-30)).toBe(-12);
    expect(clampSemitones(Number.NaN)).toBe(0);
  });

  it('maps semitones to slider ratio with 0.5 at center', () => {
    expect(semitonesToSliderRatio(0)).toBe(0.5);
    expect(semitonesToSliderRatio(-12)).toBe(0);
    expect(semitonesToSliderRatio(12)).toBe(1);
  });

  it('maps slider ratio back to semitones', () => {
    expect(sliderRatioToSemitones(0.5)).toBe(0);
    expect(sliderRatioToSemitones(0)).toBe(-12);
    expect(sliderRatioToSemitones(1)).toBe(12);
  });

  it('formats pitch display strings', () => {
    expect(formatPitchSemitones(7)).toBe('+7');
    expect(formatPitchSemitones(-3)).toBe('-3');
    expect(formatPitchSemitones(0)).toBe('0');
  });
});
