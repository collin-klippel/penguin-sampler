import { Platform } from 'react-native';

export const COLORS = {
  background: '#ffffff',
  surface: '#f5f5f5',
  surfaceLight: '#eeeeee',
  border: '#d0d0d0',
  text: '#1a1a1a',
  textMuted: '#555555',
  textDim: '#777777',

  padEmpty: '#f0f0f0',
  padEmptyBorder: '#cccccc',

  recording: '#cc0000',
  recordingDim: '#ff6666',

  bankA: '#0066cc',
  bankB: '#9900cc',
  bankC: '#cc6600',
  bankD: '#009900',
} as const;

export const BANK_COLORS: Record<string, string> = {
  A: COLORS.bankA,
  B: COLORS.bankB,
  C: COLORS.bankC,
  D: COLORS.bankD,
};

export const BANK_IDS = ['A', 'B', 'C', 'D'] as const;
export type BankId = (typeof BANK_IDS)[number];

export const PADS_PER_BANK = 16;
export const PAD_COLUMNS = 4;
export const PAD_ROWS = 4;

export const BREAKPOINTS = {
  medium: 600,
  large: 1024,
} as const;

export const LAYOUT = {
  sidebarWidth: 240,
  contentPadding: 16,
  gridPadding: 8,
} as const;

export const FONTS = {
  mono: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  ui: Platform.OS === 'ios' ? 'System' : 'sans-serif',
} as const;
