export const MIN_PITCH_SEMITONES = -12;
export const MAX_PITCH_SEMITONES = 12;

export function clampSemitones(semitones: number): number {
  if (!Number.isFinite(semitones)) return 0;
  return Math.max(MIN_PITCH_SEMITONES, Math.min(MAX_PITCH_SEMITONES, Math.round(semitones)));
}

export function semitonesToDetuneCents(semitones: number): number {
  return clampSemitones(semitones) * 100;
}

export function semitonesToPlaybackRate(semitones: number): number {
  return 2 ** (clampSemitones(semitones) / 12);
}

export function playbackRateToSemitones(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return clampSemitones(Math.round(12 * Math.log2(rate)));
}

export function semitonesToSliderRatio(semitones: number): number {
  const clamped = clampSemitones(semitones);
  return (clamped - MIN_PITCH_SEMITONES) / (MAX_PITCH_SEMITONES - MIN_PITCH_SEMITONES);
}

export function sliderRatioToSemitones(ratio: number): number {
  const clampedRatio = Math.max(0, Math.min(1, ratio));
  const semitones =
    MIN_PITCH_SEMITONES + clampedRatio * (MAX_PITCH_SEMITONES - MIN_PITCH_SEMITONES);
  return clampSemitones(semitones);
}

export function formatPitchSemitones(semitones: number): string {
  const clamped = clampSemitones(semitones);
  if (clamped > 0) return `+${clamped}`;
  return `${clamped}`;
}
