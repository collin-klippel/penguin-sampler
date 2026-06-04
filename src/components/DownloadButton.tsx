import React, { useState } from 'react';
import { Pressable, Text, StyleSheet, View, ActivityIndicator } from 'react-native';
import { COLORS, BANK_COLORS, FONTS } from '../constants/theme';
import { padActionButtonStyles } from './padActionButtonStyles';
import { useSampler } from '../store/SamplerContext';
import { exportPadSample } from '../utils/fileUtils';

interface DownloadButtonProps {
  padKey?: string;
  layout?: 'row' | 'column';
}

export function DownloadButton({ padKey: targetPadKey, layout = 'row' }: DownloadButtonProps) {
  const { state } = useSampler();
  const { activeBank, mostRecentlyInteractedPad, pads } = state;
  const [isLoading, setIsLoading] = useState(false);
  const accentColor = BANK_COLORS[activeBank] || '#ffffff';

  const key = targetPadKey ?? mostRecentlyInteractedPad;
  const padConfig = key ? pads[key] : undefined;
  const hasSample = !!padConfig?.filePath;
  const disabled = isLoading || !hasSample || !padConfig;

  const handleDownload = async () => {
    if (!padConfig?.filePath) return;

    try {
      setIsLoading(true);
      await exportPadSample(padConfig);
    } catch (err) {
      console.warn('Download failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Pressable
      onPress={handleDownload}
      disabled={disabled}
      style={[
        padActionButtonStyles.buttonBase,
        layout === 'column' && padActionButtonStyles.buttonFill,
        {
          borderColor: COLORS.border,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
      testID="download-button"
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={accentColor} testID="download-loading-spinner" />
      ) : (
        <>
          <View style={padActionButtonStyles.markerSlot}>
            <Text style={[padActionButtonStyles.markerIcon, { color: accentColor }]}>↓</Text>
          </View>
          <Text style={[padActionButtonStyles.labelBase, styles.label]}>DOWNLOAD</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: {
    color: COLORS.textMuted,
    fontFamily: FONTS.ui,
  },
});
