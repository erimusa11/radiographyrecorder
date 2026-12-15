import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { colors, MIN_TARGET, radius, space } from '@/theme';
import type { ReportKind } from '@/types/reportDoc';
import { haptic } from '@/utils/haptics';

const KINDS: { key: ReportKind; icon: IconName }[] = [
  { key: 'doctors', icon: 'stethoscope' },
  { key: 'overview', icon: 'chart' },
  { key: 'exams', icon: 'film' },
  { key: 'patients', icon: 'users' },
  { key: 'categories', icon: 'tag' },
  { key: 'register', icon: 'calendar' },
  { key: 'stock', icon: 'package' },
];

/** The seven reports as a grid of tiles, all visible at once (a scrolling row would hide some of them). */
export function ReportPicker({ value, onChange }: { value: ReportKind; onChange: (kind: ReportKind) => void }) {
  return (
    <View style={styles.grid} accessibilityRole="tablist" accessibilityLabel={strings.reports.pickReport}>
      {KINDS.map(({ key, icon }) => {
        const selected = key === value;
        const label = strings.reports.kinds[key];
        return (
          <Pressable
            key={key}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            style={[styles.tile, selected && styles.tileSelected]}>
            <Icon name={icon} size={22} color={selected ? colors.aqua : colors.textMuted} strokeWidth={selected ? 2 : 1.75} />
            <AppText variant="label" color={selected ? colors.aqua : colors.textMuted} numberOfLines={1}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm + 2 },
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: MIN_TARGET + 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  tileSelected: { borderColor: colors.aquaLine, backgroundColor: colors.aquaSoft },
});
