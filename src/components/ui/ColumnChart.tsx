import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, gradients } from '@/theme';
import type { ColumnItem } from '@/types/reportDoc';

import { AppText } from './AppText';

const PLOT_HEIGHT = 104;
/** With this many columns or fewer there is room to write each number above its column. */
const NUMBERS_UP_TO = 12;

function Column({ ratio, dimmed }: { ratio: number; dimmed: boolean }) {
  const reduce = useReducedMotion();
  const target = Math.min(1, Math.max(0, ratio));
  const grown = useSharedValue(reduce ? target : 0);

  useEffect(() => {
    grown.set(withTiming(target, { duration: reduce ? 0 : 650, easing: Easing.out(Easing.cubic) }));
  }, [target, reduce, grown]);

  const style = useAnimatedStyle(() => ({ height: grown.value * PLOT_HEIGHT }));
  return (
    <Animated.View style={[styles.bar, style, dimmed && styles.dimmed]}>
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** Vertical columns with the brand gradient: how many, per month or per day. One column can be singled out. */
export function ColumnChart({ items, label }: { items: readonly ColumnItem[]; label: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  const hasPick = items.some((item) => item.highlight);
  const numbers = items.length <= NUMBERS_UP_TO;
  // One sentence for screen readers instead of thirty columns to swipe through.
  const spoken = `${label}: ${items.map((item) => `${item.label} ${item.value}`).join(', ')}`;

  return (
    <View accessible accessibilityLabel={spoken}>
      <View style={styles.plot}>
        {items.map((item, index) => (
          <View key={index} style={styles.slot}>
            {numbers && item.value > 0 ? (
              <AppText variant="hud" color={hasPick && !item.highlight ? colors.textSubtle : colors.text} style={styles.number}>
                {item.value}
              </AppText>
            ) : null}
            <Column ratio={item.value > 0 ? Math.max(item.value / max, 0.04) : 0} dimmed={hasPick && !item.highlight} />
          </View>
        ))}
      </View>
      <View style={styles.axis} />
      <View style={styles.labels}>
        {items.map((item, index) => (
          <View key={index} style={styles.labelSlot}>
            {item.showLabel ? (
              <AppText variant="hud" color={item.highlight ? colors.aqua : colors.textSubtle} style={styles.label}>
                {item.label}
              </AppText>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { height: PLOT_HEIGHT + 18, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  number: { letterSpacing: 0, fontSize: 9, lineHeight: 14, marginBottom: 2 },
  bar: { width: '100%', maxWidth: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: 'hidden', minHeight: 0 },
  dimmed: { opacity: 0.5 },
  axis: { height: 1, backgroundColor: colors.lineStrong },
  labels: { flexDirection: 'row', gap: 3, paddingTop: 6 },
  labelSlot: { flex: 1, alignItems: 'center' },
  // Wider than its column, so "10" and "Shk" are never cut; the neighbours' labels are hidden when there is no room.
  label: { width: 30, textAlign: 'center', letterSpacing: 0, fontSize: 9, lineHeight: 13 },
});
