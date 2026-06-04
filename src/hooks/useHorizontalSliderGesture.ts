import { useCallback, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  type LayoutChangeEvent,
  type PointerEvent,
  type ViewStyle,
} from 'react-native';

interface UseHorizontalSliderGestureOptions {
  ratio: number;
  onRatioChange: (ratio: number) => void;
  disabled?: boolean;
}

function clampRatio(r: number): number {
  return Math.max(0, Math.min(1, r));
}

function getXFromNativeEvent(nativeEvent: {
  locationX?: number;
  offsetX?: number;
}): number | undefined {
  const x = nativeEvent.locationX ?? nativeEvent.offsetX;
  return typeof x === 'number' && Number.isFinite(x) ? x : undefined;
}

export function useHorizontalSliderGesture({
  ratio,
  onRatioChange,
  disabled = false,
}: UseHorizontalSliderGestureOptions) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const ratioAtGrant = useRef(0);
  const isPointerActive = useRef(false);

  const safeRatio =
    typeof ratio === 'number' && Number.isFinite(ratio) ? clampRatio(ratio) : 0;

  const applyRatioFromX = useCallback(
    (x: number | undefined, fallbackDx?: number) => {
      if (disabled || trackWidth === 0) return;
      if (x !== undefined) {
        onRatioChange(clampRatio(x / trackWidth));
        return;
      }
      if (fallbackDx !== undefined) {
        onRatioChange(clampRatio(ratioAtGrant.current + fallbackDx / trackWidth));
      }
    },
    [disabled, trackWidth, onRatioChange]
  );

  const beginGestureAtX = useCallback(
    (x: number | undefined) => {
      if (disabled) return;
      const resolved =
        x !== undefined && trackWidth > 0
          ? clampRatio(x / trackWidth)
          : safeRatio;
      ratioAtGrant.current = resolved;
      onRatioChange(resolved);
      setIsActive(true);
    },
    [disabled, trackWidth, safeRatio, onRatioChange]
  );

  const endGesture = useCallback(() => {
    setIsActive(false);
    isPointerActive.current = false;
  }, []);

  const panResponder = useMemo(
    () =>
      Platform.OS === 'web'
        ? null
        : PanResponder.create({
            onStartShouldSetPanResponder: () => !disabled,
            onMoveShouldSetPanResponder: () => !disabled,
            onPanResponderGrant: (evt) => {
              beginGestureAtX(getXFromNativeEvent(evt.nativeEvent));
            },
            onPanResponderMove: (evt, { dx }) => {
              applyRatioFromX(getXFromNativeEvent(evt.nativeEvent), dx);
            },
            onPanResponderRelease: endGesture,
            onPanResponderTerminate: endGesture,
          }),
    [disabled, beginGestureAtX, applyRatioFromX, endGesture]
  );

  const onPointerDown = useCallback(
    (evt: PointerEvent) => {
      if (disabled) return;
      const target = evt.currentTarget as unknown as HTMLElement;
      target?.setPointerCapture?.(evt.nativeEvent.pointerId);
      isPointerActive.current = true;
      beginGestureAtX(evt.nativeEvent.offsetX);
    },
    [disabled, beginGestureAtX]
  );

  const onPointerMove = useCallback(
    (evt: PointerEvent) => {
      if (disabled || !isPointerActive.current) return;
      applyRatioFromX(evt.nativeEvent.offsetX);
    },
    [disabled, applyRatioFromX]
  );

  const onPointerEnd = useCallback(
    (evt: PointerEvent) => {
      const target = evt.currentTarget as unknown as HTMLElement;
      target?.releasePointerCapture?.(evt.nativeEvent.pointerId);
      endGesture();
    },
    [endGesture]
  );

  const onLayout = useCallback((evt: LayoutChangeEvent) => {
    setTrackWidth(evt.nativeEvent.layout.width);
  }, []);

  const webTrackStyle: ViewStyle | undefined =
    Platform.OS === 'web'
      ? ({
          cursor: disabled ? 'default' : 'pointer',
          touchAction: 'none',
          userSelect: 'none',
        } as ViewStyle)
      : undefined;

  const trackProps = {
    onLayout,
    style: webTrackStyle,
    ...(Platform.OS === 'web' && !disabled
      ? {
          onPointerDown,
          onPointerMove,
          onPointerUp: onPointerEnd,
          onPointerCancel: onPointerEnd,
        }
      : {}),
    ...(panResponder && !disabled ? panResponder.panHandlers : {}),
  };

  return { isActive, trackWidth, trackProps };
}
