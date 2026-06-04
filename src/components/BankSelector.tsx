import React from 'react';
import { View, Pressable, Text, StyleSheet } from 'react-native';
import { COLORS, BANK_IDS, BANK_COLORS, FONTS } from '../constants/theme';
import { useSampler } from '../store/SamplerContext';
import { padKey } from '../store/types';
import { PADS_PER_BANK } from '../constants/theme';

type BankSelectorProps = {
  variant?: 'horizontal' | 'vertical';
};

export function BankSelector({ variant = 'horizontal' }: BankSelectorProps) {
  const { state, dispatch } = useSampler();
  const { activeBank, pads } = state;
  const isVertical = variant === 'vertical';

  const bankHasSamples = (bankId: string): boolean => {
    for (let i = 0; i < PADS_PER_BANK; i++) {
      if (pads[padKey(bankId, i)]?.filePath) return true;
    }
    return false;
  };

  return (
    <View style={[styles.container, isVertical && styles.containerVertical]} testID="bank-selector">
      <View style={[styles.banks, isVertical && styles.banksVertical]} testID="bank-buttons-container">
        {BANK_IDS.map((bankId) => {
          const isActive = activeBank === bankId;
          const color = BANK_COLORS[bankId];
          const hasSamples = bankHasSamples(bankId);

          return (
            <Pressable
              key={bankId}
              onPress={() => dispatch({ type: 'SET_BANK', bankId })}
              style={[
                styles.bankButton,
                isVertical && styles.bankButtonVertical,
                {
                  backgroundColor: isActive ? color + '30' : 'transparent',
                  borderColor: isActive ? color : COLORS.border,
                  borderWidth: isActive ? 2 : 1,
                },
              ]}
              testID={`bank-button-${bankId}`}
            >
              <Text
                style={[
                  styles.bankText,
                  { color: isActive ? color : COLORS.textMuted },
                ]}
              >
                {bankId}
              </Text>
              {hasSamples && (
                <View
                  style={[styles.indicator, { backgroundColor: color }]}
                  testID={`bank-indicator-${bankId}`}
                />
              )}
              {isActive && (
                <View style={[styles.underline, { backgroundColor: color }]} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  containerVertical: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  banks: {
    flexDirection: 'row',
    gap: 6,
  },
  banksVertical: {
    flexDirection: 'column',
  },
  bankButton: {
    minWidth: 44,
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bankButtonVertical: {
    paddingVertical: 10,
    width: '100%',
  },
  bankText: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: FONTS.mono,
  },
  indicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
  },
  underline: {
    position: 'absolute',
    bottom: 2,
    left: '25%',
    right: '25%',
    height: 2,
    borderRadius: 1,
  },
});
