import React, { useRef, useCallback, useEffect } from 'react';
import {
  Pressable,
  Text,
  StyleSheet,
  Platform,
  Animated,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, FONTS } from '../constants/theme';
import { truncateName } from '../utils/fileUtils';

const useNativeDriver = Platform.OS !== 'web';

interface PadProps {
  padIndex: number;
  bankId: string;
  displayName: string | null;
  isLoaded: boolean;
  isPlaying: boolean;
  isSelected: boolean;
  isRecordTarget: boolean;
  isSelectingRecordTarget: boolean;
  accentColor: string;
  onPress: () => void;
  onLongPress: () => void;
  onPadPressIn?: () => void;
  onPadPressOut?: () => void;
  hapticsOnPressIn?: boolean;
}

export function Pad({
  padIndex,
  bankId,
  displayName,
  isLoaded,
  isPlaying,
  isSelected,
  isRecordTarget,
  isSelectingRecordTarget,
  accentColor,
  onPress,
  onLongPress,
  onPadPressIn,
  onPadPressOut,
  hapticsOnPressIn = false,
}: PadProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const selectScaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isPlaying) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: false,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0,
            duration: 800,
            useNativeDriver: false,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(0);
    }
  }, [isPlaying, pulseAnim]);

  useEffect(() => {
    Animated.spring(selectScaleAnim, {
      toValue: isSelected ? 1.02 : 1,
      useNativeDriver,
      speed: 30,
      bounciness: 8,
    }).start();
  }, [isSelected, selectScaleAnim]);

  const handlePressIn = useCallback(() => {
    if (hapticsOnPressIn && Platform.OS === 'ios') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onPadPressIn?.();
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 0.93,
        useNativeDriver,
        speed: 50,
        bounciness: 4,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0.8,
        duration: 50,
        useNativeDriver,
      }),
    ]).start();
  }, [scaleAnim, opacityAnim, hapticsOnPressIn, onPadPressIn]);

  const handlePressOut = useCallback(() => {
    onPadPressOut?.();
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver,
        speed: 30,
        bounciness: 6,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver,
      }),
    ]).start();
  }, [scaleAnim, opacityAnim, onPadPressOut]);

  const handlePress = useCallback(() => {
    if (!hapticsOnPressIn && Platform.OS === 'ios') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onPress();
  }, [onPress, hapticsOnPressIn]);

  const padLabel = `${bankId}-${padIndex + 1}`;

  const borderColor = isRecordTarget
    ? COLORS.recording
    : isSelectingRecordTarget
      ? COLORS.recordingDim
      : isPlaying
        ? accentColor
        : isSelected
          ? accentColor
          : isLoaded
            ? accentColor + '60'
            : accentColor + '25';

  const borderWidth =
    isPlaying || isRecordTarget || isSelected ? 2 : 1;

  const staticBg = isPlaying
    ? accentColor + '20'
    : isSelected
      ? accentColor + '18'
      : isLoaded
        ? COLORS.surface
        : COLORS.padEmpty;

  const animatedBg = isPlaying
    ? pulseAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [accentColor + '15', accentColor + '30'],
      })
    : undefined;

  const labelColor = isLoaded ? accentColor + '80' : COLORS.textDim;

  return (
    <Animated.View
      style={[
        styles.padOuter,
        {
          transform: [
            { scale: Animated.multiply(scaleAnim, selectScaleAnim) },
          ],
          opacity: opacityAnim,
        },
      ]}
      testID={`pad-${bankId}-${padIndex}`}
    >
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        onLongPress={onLongPress}
        delayLongPress={400}
        style={[
          styles.pad,
          {
            borderColor,
            borderWidth,
            borderStyle: isLoaded ? 'solid' : 'dashed',
          },
          !isPlaying && { backgroundColor: staticBg },
        ]}
        testID={
          isSelected
            ? `pad-selected-${bankId}-${padIndex}`
            : `pad-pressable-${bankId}-${padIndex}`
        }
      >
        {isPlaying && animatedBg && (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: animatedBg,
                borderRadius: 11,
                pointerEvents: 'none',
              },
            ]}
          />
        )}

        <Text style={[styles.padLabel, { color: labelColor }]}>
          {padLabel}
        </Text>

        {!isLoaded && (
          <Text style={[styles.emptyIcon, { color: accentColor + '30' }]}>+</Text>
        )}

        {displayName && (
          <Text
            style={[
              styles.padName,
              { color: isPlaying ? accentColor : COLORS.textMuted },
            ]}
            numberOfLines={1}
          >
            {truncateName(displayName, 8)}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  padOuter: {
    flex: 1,
    aspectRatio: 1,
    margin: 4,
  },
  pad: {
    flex: 1,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 4,
    overflow: 'hidden',
  },
  padLabel: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    position: 'absolute',
    top: 6,
    left: 8,
  },
  padName: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    position: 'absolute',
    bottom: 6,
    textAlign: 'center',
  },
  emptyIcon: {
    fontSize: 24,
    fontWeight: '300',
    fontFamily: FONTS.ui,
  },
});
