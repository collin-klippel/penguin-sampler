import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  PanResponder,
  Platform,
  type LayoutChangeEvent,
  type PointerEvent,
} from 'react-native';
import { COLORS } from '../constants/theme';

const HANDLE_WIDTH = 6;
const MIN_TRIM_DURATION = 0.05;

interface ClipTrimmerProps {
  duration: number;
  trimStart: number | null;
  trimEnd: number | null;
  currentTime: number;
  onTrimChange: (start: number, end: number) => void;
  onSeek?: (seconds: number) => void;
  accentColor: string;
  disabled?: boolean;
  waveformData?: number[] | null;
}

type ActiveHandle = 'start' | 'end' | 'seek' | null;

const SNAP_PX = 14;

export function ClipTrimmer({
  duration,
  trimStart,
  trimEnd,
  currentTime,
  onTrimChange,
  onSeek,
  accentColor,
  disabled = false,
  waveformData,
}: ClipTrimmerProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const activeHandleRef = useRef<ActiveHandle>(null);
  const isPointerDownRef = useRef(false);

  const isDisabled = disabled || duration <= 0;

  const effectiveStart = trimStart ?? 0;
  const effectiveEnd = trimEnd ?? duration;

  const startRatio = duration > 0 ? effectiveStart / duration : 0;
  const endRatio = duration > 0 ? effectiveEnd / duration : 1;
  const playheadRatio = duration > 0 ? Math.min(Math.max(0, currentTime / duration), 1) : 0;

  const startX = startRatio * trackWidth;
  const endX = endRatio * trackWidth;
  const playheadX = playheadRatio * trackWidth;

  const minGap = Math.max(MIN_TRIM_DURATION, duration * 0.005) / duration;

  const pickHandle = useCallback(
    (x: number): ActiveHandle => {
      if (trackWidth === 0) return null;
      const distStartPx = Math.abs(x - startX);
      const distEndPx = Math.abs(x - endX);
      if (distStartPx <= SNAP_PX) return 'start';
      if (distEndPx <= SNAP_PX) return 'end';
      return 'seek';
    },
    [trackWidth, startX, endX]
  );

  const applyHandleDrag = useCallback(
    (x: number) => {
      if (isDisabled || trackWidth === 0 || !activeHandleRef.current) return;
      const ratio = Math.max(0, Math.min(1, x / trackWidth));
      if (activeHandleRef.current === 'seek') {
        const seekSeconds = Math.max(effectiveStart, Math.min(effectiveEnd, ratio * duration));
        onSeek?.(seekSeconds);
        return;
      }
      if (activeHandleRef.current === 'start') {
        const newStart = ratio * duration;
        const clampedStart = Math.min(newStart, effectiveEnd - minGap * duration);
        onTrimChange(Math.max(0, clampedStart), effectiveEnd);
      } else {
        const newEnd = ratio * duration;
        const clampedEnd = Math.max(newEnd, effectiveStart + minGap * duration);
        onTrimChange(effectiveStart, Math.min(duration, clampedEnd));
      }
    },
    [isDisabled, trackWidth, duration, effectiveStart, effectiveEnd, minGap, onTrimChange, onSeek]
  );

  // PanResponder for native
  const panResponder = useMemo(
    () =>
      Platform.OS === 'web'
        ? null
        : PanResponder.create({
            onStartShouldSetPanResponder: () => !isDisabled,
            onMoveShouldSetPanResponder: () => !isDisabled,
            onPanResponderGrant: (evt) => {
              const x = evt.nativeEvent.locationX ?? 0;
              activeHandleRef.current = pickHandle(x);
              setIsActive(true);
              applyHandleDrag(x);
            },
            onPanResponderMove: (evt) => {
              applyHandleDrag(evt.nativeEvent.locationX ?? 0);
            },
            onPanResponderRelease: () => {
              activeHandleRef.current = null;
              setIsActive(false);
            },
            onPanResponderTerminate: () => {
              activeHandleRef.current = null;
              setIsActive(false);
            },
          }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDisabled, pickHandle, applyHandleDrag]
  );

  const onPointerDown = useCallback(
    (evt: PointerEvent) => {
      if (isDisabled) return;
      const target = evt.currentTarget as unknown as HTMLElement;
      target?.setPointerCapture?.(evt.nativeEvent.pointerId);
      isPointerDownRef.current = true;
      activeHandleRef.current = pickHandle(evt.nativeEvent.offsetX ?? 0);
      setIsActive(true);
      applyHandleDrag(evt.nativeEvent.offsetX ?? 0);
    },
    [isDisabled, pickHandle, applyHandleDrag]
  );

  const onPointerMove = useCallback(
    (evt: PointerEvent) => {
      if (isDisabled || !isPointerDownRef.current) return;
      applyHandleDrag(evt.nativeEvent.offsetX ?? 0);
    },
    [isDisabled, applyHandleDrag]
  );

  const onPointerEnd = useCallback(
    (evt: PointerEvent) => {
      const target = evt.currentTarget as unknown as HTMLElement;
      target?.releasePointerCapture?.(evt.nativeEvent.pointerId);
      isPointerDownRef.current = false;
      activeHandleRef.current = null;
      setIsActive(false);
    },
    []
  );

  const onLayout = useCallback((evt: LayoutChangeEvent) => {
    setTrackWidth(evt.nativeEvent.layout.width);
  }, []);

  const webStyle =
    Platform.OS === 'web' && !isDisabled
      ? ({
          cursor: 'ew-resize',
          touchAction: 'none',
          userSelect: 'none',
        } as object)
      : undefined;

  const gestureProps =
    Platform.OS === 'web'
      ? {
          onPointerDown,
          onPointerMove,
          onPointerUp: onPointerEnd,
          onPointerCancel: onPointerEnd,
        }
      : panResponder && !isDisabled
        ? panResponder.panHandlers
        : {};

  const handleOpacity = isActive ? 1 : 0.8;

  return (
    <View
      style={[styles.track, isDisabled && styles.trackDisabled, webStyle as object]}
      onLayout={onLayout}
      testID="clip-trimmer-track"
      {...gestureProps}
    >
      {/* Left dimmed region (before trim start) */}
      <View
        style={[styles.dimRegion, styles.pointerEventsNone, { width: startX }]}
        testID="clip-trimmer-dim-left"
      />

      {/* Active trim region */}
      <View
        style={[
          styles.activeRegion,
          styles.pointerEventsNone,
          {
            left: startX,
            width: Math.max(0, endX - startX),
            backgroundColor: accentColor + '30',
            borderColor: accentColor + '60',
          },
        ]}
        testID="clip-trimmer-active-region"
      />

      {/* Right dimmed region (after trim end) */}
      <View
        style={[
          styles.dimRegion,
          styles.pointerEventsNone,
          { position: 'absolute', right: 0, width: trackWidth - endX },
        ]}
        testID="clip-trimmer-dim-right"
      />

      {/* Waveform bars — rendered above dim/active overlays for visibility */}
      {waveformData && waveformData.length > 0 && (
        <View style={[styles.waveformRow, styles.pointerEventsNone]}>
          {waveformData.map((amp, i) => {
            const ratio = i / waveformData.length;
            const inTrim = ratio >= startRatio && ratio < endRatio;
            return (
              <View
                key={i}
                style={[
                  styles.waveformBar,
                  {
                    height: Math.max(2, amp * 36),
                    backgroundColor: inTrim ? accentColor + 'AA' : '#1a1a1a55',
                  },
                ]}
              />
            );
          })}
        </View>
      )}

      {/* Playhead */}
      {!isDisabled && trackWidth > 0 && (
        <View
          style={[
            styles.playhead,
            styles.pointerEventsNone,
            {
              left: Math.max(0, playheadX - 1),
              backgroundColor: accentColor,
            },
          ]}
          testID="clip-trimmer-playhead"
        />
      )}

      {/* Start handle */}
      {!isDisabled && trackWidth > 0 && (
        <View
          style={[
            styles.handle,
            styles.handleStart,
            styles.pointerEventsNone,
            {
              left: Math.max(0, startX - HANDLE_WIDTH / 2),
              backgroundColor: accentColor,
              opacity: handleOpacity,
            },
          ]}
          testID="clip-trimmer-handle-start"
        >
          <View style={[styles.handleNub, { backgroundColor: accentColor }]} />
        </View>
      )}

      {/* End handle */}
      {!isDisabled && trackWidth > 0 && (
        <View
          style={[
            styles.handle,
            styles.handleEnd,
            styles.pointerEventsNone,
            {
              left: Math.max(0, endX - HANDLE_WIDTH / 2),
              backgroundColor: accentColor,
              opacity: handleOpacity,
            },
          ]}
          testID="clip-trimmer-handle-end"
        >
          <View style={[styles.handleNub, { backgroundColor: accentColor }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 44,
    borderRadius: 6,
    backgroundColor: COLORS.border,
    position: 'relative',
    overflow: 'hidden',
  },
  trackDisabled: {
    opacity: 0.4,
  },
  pointerEventsNone: {
    pointerEvents: 'none',
  },
  dimRegion: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.background + 'CC',
  },
  activeRegion: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  playhead: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    width: 2,
    borderRadius: 1,
    opacity: 0.9,
  },
  handle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: HANDLE_WIDTH,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleStart: {},
  handleEnd: {},
  handleNub: {
    width: HANDLE_WIDTH,
    height: 16,
    borderRadius: 2,
  },
  waveformRow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  waveformBar: {
    flex: 1,
    marginHorizontal: 0.5,
    borderRadius: 1,
  },
});
