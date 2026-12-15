import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { colors, fonts, gradients, MIN_TARGET, radius, space } from '@/theme';
import { MONTH_NAMES } from '@/utils/dates';

const { reports } = strings;

/** Round arrow buttons around a title: one step back, one step forward. */
function Stepper({
  title,
  caption,
  onPrevious,
  onNext,
  previousLabel,
  nextLabel,
  atStart,
  atEnd,
}: {
  title: string;
  caption: string;
  onPrevious: () => void;
  onNext: () => void;
  previousLabel: string;
  nextLabel: string;
  atStart: boolean;
  atEnd: boolean;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onPrevious}
        disabled={atStart}
        accessibilityRole="button"
        accessibilityLabel={previousLabel}
        accessibilityState={{ disabled: atStart }}
        style={[styles.step, atStart && styles.stepOff]}>
        <Icon name="chevron-left" size={22} color={colors.text} />
      </Pressable>
      <View style={styles.stepLabel} accessibilityLiveRegion="polite">
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
          {caption}
        </AppText>
      </View>
      <Pressable
        onPress={onNext}
        disabled={atEnd}
        accessibilityRole="button"
        accessibilityLabel={nextLabel}
        accessibilityState={{ disabled: atEnd }}
        style={[styles.step, atEnd && styles.stepOff]}>
        <Icon name="chevron-right" size={22} color={colors.text} />
      </Pressable>
    </View>
  );
}

export function MonthStepper({
  year,
  month,
  atStart,
  atEnd,
  onShift,
}: {
  year: number;
  month: number;
  atStart: boolean;
  atEnd: boolean;
  onShift: (delta: number) => void;
}) {
  return (
    <Stepper
      title={MONTH_NAMES[month]}
      caption={String(year)}
      onPrevious={() => onShift(-1)}
      onNext={() => onShift(1)}
      previousLabel={reports.previousMonth}
      nextLabel={reports.nextMonth}
      atStart={atStart}
      atEnd={atEnd}
    />
  );
}

export function DayStepper({
  weekday,
  date,
  atStart,
  atEnd,
  onShift,
  onToday,
}: {
  weekday: string;
  date: string;
  atStart: boolean;
  atEnd: boolean;
  onShift: (delta: number) => void;
  /** Present when the shown day is not today: a shortcut back. */
  onToday?: () => void;
}) {
  return (
    <View style={styles.dayBox}>
      <Stepper
        title={date}
        caption={weekday}
        onPrevious={() => onShift(-1)}
        onNext={() => onShift(1)}
        previousLabel={reports.previousDay}
        nextLabel={reports.nextDay}
        atStart={atStart}
        atEnd={atEnd}
      />
      {onToday ? (
        <Pressable onPress={onToday} accessibilityRole="button" accessibilityLabel={reports.toToday} hitSlop={8} style={styles.today}>
          <AppText variant="label" color={colors.aqua}>
            {reports.today}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A big number for one period. Tapping it chooses that period for the lists below. */
export function StatTile({
  label,
  sub,
  unit,
  value,
  selected,
  onPress,
}: {
  label: string;
  sub: string;
  unit: string;
  value: number | null;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label} ${sub}: ${value ?? 0} ${unit}`}
      style={[styles.tile, selected && styles.tileSelected]}>
      {selected ? <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.tileEdge} /> : null}
      <AppText variant="hud" color={selected ? colors.aqua : colors.textSubtle}>
        {label}  ·  {sub}
      </AppText>
      <AppText variant="display" color={colors.text} style={styles.tileValue}>
        {value ?? '–'}
      </AppText>
      <AppText variant="caption" color={selected ? colors.text : colors.textMuted}>
        {unit}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  step: {
    width: MIN_TARGET,
    height: MIN_TARGET,
    borderRadius: MIN_TARGET / 2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepOff: { opacity: 0.3 },
  stepLabel: { flex: 1, alignItems: 'center' },
  dayBox: { gap: space.sm },
  today: {
    alignSelf: 'center',
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.aquaLine,
    backgroundColor: colors.aquaSoft,
  },
  tile: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingTop: space.lg + 2,
    paddingBottom: space.lg,
    gap: 2,
    overflow: 'hidden',
  },
  tileSelected: { borderColor: colors.aquaLine, backgroundColor: colors.aquaSoft },
  tileEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
  tileValue: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 54 },
});
