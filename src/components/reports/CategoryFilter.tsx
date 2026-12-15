import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { strings } from '@/constants/strings';
import { colors, MIN_TARGET, radius, space } from '@/theme';
import type { VisitType } from '@/types/record';
import { haptic } from '@/utils/haptics';
import { VISIT_OPTIONS } from '@/utils/visitTypes';

const { filter } = strings.reports;

/** null stands for "all of them". */
const CHOICES: readonly { key: VisitType | null; label: string }[] = [{ key: null, label: filter.all }, ...VISIT_OPTIONS];

/**
 * Narrows the report below to one category. Four chips in a wrapped grid rather than a sideways-scrolling row,
 * because a row that scrolls sideways would fight the swipe between the app's pages.
 */
export function CategoryFilter({ value, onChange }: { value: VisitType | null; onChange: (next: VisitType | null) => void }) {
  return (
    <View style={styles.wrap}>
      <AppText variant="hud" color={colors.textSubtle}>
        {filter.label}
      </AppText>
      <View role="radiogroup" aria-label={filter.label} style={styles.grid}>
        {CHOICES.map(({ key, label }) => {
          const selected = key === value;
          return (
            <Pressable
              key={key ?? 'all'}
              onPress={() => {
                if (selected) return;
                haptic.select();
                onChange(key);
              }}
              role="radio"
              aria-label={label}
              aria-checked={selected}
              style={[styles.chip, selected && styles.chipSelected]}>
              <AppText variant="label" color={selected ? colors.aqua : colors.textMuted} numberOfLines={1}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: MIN_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  chipSelected: { borderColor: colors.aquaLine, backgroundColor: colors.aquaSoft },
});
