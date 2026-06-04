import {
  toOriginalTimelinePosition,
  toReversedBufferOffset,
} from '../reverseBuffer';

describe('reverseBuffer mapping', () => {
  const duration = 10;

  it('maps original 0 to reversed buffer start', () => {
    expect(toReversedBufferOffset(0, duration)).toBe(0);
  });

  it('maps original seek position to reversed offset', () => {
    expect(toReversedBufferOffset(4, duration)).toBe(6);
  });

  it('maps reversed position back to original timeline', () => {
    expect(toOriginalTimelinePosition(0, duration)).toBe(10);
    expect(toOriginalTimelinePosition(6, duration)).toBe(4);
    expect(toOriginalTimelinePosition(10, duration)).toBe(0);
  });
});
