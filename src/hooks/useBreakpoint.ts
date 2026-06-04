import { useWindowDimensions } from 'react-native';
import { BREAKPOINTS } from '../constants/theme';

export type Breakpoint = 'compact' | 'medium' | 'large';

export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  if (width >= BREAKPOINTS.large) return 'large';
  if (width >= BREAKPOINTS.medium) return 'medium';
  return 'compact';
}
