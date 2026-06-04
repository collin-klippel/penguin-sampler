import React, { useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS } from '../constants/theme';
import { useHorizontalSliderGesture } from '../hooks/useHorizontalSliderGesture';

interface PlaybackScrubberProps {
  value: number;
  duration: number;
  onSeek: (seconds: number) => void;
  accentColor: string;
  disabled?: boolean;
}

export function PlaybackScrubber({
  value,
  duration,
  onSeek,
  accentColor,
  disabled: propDisabled = false,
}: PlaybackScrubberProps) {
  const disabled = propDisabled || !(duration > 0);
  const safeValue =
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(1, value))
      : 0;

  const seekFromRatio = useCallback(
    (ratio: number) => {
      if (disabled) return;
      const clamped = Math.max(0, Math.min(1, ratio));
      onSeek(clamped * duration);
    },
    [disabled, duration, onSeek]
  );

  const { isActive, trackWidth, trackProps } = useHorizontalSliderGesture({
    ratio: safeValue,
    onRatioChange: seekFromRatio,
    disabled,
  });

  const { style: gestureStyle, ...gestureHandlers } = trackProps;
  const percentage = safeValue * 100;
  const thumbX = safeValue * trackWidth;

  return (
    <View
      style={[styles.track, disabled && styles.trackDisabled, gestureStyle]}
      testID="playback-scrubber-track"
      {...gestureHandlers}
    >
      <View
        style={[
          styles.filledTrack,
          styles.pointerEventsNone,
          {
            width: `${percentage}%`,
            backgroundColor: accentColor,
          },
        ]}
        testID="playback-scrubber-filled"
      />

      {!disabled && (
        <View
          style={[
            styles.thumb,
            styles.pointerEventsNone,
            {
              left: Math.max(0, thumbX - 6),
              backgroundColor: accentColor,
              opacity: isActive ? 1 : 0.85,
            },
          ]}
          testID="playback-scrubber-thumb"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 32,
    borderRadius: 6,
    backgroundColor: COLORS.border,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  trackDisabled: {
    opacity: 0.5,
  },
  filledTrack: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: '100%',
    borderRadius: 6,
  },
  pointerEventsNone: {
    pointerEvents: 'none',
  },
  thumb: {
    position: 'absolute',
    width: 12,
    height: 24,
    borderRadius: 3,
    top: 4,
  },
});
