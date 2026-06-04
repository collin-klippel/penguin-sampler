import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Platform,
  ScrollView,
  Animated,
  Pressable,
} from 'react-native';
import { PadGrid } from '../src/components/PadGrid';
import { BankSelector } from '../src/components/BankSelector';
import { SidebarPadSettings } from '../src/components/SidebarPadSettings';
import { useSampler } from '../src/store/SamplerContext';
import { loadBankSamples, getAllPadConfigs } from '../src/audio/SampleBank';
import { COLORS, BANK_COLORS, LAYOUT, FONTS } from '../src/constants/theme';
import { useBreakpoint } from '../src/hooks/useBreakpoint';

function Header({
  accentColor,
  compact,
}: {
  accentColor: string;
  compact?: boolean;
}) {
  return (
    <View style={[styles.header, compact && styles.headerCompact]} testID="app-header">
      <View style={styles.titleRow} testID="header-title-row">
        <Text style={styles.logo}>Penguin Sampler</Text>
      </View>
    </View>
  );
}

function CollapsibleSettingsPanel({
  isVisible,
  accentColor,
}: {
  isVisible: boolean;
  accentColor: string;
}) {
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: isVisible ? 1 : 0,
      useNativeDriver: false,
      speed: 20,
      bounciness: 4,
    }).start();
  }, [isVisible, slideAnim]);

  const maxHeight = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 720],
  });

  const opacity = slideAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.5, 1],
  });

  return (
    <Animated.View style={[styles.collapsiblePanel, { maxHeight, opacity }]}>
      <View style={styles.collapsibleInner}>
        <View style={styles.panelHandle} />
        <SidebarPadSettings compact />
      </View>
    </Animated.View>
  );
}

export default function SamplerScreen() {
  const { state, dispatch } = useSampler();
  const { activeBank, mostRecentlyInteractedPad } = state;
  const accentColor = BANK_COLORS[activeBank] || '#ffffff';
  const breakpoint = useBreakpoint();
  const isMedium = breakpoint === 'medium';
  const isLarge = breakpoint === 'large';
  const hasSelectedPad = !!mostRecentlyInteractedPad;

  useEffect(() => {
    (async () => {
      try {
        const configs = await getAllPadConfigs();
        if (Object.keys(configs).length > 0) {
          dispatch({ type: 'LOAD_PADS', pads: configs });
        }
        await loadBankSamples(activeBank);
      } catch (err) {
        console.warn('Failed to load initial samples:', err);
      }
    })();
  }, []);

  useEffect(() => {
    loadBankSamples(activeBank).catch((err) =>
      console.warn('Failed to load bank:', err)
    );
  }, [activeBank]);


  return (
    <SafeAreaView style={styles.safe} testID="sampler-screen">
      <View
        style={[
          styles.container,
          isMedium && styles.containerMedium,
          isLarge && styles.containerLarge,
        ]}
        testID="sampler-container"
      >
        {isLarge ? (
          <View style={styles.splitRow} testID="layout-split-row">
            <View style={styles.gridColumn} testID="grid-column">
              <View style={styles.desktopHeaderRow}>
                <Header accentColor={accentColor} compact />
              </View>
              <ScrollView
                style={styles.columnScroll}
                contentContainerStyle={styles.gridColumnContent}
              >
                <PadGrid />
              </ScrollView>
            </View>
            <View style={styles.sidebarColumn} testID="sidebar-column">
              <ScrollView style={styles.columnScroll} testID="sidebar">
                <View style={styles.sidebar}>
                  <BankSelector />
                  <View style={styles.settingsPanelLarge} testID="settings-panel-large">
                    <SidebarPadSettings compact />
                  </View>
                </View>
              </ScrollView>
            </View>
          </View>
        ) : (
          <View style={styles.mobileLayout} testID="mobile-layout">
            <View style={styles.topBar} testID="top-bar">
              <View style={styles.topBarLeft}>
                <Text style={styles.logo}>Penguin Sampler</Text>
                <Text style={[styles.subtitleInline, { color: accentColor }]}>SAMPLER</Text>
              </View>
              <View style={styles.topBarRight}>
                <BankSelector variant="horizontal" />
              </View>
            </View>

            <CollapsibleSettingsPanel
              isVisible={hasSelectedPad}
              accentColor={accentColor}
            />

            <ScrollView
              style={styles.gridScroll}
              contentContainerStyle={styles.gridScrollContent}
              testID="grid-area"
            >
              <PadGrid />
            </ScrollView>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
    ...(Platform.OS === 'web' ? { height: '100vh' as unknown as number } : null),
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    minHeight: 0,
    ...(Platform.OS === 'web' ? { height: '100%' as unknown as number } : null),
  },
  containerMedium: {
    alignSelf: 'center',
    width: '100%',
  },
  containerLarge: {
    alignSelf: 'center',
    width: '100%',
  },

  // --- Mobile layout ---
  mobileLayout: {
    flex: 1,
    minHeight: 0,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: LAYOUT.contentPadding,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  topBarRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  gridScroll: {
    flex: 1,
  },
  gridScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  collapsiblePanel: {
    overflow: 'hidden',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  collapsibleInner: {
    paddingTop: 4,
  },
  panelHandle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 4,
  },

  // --- Desktop layout ---
  splitRow: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 0,
  },
  gridColumn: {
    flex: 2,
    minHeight: 0,
    minWidth: 0,
  },
  sidebarColumn: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    maxWidth: 500,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
  },
  columnScroll: {
    flex: 1,
    minHeight: 0,
  },
  gridColumnContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: LAYOUT.contentPadding,
  },
  desktopHeaderRow: {
    paddingHorizontal: LAYOUT.contentPadding,
    paddingTop: Platform.OS === 'web' ? 16 : 8,
    paddingBottom: 4,
  },
  sidebar: {
    paddingHorizontal: LAYOUT.contentPadding,
    paddingTop: Platform.OS === 'web' ? 16 : 8,
    paddingBottom: 12,
    gap: 8,
  },
  settingsPanelLarge: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
  },

  // --- Shared typography ---
  header: {
    paddingHorizontal: LAYOUT.contentPadding,
    paddingTop: Platform.OS === 'web' ? 20 : 8,
    paddingBottom: 4,
  },
  headerCompact: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  logo: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    fontFamily: FONTS.mono,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.mono,
    letterSpacing: 3,
  },
  subtitleInline: {
    fontSize: 9,
    fontWeight: '600',
    fontFamily: FONTS.mono,
    letterSpacing: 2,
  },
});
