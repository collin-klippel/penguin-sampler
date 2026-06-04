import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
} from 'react-native';
import { COLORS, BANK_COLORS, FONTS, LAYOUT } from '../constants/theme';
import { VolumeSlider } from './VolumeSlider';
import { useSampler } from '../store/SamplerContext';
import type { PadConfig } from '../store/types';
import { updatePadConfig, clearPadSample } from '../audio/SampleBank';
import { audioEngine } from '../audio/AudioEngine';
import { resetGatePadPlayback } from '../audio/gatePadPlayback';
import { RecordButton } from './RecordButton';
import { ImportButton } from './ImportButton';
import { DownloadButton } from './DownloadButton';
import { ClipTrimmer } from './ClipTrimmer';
import { FxChainPanel } from './FxChainPanel';
import { FxSlider } from './FxSlider';
import { padActionButtonStyles } from './padActionButtonStyles';
import {
  semitonesToSliderRatio,
  sliderRatioToSemitones,
  formatPitchSemitones,
} from '../audio/pitchUtils';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) {
    return '0:00';
  }
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

function formatTimePrecise(seconds: number): string {
  if (!Number.isFinite(seconds)) {
    return '0:00.000';
  }
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${minutes}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
}

export function SidebarPadSettings({ compact }: { compact?: boolean }) {
  const { state, dispatch } = useSampler();
  const { mostRecentlyInteractedPad, pads, activeBank, playingPads, padPlaybackInfo } = state;
  const accentColor = BANK_COLORS[activeBank] || '#ffffff';
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [waveformData, setWaveformData] = useState<number[] | null>(null);

  useEffect(() => {
    setIsConfirmingRemove(false);
  }, [mostRecentlyInteractedPad]);

  const padKey = mostRecentlyInteractedPad;
  const padConfig = padKey ? pads[padKey] : undefined;
  const hasSelectedPad = !!padKey && !!padConfig;
  const hasSample = hasSelectedPad && !!padConfig.filePath;

  const padLabel = hasSelectedPad
    ? `${padConfig.bankId}-${padConfig.padIndex + 1}`
    : '—';
  const isPlaying = padKey ? playingPads.has(padKey) : false;
  const playbackInfo = padKey ? padPlaybackInfo.get(padKey) : undefined;
  const bufferDuration = padKey ? (audioEngine.getBufferDuration(padKey) ?? 0) : 0;
  const displayDuration = playbackInfo?.duration ?? bufferDuration;
  const displayCurrentTime =
    isPlaying && playbackInfo
      ? playbackInfo.currentTime
      : padKey
        ? audioEngine.getPlaybackOffset(padKey)
        : 0;
  const volume = padConfig?.volume ?? 0.8;
  const loop = padConfig?.loop ?? false;
  const reverse = padConfig?.reverse ?? false;
  const gate = padConfig?.gate ?? false;
  const pitchSemitones = padConfig?.pitchSemitones ?? 0;
  const trimStart = padConfig?.trimStart ?? null;
  const trimEnd = padConfig?.trimEnd ?? null;

  useEffect(() => {
    if (padKey && hasSample) {
      setWaveformData(audioEngine.getWaveformData(padKey, 100));
    } else {
      setWaveformData(null);
    }
  }, [padKey, hasSample]);

  const updatePadField = (config: Partial<PadConfig>) => {
    if (!padKey || !hasSelectedPad || !config) return;
    dispatch({
      type: 'SET_PAD_CONFIG',
      padKey,
      config,
    });
    updatePadConfig(padKey, config);
  };

  const handleSeek = (seconds: number) => {
    if (!padKey || !hasSample) return;
    audioEngine.seekTo(padKey, seconds);
    const duration = audioEngine.getBufferDuration(padKey) ?? 0;
    dispatch({
      type: 'PAD_PLAYBACK_UPDATE',
      padKey,
      currentTime: seconds,
      duration,
    });
  };

  const handleVolumeChange = (newVolume: number) => {
    updatePadField({ volume: newVolume });
  };

  const handlePitchChange = (ratio: number) => {
    updatePadField({ pitchSemitones: sliderRatioToSemitones(ratio) });
  };

  const handleLoopToggle = () => {
    updatePadField({ loop: !loop });
  };

  const handleReverseToggle = () => {
    updatePadField({ reverse: !reverse });
  };

  const handleGateToggle = () => {
    if (padKey && hasSample) {
      resetGatePadPlayback(padKey, reverse, playingPads.has(padKey), dispatch);
    }
    updatePadField({ gate: !gate });
  };

  const handleTrimChange = (start: number, end: number) => {
    if (!padKey || !hasSample) return;
    updatePadField({ trimStart: start, trimEnd: end });
    audioEngine.setTrimPoints(padKey, start, end);
  };

  const handleTrimReset = () => {
    if (!padKey || !hasSample) return;
    updatePadField({ trimStart: null, trimEnd: null });
    audioEngine.setTrimPoints(padKey, null, null);
  };

  const handleConfirmRemove = async () => {
    if (!padKey || !padConfig || !hasSample) return;
    setIsRemoving(true);
    try {
      if (playingPads.has(padKey)) {
        audioEngine.stopPad(padKey);
        dispatch({ type: 'PAD_PLAY_STOP', padKey });
      }
      await clearPadSample(padConfig.bankId, padConfig.padIndex);
      dispatch({ type: 'CLEAR_PAD', padKey });
      setIsConfirmingRemove(false);
    } catch (err) {
      console.warn('Failed to remove sample:', err);
    } finally {
      setIsRemoving(false);
    }
  };

  const sampleName = padConfig?.displayName || 'this sample';

  return (
    <View style={[styles.container, compact && styles.containerCompact]} testID="sidebar-pad-settings">
      <View style={styles.header} testID="pad-settings-header">
        <Text style={styles.title}>PAD {padLabel}</Text>
        <View style={styles.sampleNameSlot}>
          {hasSample && padConfig?.displayName ? (
            <Text style={[styles.sampleName, { color: accentColor }]}>
              {padConfig.displayName}
            </Text>
          ) : !hasSelectedPad ? (
            <Text style={styles.hintText}>Tap a pad to edit</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.actionsSection} testID="pad-actions-section">
        <View style={padActionButtonStyles.slotFill}>
          <RecordButton
            padKey={padKey ?? undefined}
            layout="column"
            disabled={!hasSelectedPad}
          />
        </View>
        <View style={padActionButtonStyles.slotFill}>
          <ImportButton
            padKey={padKey ?? undefined}
            layout="column"
            disabled={!hasSelectedPad}
          />
        </View>
        <View style={padActionButtonStyles.slotFill}>
          <DownloadButton padKey={padKey ?? undefined} layout="column" />
        </View>
      </View>

      <View style={styles.removeSlot} testID="remove-sample-slot">
        {isConfirmingRemove && hasSample ? (
          <View style={styles.confirmBox} testID="remove-confirm-box">
            <Text style={styles.confirmText}>
              Remove "{sampleName}" from pad {padLabel}?
            </Text>
            <View style={styles.confirmRow}>
              <Pressable
                onPress={() => setIsConfirmingRemove(false)}
                disabled={isRemoving}
                style={[styles.confirmButton, styles.confirmCancel]}
                testID="remove-confirm-cancel"
              >
                <Text style={styles.confirmCancelText}>CANCEL</Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmRemove}
                disabled={isRemoving}
                style={[styles.confirmButton, styles.confirmRemove]}
                testID="remove-confirm-button"
              >
                <Text style={styles.confirmRemoveText}>
                  {isRemoving ? 'REMOVING...' : 'REMOVE'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => setIsConfirmingRemove(true)}
            disabled={!hasSample}
            style={[styles.removeLink, !hasSample && styles.removeLinkDisabled]}
            testID="remove-sample-button"
          >
            <Text style={[styles.removeLinkText, !hasSample && styles.removeLinkTextDisabled]}>
              Remove sample
            </Text>
          </Pressable>
        )}
      </View>

      <View style={styles.section} testID="pad-trim-section">
        <View
          style={[
            styles.progressContainer,
            { borderColor: accentColor + '40', backgroundColor: accentColor + '10' },
            !hasSample && styles.progressContainerDisabled,
          ]}
        >
          <View style={styles.sectionLabelRow}>
            <Text style={styles.sectionLabel}>TRIM</Text>
            {hasSample && (trimStart !== null || trimEnd !== null) && (
              <Pressable
                onPress={handleTrimReset}
                style={styles.resetLink}
                testID="trim-reset-button"
              >
                <Text style={[styles.resetLinkText, { color: accentColor }]}>RESET</Text>
              </Pressable>
            )}
          </View>
          <ClipTrimmer
            duration={displayDuration}
            trimStart={trimStart}
            trimEnd={trimEnd}
            currentTime={displayCurrentTime}
            onTrimChange={handleTrimChange}
            onSeek={handleSeek}
            accentColor={accentColor}
            disabled={!hasSample}
            waveformData={waveformData}
          />
          <View style={styles.trimFooterRow}>
            <Text style={styles.trimFooterLabel} testID="trim-start-label">
              IN {formatTimePrecise(trimStart ?? 0)}
            </Text>
            <Text style={styles.trimFooterCenter} testID="playback-progress-timer">
              {formatTime(displayCurrentTime)} / {formatTime(displayDuration)}
            </Text>
            <Text style={styles.trimFooterLabel} testID="trim-end-label">
              OUT {formatTimePrecise(trimEnd ?? displayDuration)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section} testID="pad-volume-section">
        <VolumeSlider
          value={volume}
          onChange={handleVolumeChange}
          accentColor={accentColor}
          disabled={!hasSelectedPad}
        />
      </View>

      <View style={styles.section} testID="pad-pitch-section">
        <FxSlider
          label="PITCH"
          value={semitonesToSliderRatio(pitchSemitones)}
          onChange={handlePitchChange}
          accentColor={accentColor}
          formatValue={(ratio) => formatPitchSemitones(sliderRatioToSemitones(ratio))}
          disabled={!hasSelectedPad}
        />
      </View>

      <View style={styles.section} testID="pad-loop-section">
        <View style={styles.toggleRow}>
          <Pressable
            onPress={handleLoopToggle}
            disabled={!hasSelectedPad}
            style={[
              styles.padSettingToggle,
              !hasSelectedPad && styles.padSettingToggleDisabled,
              {
                borderColor: loop ? accentColor : COLORS.border,
                backgroundColor: loop ? accentColor + '20' : COLORS.surface,
              },
            ]}
            testID="loop-toggle"
          >
            <Text style={styles.toggleLabel}>LOOP</Text>
            <Text
              style={[
                styles.toggleState,
                { color: loop ? accentColor : COLORS.textMuted },
              ]}
              testID="loop-toggle-state"
            >
              {loop ? 'ON' : 'OFF'}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleReverseToggle}
            disabled={!hasSelectedPad}
            style={[
              styles.padSettingToggle,
              !hasSelectedPad && styles.padSettingToggleDisabled,
              {
                borderColor: reverse ? accentColor : COLORS.border,
                backgroundColor: reverse ? accentColor + '20' : COLORS.surface,
              },
            ]}
            testID="reverse-toggle"
          >
            <Text style={styles.toggleLabel}>REV</Text>
            <Text
              style={[
                styles.toggleState,
                { color: reverse ? accentColor : COLORS.textMuted },
              ]}
              testID="reverse-toggle-state"
            >
              {reverse ? 'ON' : 'OFF'}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleGateToggle}
            disabled={!hasSelectedPad}
            style={[
              styles.padSettingToggle,
              !hasSelectedPad && styles.padSettingToggleDisabled,
              {
                borderColor: gate ? accentColor : COLORS.border,
                backgroundColor: gate ? accentColor + '20' : COLORS.surface,
              },
            ]}
            testID="gate-toggle"
          >
            <Text style={styles.toggleLabel}>GATE</Text>
            <Text
              style={[
                styles.toggleState,
                { color: gate ? accentColor : COLORS.textMuted },
              ]}
              testID="gate-toggle-state"
            >
              {gate ? 'ON' : 'OFF'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.section} testID="master-fx-section">
        <FxChainPanel />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  containerCompact: {
    paddingHorizontal: LAYOUT.gridPadding,
  },
  header: {
    marginBottom: 16,
  },
  actionsSection: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginBottom: 0,
  },
  title: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONTS.mono,
  },
  sampleNameSlot: {
    minHeight: 18,
    marginTop: 4,
  },
  sampleName: {
    fontSize: 12,
    fontFamily: FONTS.mono,
  },
  hintText: {
    fontSize: 13,
    fontFamily: FONTS.ui,
    color: COLORS.textDim,
  },
  section: {
    marginBottom: 16,
  },
  toggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  padSettingToggle: {
    flex: 1,
    minWidth: 80,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  padSettingToggleDisabled: {
    opacity: 0.5,
  },
  toggleState: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FONTS.mono,
    letterSpacing: 1,
  },
  toggleLabel: {
    color: COLORS.textDim,
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 1,
  },
  removeSlot: {
    minHeight: 44,
    marginTop: 4,
    marginBottom: 16,
  },
  removeLink: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  removeLinkDisabled: {
    opacity: 0.3,
  },
  removeLinkText: {
    color: COLORS.recording,
    fontSize: 13,
    fontWeight: '500',
    fontFamily: FONTS.ui,
  },
  removeLinkTextDisabled: {
    color: COLORS.textMuted,
  },
  confirmBox: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.recording + '40',
    backgroundColor: COLORS.recording + '10',
    gap: 10,
  },
  confirmText: {
    color: COLORS.text,
    fontSize: 13,
    textAlign: 'center',
    fontFamily: FONTS.ui,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 8,
  },
  confirmButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancel: {
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  confirmRemove: {
    borderColor: COLORS.recording + '60',
    backgroundColor: COLORS.recording + '20',
  },
  confirmCancelText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONTS.ui,
  },
  confirmRemoveText: {
    color: COLORS.recording,
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONTS.ui,
  },
  progressContainer: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    gap: 8,
  },
  progressContainerDisabled: {
    opacity: 0.5,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionLabel: {
    color: COLORS.textDim,
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 1,
  },
  resetLink: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  resetLinkText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 1,
  },
  trimFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  trimFooterLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontFamily: FONTS.mono,
  },
  trimFooterCenter: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: FONTS.mono,
    textAlign: 'center',
  },
});
