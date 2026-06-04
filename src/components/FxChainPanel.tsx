import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  ScrollView,
} from 'react-native';
import { COLORS, BANK_COLORS, FONTS } from '../constants/theme';
import { FxSlider } from './FxSlider';
import { useSampler } from '../store/SamplerContext';
import type { EffectConfig } from '../audio/effects/types';
import {
  EFFECT_REGISTRY,
  EFFECT_TYPES,
  createEffectConfig,
  getEffectDescriptor,
} from '../audio/effects/registry';

const FX_CONTENT_MAX_HEIGHT = 480;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getStatusLabel(chain: EffectConfig[]): string {
  const active = chain
    .filter((c) => c.enabled)
    .map((c) => EFFECT_REGISTRY[c.type]?.shortLabel ?? c.type.toUpperCase());
  return active.length > 0 ? active.join(' · ') : 'OFF';
}

function clampParam(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ---------------------------------------------------------------------------
// EffectRow — one effect in the chain
// ---------------------------------------------------------------------------

interface EffectRowProps {
  config: EffectConfig;
  index: number;
  total: number;
  accentColor: string;
  onToggle: () => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onParamChange: (paramId: string, value: number) => void;
}

function EffectRow({
  config,
  index,
  total,
  accentColor,
  onToggle,
  onRemove,
  onMoveUp,
  onMoveDown,
  onParamChange,
}: EffectRowProps) {
  const descriptor = getEffectDescriptor(config.type);
  if (!descriptor) return null;

  return (
    <View style={styles.effectRow} testID={`fx-effect-row-${config.id}`}>
      {/* Header: reorder | label | toggle | remove */}
      <View style={styles.effectHeader}>
        <View style={styles.reorderButtons}>
          <Pressable
            onPress={onMoveUp}
            disabled={index === 0}
            style={[styles.reorderBtn, index === 0 && styles.reorderBtnDisabled]}
            testID={`fx-move-up-${config.id}`}
          >
            <Text style={styles.reorderBtnText}>▲</Text>
          </Pressable>
          <Pressable
            onPress={onMoveDown}
            disabled={index === total - 1}
            style={[styles.reorderBtn, index === total - 1 && styles.reorderBtnDisabled]}
            testID={`fx-move-down-${config.id}`}
          >
            <Text style={styles.reorderBtnText}>▼</Text>
          </Pressable>
        </View>

        <Text style={styles.effectLabel}>{descriptor.label.toUpperCase()}</Text>

        <View style={styles.effectHeaderRight}>
          <Pressable
            onPress={onToggle}
            style={[
              styles.enableToggle,
              {
                borderColor: config.enabled ? accentColor : COLORS.border,
                backgroundColor: config.enabled ? accentColor + '20' : COLORS.surface,
              },
            ]}
            testID={`fx-toggle-${config.id}`}
          >
            <Text style={[styles.enableToggleText, { color: config.enabled ? accentColor : COLORS.textMuted }]}>
              {config.enabled ? 'ON' : 'OFF'}
            </Text>
          </Pressable>

          <Pressable
            onPress={onRemove}
            style={styles.removeBtn}
            testID={`fx-remove-${config.id}`}
          >
            <Text style={styles.removeBtnText}>✕</Text>
          </Pressable>
        </View>
      </View>

      {/* Param sliders */}
      <View style={[styles.paramSliders, !config.enabled && styles.paramSlidersDisabled]}>
        {descriptor.params.map((param) => {
          const raw = config.params[param.id] ?? param.defaultValue;
          const ratio = (clampParam(raw, param.min, param.max) - param.min) / (param.max - param.min);
          return (
            <FxSlider
              key={param.id}
              label={param.label}
              value={ratio}
              onChange={(newRatio) => {
                const newValue = param.min + newRatio * (param.max - param.min);
                onParamChange(param.id, newValue);
              }}
              accentColor={accentColor}
              formatValue={(r) => param.format(param.min + r * (param.max - param.min))}
              disabled={!config.enabled}
            />
          );
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// AddEffectPicker — inline strip of effect type buttons
// ---------------------------------------------------------------------------

interface AddEffectPickerProps {
  accentColor: string;
  onAdd: (type: string) => void;
}

function AddEffectPicker({ accentColor, onAdd }: AddEffectPickerProps) {
  return (
    <View style={styles.addPicker} testID="fx-add-picker">
      {EFFECT_TYPES.map((type) => {
        const descriptor = EFFECT_REGISTRY[type];
        return (
          <Pressable
            key={type}
            onPress={() => onAdd(type)}
            style={[styles.addPickerBtn, { borderColor: accentColor + '60' }]}
            testID={`fx-add-${type}`}
          >
            <Text style={[styles.addPickerBtnText, { color: accentColor }]}>
              + {descriptor.label.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// FxChainPanel
// ---------------------------------------------------------------------------

export function FxChainPanel() {
  const { state, dispatch } = useSampler();
  const { fxChain, activeBank } = state;
  const accentColor = BANK_COLORS[activeBank] || COLORS.text;
  const [expanded, setExpanded] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const expandAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(expandAnim, {
      toValue: expanded ? 1 : 0,
      useNativeDriver: false,
      speed: 20,
      bounciness: 4,
    }).start();
  }, [expanded, expandAnim]);

  const contentMaxHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, FX_CONTENT_MAX_HEIGHT],
  });

  const contentOpacity = expandAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.5, 1],
  });

  const statusLabel = getStatusLabel(fxChain);
  const hasActive = fxChain.some((c) => c.enabled);

  const handleToggle = (id: string) => {
    const cfg = fxChain.find((c) => c.id === id);
    if (!cfg) return;
    dispatch({ type: 'UPDATE_FX_EFFECT', id, patch: { enabled: !cfg.enabled } });
  };

  const handleRemove = (id: string) => {
    dispatch({ type: 'SET_FX_CHAIN', configs: fxChain.filter((c) => c.id !== id) });
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const next = [...fxChain];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    dispatch({ type: 'SET_FX_CHAIN', configs: next });
  };

  const handleMoveDown = (index: number) => {
    if (index === fxChain.length - 1) return;
    const next = [...fxChain];
    [next[index], next[index + 1]] = [next[index + 1], next[index]];
    dispatch({ type: 'SET_FX_CHAIN', configs: next });
  };

  const handleParamChange = (id: string, paramId: string, value: number) => {
    const cfg = fxChain.find((c) => c.id === id);
    if (!cfg) return;
    dispatch({
      type: 'UPDATE_FX_EFFECT',
      id,
      patch: { params: { [paramId]: value } },
    });
  };

  const handleAdd = (type: string) => {
    const config = createEffectConfig(type as never);
    // New effects default to enabled with zero mix so they're silent until dialed in.
    config.params.mix = 0;
    dispatch({ type: 'SET_FX_CHAIN', configs: [...fxChain, config] });
    setShowAddPicker(false);
  };

  return (
    <View style={styles.container} testID="fx-chain-panel">
      {/* Collapsed header */}
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        style={styles.headerRow}
        testID="fx-section-toggle"
      >
        <Text style={styles.title}>FX</Text>
        <View style={styles.headerRight}>
          <Text
            style={[styles.statusLabel, { color: hasActive ? accentColor : COLORS.textMuted }]}
            testID="fx-section-status"
          >
            {statusLabel}
          </Text>
          <Text style={styles.expandIcon} testID="fx-section-expand-icon">
            {expanded ? '−' : '+'}
          </Text>
        </View>
      </Pressable>

      {/* Expandable body */}
      <Animated.View
        style={[styles.collapsibleContent, { maxHeight: contentMaxHeight, opacity: contentOpacity }]}
        testID="fx-section-content"
      >
        <ScrollView
          style={styles.scrollArea}
          scrollEnabled
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.collapsibleInner}>
            {fxChain.length === 0 && (
              <Text style={styles.emptyHint}>No effects — tap + to add one.</Text>
            )}

            {fxChain.map((cfg, index) => (
              <EffectRow
                key={cfg.id}
                config={cfg}
                index={index}
                total={fxChain.length}
                accentColor={accentColor}
                onToggle={() => handleToggle(cfg.id)}
                onRemove={() => handleRemove(cfg.id)}
                onMoveUp={() => handleMoveUp(index)}
                onMoveDown={() => handleMoveDown(index)}
                onParamChange={(paramId, value) => handleParamChange(cfg.id, paramId, value)}
              />
            ))}

            {/* Add effect footer */}
            {showAddPicker ? (
              <AddEffectPicker accentColor={accentColor} onAdd={handleAdd} />
            ) : (
              <Pressable
                onPress={() => setShowAddPicker(true)}
                style={[styles.addEffectBtn, { borderColor: accentColor + '50' }]}
                testID="fx-add-effect-button"
              >
                <Text style={[styles.addEffectBtnText, { color: accentColor }]}>
                  + ADD EFFECT
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: COLORS.textDim,
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 2,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.mono,
    letterSpacing: 0.5,
  },
  expandIcon: {
    color: COLORS.textMuted,
    fontSize: 16,
    fontWeight: '600',
    fontFamily: FONTS.mono,
    width: 16,
    textAlign: 'center',
  },
  collapsibleContent: {
    overflow: 'hidden',
    paddingTop: 8,
  },
  scrollArea: {
    maxHeight: FX_CONTENT_MAX_HEIGHT,
  },
  collapsibleInner: {
    gap: 10,
    paddingBottom: 4,
  },
  // Effect row
  effectRow: {
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  effectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reorderButtons: {
    flexDirection: 'column',
    gap: 1,
  },
  reorderBtn: {
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  reorderBtnDisabled: {
    opacity: 0.25,
  },
  reorderBtnText: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontFamily: FONTS.mono,
  },
  effectLabel: {
    flex: 1,
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONTS.mono,
    letterSpacing: 1,
  },
  effectHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  enableToggle: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
  },
  enableToggleText: {
    fontSize: 10,
    fontWeight: '600',
    fontFamily: FONTS.mono,
  },
  removeBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  removeBtnText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.mono,
  },
  paramSliders: {
    gap: 4,
    paddingLeft: 28,
  },
  paramSlidersDisabled: {
    opacity: 0.45,
  },
  // Empty state
  emptyHint: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.ui,
    textAlign: 'center',
    paddingVertical: 8,
  },
  // Add effect
  addEffectBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: 2,
  },
  addEffectBtnText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 1,
  },
  addPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  addPickerBtn: {
    flex: 1,
    minWidth: 80,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: COLORS.surface,
  },
  addPickerBtnText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONTS.ui,
    letterSpacing: 1,
  },
});
