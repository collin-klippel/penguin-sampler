import React, { useState } from 'react';
import { Pressable, Text, StyleSheet, View, ActivityIndicator } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { COLORS, BANK_COLORS, FONTS } from '../constants/theme';
import { padActionButtonStyles } from './padActionButtonStyles';
import { useSampler } from '../store/SamplerContext';
import { assignSampleToPad } from '../audio/SampleBank';
import { padKey } from '../store/types';
import type { BankId } from '../constants/theme';

interface ImportButtonProps {
  padKey?: string;
  layout?: 'row' | 'column';
  disabled?: boolean;
}

export function ImportButton({ padKey: targetPadKey, layout = 'row', disabled = false }: ImportButtonProps) {
  const { state, dispatch } = useSampler();
  const { activeBank } = state;
  const [isLoading, setIsLoading] = useState(false);
  const accentColor = BANK_COLORS[activeBank] || '#ffffff';

  const handleImport = async () => {
    if (disabled) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['audio/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) return;

      setIsLoading(true);
      const file = result.assets[0];

      let bankId: BankId = activeBank;
      let targetPadIndex = 0;
      let key: string;

      if (targetPadKey) {
        const [parsedBankId, padIndexStr] = targetPadKey.split('-');
        bankId = parsedBankId as BankId;
        targetPadIndex = parseInt(padIndexStr, 10);
        key = targetPadKey;
      } else {
        let foundIndex = -1;
        for (let i = 0; i < 16; i++) {
          const padKeyStr = padKey(activeBank, i);
          if (!state.pads[padKeyStr]?.filePath) {
            foundIndex = i;
            break;
          }
        }
        targetPadIndex = foundIndex === -1 ? 0 : foundIndex;
        key = padKey(activeBank, targetPadIndex);
      }

      const config = await assignSampleToPad(file.uri, bankId, targetPadIndex);
      dispatch({ type: 'SET_PAD_CONFIG', padKey: key, config });
    } catch (err) {
      console.warn('Import failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Pressable
      onPress={handleImport}
      disabled={disabled || isLoading}
      style={[
        padActionButtonStyles.buttonBase,
        layout === 'column' && padActionButtonStyles.buttonFill,
        {
          borderColor: COLORS.border,
          opacity: disabled || isLoading ? 0.5 : 1,
        },
      ]}
      testID="import-button"
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={accentColor} testID="import-loading-spinner" />
      ) : (
        <>
          <View style={padActionButtonStyles.markerSlot}>
            <Text style={[padActionButtonStyles.markerIcon, { color: accentColor }]}>+</Text>
          </View>
          <Text style={[padActionButtonStyles.labelBase, styles.label]}>IMPORT</Text>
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
