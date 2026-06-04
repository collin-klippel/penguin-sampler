import { StyleSheet } from 'react-native';
import { COLORS, FONTS } from '../constants/theme';

export const padActionButtonStyles = StyleSheet.create({
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: COLORS.surface,
    gap: 8,
  },
  buttonFill: {
    flex: 1,
    alignSelf: 'stretch',
    width: '100%',
  },
  slotFill: {
    flex: 1,
    minWidth: 0,
  },
  labelBase: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONTS.ui,
  },
  markerSlot: {
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerIcon: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 14,
  },
  recordDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
