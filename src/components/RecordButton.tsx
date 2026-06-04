import React, { useEffect, useState, useRef } from 'react';
import { Pressable, Text, StyleSheet, View, Platform, Animated } from 'react-native';
import { COLORS, FONTS } from '../constants/theme';
import { padActionButtonStyles } from './padActionButtonStyles';
import { useSampler } from '../store/SamplerContext';
import { startRecording, stopRecording } from '../audio/Recorder';
import { assignSampleToPad } from '../audio/SampleBank';

const useNativeDriver = Platform.OS !== 'web';

interface RecordButtonProps {
  padKey?: string;
  layout?: 'row' | 'column';
  disabled?: boolean;
}

export function RecordButton({ padKey: fixedPadKey, layout = 'row', disabled = false }: RecordButtonProps) {
  const { state, dispatch } = useSampler();
  const { recordingState } = state;
  const [elapsed, setElapsed] = useState(0);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!recordingState.isRecording || !recordingState.startTime) return;

    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - recordingState.startTime!) / 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [recordingState.isRecording, recordingState.startTime]);

  useEffect(() => {
    if (recordingState.isRecording) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.4,
            duration: 600,
            useNativeDriver,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [recordingState.isRecording, pulseAnim]);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handlePress = async () => {
    if (disabled) return;
    if (recordingState.isRecording) {
      const result = await stopRecording();
      dispatch({ type: 'STOP_RECORDING' });
      setElapsed(0);

      if (result.status === 'success' && result.filePath && recordingState.targetPadKey) {
        const [bankId, padIndexStr] = recordingState.targetPadKey.split('-');
        const padIndex = parseInt(padIndexStr, 10);
        try {
          const config = await assignSampleToPad(result.filePath, bankId as any, padIndex);
          dispatch({
            type: 'SET_PAD_CONFIG',
            padKey: recordingState.targetPadKey,
            config,
          });
        } catch (err) {
          console.warn('Failed to assign recording:', err);
        }
      }
    } else if (fixedPadKey || recordingState.targetPadKey) {
      if (fixedPadKey) {
        dispatch({ type: 'SELECT_RECORD_TARGET', padKey: fixedPadKey });
      }
      const success = await startRecording();
      if (success) {
        dispatch({ type: 'START_RECORDING' });
      }
    } else {
      dispatch({ type: 'START_RECORD_SELECT' });
    }
  };

  const getButtonText = () => {
    if (recordingState.isRecording) return formatTime(elapsed);
    if (!fixedPadKey && recordingState.isSelectingTarget) return 'TAP PAD';
    return 'REC';
  };

  const isActive =
    recordingState.isRecording ||
    (!fixedPadKey && recordingState.isSelectingTarget) ||
    !!recordingState.targetPadKey;

  const isRecording = recordingState.isRecording;

  return (
    <View
      style={[
        styles.container,
        layout === 'column' && styles.containerColumn,
        layout === 'column' && styles.containerStretch,
      ]}
      testID="record-button-container"
    >
      <Animated.View
        style={[
          layout === 'column' && styles.animatedFill,
          { opacity: isRecording ? pulseAnim : 1 },
        ]}
        testID="record-button-animated"
      >
        <Pressable
          onPress={isRecording ? undefined : handlePress}
          disabled={disabled}
          style={[
            padActionButtonStyles.buttonBase,
            layout === 'column' && padActionButtonStyles.buttonFill,
            {
              backgroundColor: isActive ? COLORS.recording + '20' : COLORS.surface,
              borderColor: isActive ? COLORS.recording : COLORS.border,
              opacity: disabled ? 0.5 : 1,
            },
          ]}
          testID="record-button"
        >
          <View
            style={[
              padActionButtonStyles.recordDot,
              {
                backgroundColor: isActive ? COLORS.recording : COLORS.textDim,
              },
            ]}
            testID="record-button-dot"
          />
          <Text
            style={[
              padActionButtonStyles.labelBase,
              { color: isActive ? COLORS.recording : COLORS.textMuted },
            ]}
          >
            {getButtonText()}
          </Text>
        </Pressable>
      </Animated.View>

      {isRecording && (
        <Pressable
          onPress={handlePress}
          style={styles.stopButton}
          testID="record-stop-button"
        >
          <View style={styles.stopIcon} />
          <Text style={styles.stopText}>STOP</Text>
        </Pressable>
      )}

      {!isRecording && (isActive || recordingState.isSelectingTarget) && (
        <Pressable
          onPress={() => {
            dispatch({ type: 'CANCEL_RECORDING' });
            setElapsed(0);
          }}
          style={styles.cancelButton}
          testID="record-cancel-button"
        >
          <Text style={styles.cancelText}>CANCEL</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  containerColumn: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  containerStretch: {
    width: '100%',
  },
  animatedFill: {
    flex: 1,
    alignSelf: 'stretch',
  },
  stopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: COLORS.recording + '20',
    borderWidth: 1,
    borderColor: COLORS.recording,
  },
  stopIcon: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: COLORS.recording,
  },
  stopText: {
    color: COLORS.recording,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONTS.ui,
  },
  cancelButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FONTS.ui,
  },
});
