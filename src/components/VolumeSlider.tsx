import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SLIDER_ROW } from '../constants/sliderLayout';
import { COLORS, FONTS } from '../constants/theme';
import { useHorizontalSliderGesture } from '../hooks/useHorizontalSliderGesture';

interface VolumeSliderProps {
  value: number;
  onChange: (value: number) => void;
  accentColor: string;
  disabled?: boolean;
}

export function VolumeSlider({ value, onChange, accentColor, disabled = false }: VolumeSliderProps) {
  const safeValue =
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.8;

  const { isActive, trackWidth, trackProps } = useHorizontalSliderGesture({
    ratio: safeValue,
    onRatioChange: onChange,
    disabled,
  });

  const { style: gestureStyle, ...gestureHandlers } = trackProps;
  const thumbX = safeValue * trackWidth;
  const percentage = Math.round(safeValue * 100);

  return (
    <View style={styles.container} testID="volume-slider">
      <Text style={styles.label}>VOL</Text>
      <View
        style={[styles.track, disabled && styles.trackDisabled, gestureStyle]}
        testID="volume-slider-track"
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
          testID="volume-slider-filled"
        />

        <View
          style={[
            styles.thumb,
            styles.pointerEventsNone,
            {
              left: thumbX - 7,
              backgroundColor: accentColor,
              opacity: isActive ? 1 : 0.85,
            },
          ]}
          testID="volume-slider-thumb"
        />
      </View>
      <Text style={styles.value}>{percentage}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SLIDER_ROW.gap,
  },
  label: {
    color: COLORS.textDim,
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 1,
    width: SLIDER_ROW.labelWidth,
  },
  trackDisabled: {
    opacity: 0.5,
  },
  track: {
    flex: 1,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 6,
    position: 'relative',
    overflow: 'hidden',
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
    width: 14,
    height: 26,
    borderRadius: 3,
    top: 3,
  },
  value: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.mono,
    width: SLIDER_ROW.valueWidth,
    textAlign: 'right',
  },
});
