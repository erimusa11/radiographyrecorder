import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Animated, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { strings } from '@/constants/strings';
import { colors, gradients } from '@/theme';
import { haptic } from '@/utils/haptics';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type TabKey = 'records' | 'reports' | 'stock';

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: 'records', label: strings.tabs.records, icon: 'users' },
  { key: 'reports', label: strings.tabs.reports, icon: 'chart' },
  { key: 'stock', label: strings.tabs.stock, icon: 'package' },
];

type Props = {
  active: TabKey;
  onChange: (key: TabKey) => void;
  /** Where the swipe is, counted in tabs (0 = first tab). The marker slides along with the finger; without it the marker just sits under the active tab. */
  progress?: Animated.AnimatedInterpolation<number>;
};

/** The bar at the bottom of the main pages. The page itself slides when a tab is pressed (see Pager). */
export function TabBar({ active, onChange, progress }: Props) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const tabWidth = width / TABS.length;
  const activeIndex = TABS.findIndex((tab) => tab.key === active);

  function open(key: TabKey) {
    if (key === active) return;
    haptic.select();
    onChange(key);
  }

  const x =
    progress && tabWidth > 0
      ? progress.interpolate({ inputRange: TABS.map((_, i) => i), outputRange: TABS.map((_, i) => i * tabWidth), extrapolate: 'clamp' })
      : activeIndex * tabWidth;

  return (
    <View
      style={[styles.bar, { paddingBottom: insets.bottom }]}
      accessibilityRole="tablist"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {tabWidth > 0 ? (
        <Animated.View style={[styles.marker, { width: tabWidth, transform: [{ translateX: x }] }]}>
          <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.indicator} />
        </Animated.View>
      ) : null}
      {TABS.map((tab) => {
        const selected = tab.key === active;
        return (
          <Pressable key={tab.key} onPress={() => open(tab.key)} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={tab.label} style={styles.tab}>
            <Icon name={tab.icon} size={22} color={selected ? colors.aqua : colors.textSubtle} strokeWidth={selected ? 2 : 1.75} />
            <AppText variant="label" color={selected ? colors.aqua : colors.textSubtle}>
              {tab.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#1B1C1D',
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  tab: { flex: 1, minHeight: 62, alignItems: 'center', justifyContent: 'center', gap: 2 },
  marker: { position: 'absolute', top: -1, left: 0, alignItems: 'center', pointerEvents: 'none' },
  indicator: { width: 44, height: 3, borderRadius: 2 },
});
