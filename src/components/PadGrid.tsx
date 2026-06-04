import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Pad } from './Pad';
import { useSampler } from '../store/SamplerContext';
import { audioEngine } from '../audio/AudioEngine';
import { resetGatePadPlayback } from '../audio/gatePadPlayback';
import { COLORS, FONTS, LAYOUT, PADS_PER_BANK, PAD_COLUMNS, BANK_COLORS } from '../constants/theme';
import { padKey } from '../store/types';
import { useBreakpoint } from '../hooks/useBreakpoint';

export function PadGrid() {
  const { state, dispatch } = useSampler();
  const { activeBank, pads, playingPads, recordingState, mostRecentlyInteractedPad } = state;
  const accentColor = BANK_COLORS[activeBank] || '#ffffff';
  const breakpoint = useBreakpoint();
  const pollFrameRef = useRef<number | null>(null);
  const pausedBySpacebar = useRef<string[]>([]);
  const [hintDismissed, setHintDismissed] = useState(false);
  
  const columns = breakpoint === 'compact' ? 2 : PAD_COLUMNS;

  const bankIsEmpty = (() => {
    for (let i = 0; i < PADS_PER_BANK; i++) {
      if (pads[padKey(activeBank, i)]?.filePath) return false;
    }
    return true;
  })();

  useEffect(() => {
    setHintDismissed(false);
  }, [activeBank]);

  const startPadPlayback = useCallback(
    (key: string) => {
      const padConfig = pads[key];
      audioEngine.setLoop(key, padConfig?.loop ?? false);
      audioEngine.setReverse(key, padConfig?.reverse ?? false);
      audioEngine.setPitchSemitones(key, padConfig?.pitchSemitones ?? 0);
      const started = audioEngine.triggerPad(key);
      if (started) {
        dispatch({ type: 'PAD_PLAY_START', padKey: key });
        audioEngine.onPlayEnd(key, () => {
          dispatch({ type: 'PAD_PLAY_STOP', padKey: key });
        });
      }
    },
    [dispatch, pads]
  );

  const stopPadPlayback = useCallback(
    (key: string) => {
      if (!playingPads.has(key)) return;
      audioEngine.stopPad(key);
      dispatch({ type: 'PAD_PLAY_STOP', padKey: key });
    },
    [dispatch, playingPads]
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.keyCode !== 32) return;
      event.preventDefault();

      if (playingPads.size > 0) {
        pausedBySpacebar.current = [...playingPads];
        audioEngine.stopAllPads();
      } else if (pausedBySpacebar.current.length > 0) {
        for (const key of pausedBySpacebar.current) {
          audioEngine.resetPlaybackOffset(key);
          const duration = audioEngine.getBufferDuration(key);
          if (duration !== null) {
            dispatch({
              type: 'PAD_PLAYBACK_UPDATE',
              padKey: key,
              currentTime: audioEngine.getPlaybackOffset(key),
              duration,
            });
          }
        }
        pausedBySpacebar.current = [];
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playingPads, startPadPlayback]);

  const resetGatePad = useCallback(
    (key: string) => {
      const padConfig = pads[key];
      resetGatePadPlayback(
        key,
        padConfig?.reverse ?? false,
        playingPads.has(key),
        dispatch
      );
    },
    [dispatch, pads, playingPads]
  );

  useEffect(() => {
    const poll = () => {
      for (const playingKey of playingPads) {
        const currentTime = audioEngine.getCurrentTime(playingKey);
        const duration = audioEngine.getBufferDuration(playingKey);

        if (currentTime !== null && duration !== null) {
          dispatch({
            type: 'PAD_PLAYBACK_UPDATE',
            padKey: playingKey,
            currentTime,
            duration,
          });
        }
      }

      if (playingPads.size > 0) {
        pollFrameRef.current = requestAnimationFrame(poll);
      }
    };

    if (playingPads.size > 0) {
      pollFrameRef.current = requestAnimationFrame(poll);
    }

    return () => {
      if (pollFrameRef.current !== null) {
        cancelAnimationFrame(pollFrameRef.current);
        pollFrameRef.current = null;
      }
    };
  }, [playingPads, dispatch]);

  const handlePadPressIn = useCallback(
    (index: number) => {
      const key = padKey(activeBank, index);
      const padConfig = pads[key];
      if (!padConfig?.gate || recordingState.isSelectingTarget) return;

      dispatch({ type: 'SET_MOST_RECENTLY_INTERACTED_PAD', padKey: key });

      if (!padConfig.filePath) return;

      resetGatePad(key);
      startPadPlayback(key);
    },
    [activeBank, pads, recordingState, dispatch, resetGatePad, startPadPlayback]
  );

  const handlePadPressOut = useCallback(
    (index: number) => {
      const key = padKey(activeBank, index);
      const padConfig = pads[key];
      if (!padConfig?.gate) return;

      resetGatePad(key);
    },
    [activeBank, pads, resetGatePad]
  );

  const handlePadPress = useCallback(
    (index: number) => {
      setHintDismissed(true);
      pausedBySpacebar.current = [];
      const key = padKey(activeBank, index);
      const padConfig = pads[key];

      if (recordingState.isSelectingTarget) {
        dispatch({ type: 'SELECT_RECORD_TARGET', padKey: key });
        return;
      }

      const isEmpty = !padConfig?.filePath;

      if (isEmpty && mostRecentlyInteractedPad === key) {
        dispatch({ type: 'SET_MOST_RECENTLY_INTERACTED_PAD', padKey: null });
        return;
      }

      if (!padConfig?.gate) {
        dispatch({ type: 'SET_MOST_RECENTLY_INTERACTED_PAD', padKey: key });
      }

      if (isEmpty || padConfig?.gate) return;

      if (playingPads.has(key)) {
        stopPadPlayback(key);
      } else {
        startPadPlayback(key);
      }
    },
    [activeBank, pads, playingPads, recordingState, mostRecentlyInteractedPad, dispatch, startPadPlayback, stopPadPlayback]
  );

  const handlePadLongPress = useCallback(
    (index: number) => {
      setHintDismissed(true);
      const key = padKey(activeBank, index);
      dispatch({ type: 'SELECT_PAD_SETTINGS', padKey: key });
      dispatch({ type: 'SET_MOST_RECENTLY_INTERACTED_PAD', padKey: key });
    },
    [activeBank, dispatch]
  );

  const rows: number[][] = [];
  for (let r = 0; r < PADS_PER_BANK / columns; r++) {
    const row: number[] = [];
    for (let c = 0; c < columns; c++) {
      row.push(r * columns + c);
    }
    rows.push(row);
  }

  const showEmptyHint = bankIsEmpty && !hintDismissed && !recordingState.isSelectingTarget;

  return (
    <View style={styles.grid} testID="pad-grid">
      {recordingState.isSelectingTarget && (
        <View style={styles.recordOverlay} testID="record-select-overlay">
          <View style={styles.recordBanner}>
            <View style={styles.recordDot} />
            <Text style={styles.recordBannerText}>Tap a pad to record to</Text>
          </View>
        </View>
      )}

      {rows.map((row, rowIdx) => (
        <View key={rowIdx} style={styles.row} testID={`pad-grid-row-${rowIdx}`}>
          {row.map((padIndex) => {
            const key = padKey(activeBank, padIndex);
            const padConfig = pads[key];
            const isLoaded = !!padConfig?.filePath;
            const isPlaying = playingPads.has(key);
            const isRecordTarget = recordingState.targetPadKey === key;
            const isSelectingRecordTarget = recordingState.isSelectingTarget;
            const isSelected = mostRecentlyInteractedPad === key;

            return (
              <Pad
                key={key}
                padIndex={padIndex}
                bankId={activeBank}
                displayName={padConfig?.displayName || null}
                isLoaded={isLoaded}
                isPlaying={isPlaying}
                isSelected={isSelected}
                isRecordTarget={isRecordTarget}
                isSelectingRecordTarget={isSelectingRecordTarget}
                accentColor={accentColor}
                onPress={() => handlePadPress(padIndex)}
                onPadPressIn={() => handlePadPressIn(padIndex)}
                onPadPressOut={() => handlePadPressOut(padIndex)}
                hapticsOnPressIn={!!padConfig?.gate}
                onLongPress={() => handlePadLongPress(padIndex)}
              />
            );
          })}
        </View>
      ))}

      {showEmptyHint && (
        <View
          style={styles.emptyHintOverlay}
          testID="empty-bank-hint"
        >
          <View style={styles.emptyHintBackdrop} />
          <View style={[styles.emptyHintBox, { borderColor: accentColor + '40' }]}>
            <Text style={[styles.emptyHintTitle, { color: accentColor }]}>
              Get started
            </Text>
            <Text style={styles.emptyHintText}>
              Tap a pad, then import or record a sample
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    padding: LAYOUT.gridPadding,
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
  },

  recordOverlay: {
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  recordBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    backgroundColor: COLORS.recording + '15',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.recording + '40',
  },
  recordDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.recording,
  },
  recordBannerText: {
    color: COLORS.recording,
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONTS.ui,
  },

  emptyHintOverlay: {
    ...(StyleSheet.absoluteFill as object),
    justifyContent: 'center',
    alignItems: 'center',
    pointerEvents: 'none',
  },
  emptyHintBackdrop: {
    ...(StyleSheet.absoluteFill as object),
    backgroundColor: COLORS.background + '80',
    pointerEvents: 'none',
  },
  emptyHintBox: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    gap: 8,
  },
  emptyHintTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONTS.ui,
  },
  emptyHintText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontFamily: FONTS.ui,
    textAlign: 'center',
  },
});
