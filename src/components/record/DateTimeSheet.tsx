import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { GradientButton } from '@/components/ui/GradientButton';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { colors, fonts, MIN_TARGET, radius, space } from '@/theme';
import { formatLongDate, formatTime, MONTH_NAMES } from '@/utils/dates';
import { haptic } from '@/utils/haptics';
import { clampPart, composeMoment, earliestPickable, monthGrid, shiftMonth, twoDigits } from '@/utils/pickDate';

const { whenPicker: text } = strings;

/** On a screen shorter than this the time boxes go above the calendar, so they never end up below the visible part of the sheet. */
const SHORT_SCREEN = 720;
const DAY_HEIGHT = 42;
const DAY_DOT = 38;

type Props = {
  /** The time chosen before, or null while the time is automatic (the sheet then starts at the present moment). */
  value: number | null;
  /** The person confirmed this exact moment. */
  onApply: (moment: number) => void;
  /** The person went back to the automatic time (the moment the record is saved). */
  onUseNow: () => void;
  onClose: () => void;
};

/** One of the two time boxes: a typed number with a button on each side that steps it. */
function TimePart({
  label,
  value,
  onChangeText,
  onBlur,
  onLess,
  onMore,
  lessLabel,
  moreLabel,
}: {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  onBlur: () => void;
  onLess: () => void;
  onMore: () => void;
  lessLabel: string;
  moreLabel: string;
}) {
  return (
    <View style={styles.part}>
      <Pressable onPress={onLess} accessibilityRole="button" accessibilityLabel={lessLabel} hitSlop={4} style={styles.stepButton}>
        <Icon name="minus" size={18} color={colors.text} />
      </Pressable>
      <TextInput
        value={value}
        onChangeText={(next) => onChangeText(next.replace(/\D/g, '').slice(0, 2))}
        onBlur={onBlur}
        accessibilityLabel={label}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={2}
        selectTextOnFocus
        cursorColor={colors.aqua}
        selectionColor={colors.aqua}
        maxFontSizeMultiplier={1.3}
        style={styles.partInput}
      />
      <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={moreLabel} hitSlop={4} style={styles.stepButton}>
        <Icon name="plus" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

/**
 * A bottom sheet for choosing the date and time of an exam by hand: a month calendar (days after today are greyed out)
 * and an hour and minute box. Mount it only while it should be visible.
 */
export function DateTimeSheet({ value, onApply, onUseNow, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const shortScreen = screenHeight < SHORT_SCREEN;
  // "Now" is read once, when the sheet opens: it decides which days and times are still in the past.
  const [now] = useState(() => Date.now());
  const start = new Date(value ?? now);

  const [view, setView] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const [picked, setPicked] = useState({ year: start.getFullYear(), month: start.getMonth(), day: start.getDate() });
  const [hour, setHour] = useState(twoDigits(start.getHours()));
  const [minute, setMinute] = useState(twoDigits(start.getMinutes()));

  const today = new Date(now);
  const first = new Date(earliestPickable(now));
  const viewIndex = view.year * 12 + view.month;
  const atStart = viewIndex <= first.getFullYear() * 12 + first.getMonth();
  const atEnd = viewIndex >= today.getFullYear() * 12 + today.getMonth();

  const moment = composeMoment(picked.year, picked.month, picked.day, clampPart(hour, 23), clampPart(minute, 59));
  const inFuture = moment > now;

  function shift(delta: number) {
    haptic.select();
    setView((current) => shiftMonth(current.year, current.month, delta));
  }

  function stepHour(delta: number) {
    haptic.select();
    setHour(twoDigits(Math.min(23, Math.max(0, clampPart(hour, 23) + delta))));
  }

  function stepMinute(delta: number) {
    haptic.select();
    const current = clampPart(minute, 59);
    // Steps land on a multiple of five (so 12 goes to 15 or to 10), and stop at 00 and 55.
    const next = delta > 0 ? (Math.floor(current / 5) + 1) * 5 : (Math.ceil(current / 5) - 1) * 5;
    setMinute(twoDigits(Math.min(55, Math.max(0, next))));
  }

  function apply() {
    if (inFuture) {
      haptic.error();
      return;
    }
    Keyboard.dismiss();
    haptic.success();
    onApply(moment);
  }

  const rows = monthGrid(view.year, view.month);

  const calendarBlock = (
    <>
      <View style={styles.monthBar}>
        <Pressable
          onPress={() => shift(-1)}
          disabled={atStart}
          accessibilityRole="button"
          accessibilityLabel={text.previousMonth}
          accessibilityState={{ disabled: atStart }}
          style={[styles.monthButton, atStart && styles.off]}>
          <Icon name="chevron-left" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.monthTitle} accessibilityLiveRegion="polite">
          <AppText variant="heading" numberOfLines={1}>
            {MONTH_NAMES[view.month]} {view.year}
          </AppText>
        </View>
        <Pressable
          onPress={() => shift(1)}
          disabled={atEnd}
          accessibilityRole="button"
          accessibilityLabel={text.nextMonth}
          accessibilityState={{ disabled: atEnd }}
          style={[styles.monthButton, atEnd && styles.off]}>
          <Icon name="chevron-right" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View>
        <View style={styles.week}>
          {text.weekdays.map((letter, i) => (
            <View key={i} style={styles.cell}>
              <AppText variant="hud" color={colors.textSubtle}>
                {letter}
              </AppText>
            </View>
          ))}
        </View>
        {rows.map((row, r) => (
          <View key={r} style={styles.week}>
            {row.map((day, c) => {
              if (day === null) return <View key={c} style={styles.cell} />;
              const dayStart = composeMoment(view.year, view.month, day, 0, 0);
              const later = dayStart > now;
              const selected = picked.year === view.year && picked.month === view.month && picked.day === day;
              const isToday = today.getFullYear() === view.year && today.getMonth() === view.month && today.getDate() === day;
              return (
                <Pressable
                  key={c}
                  onPress={() => {
                    haptic.select();
                    setPicked({ year: view.year, month: view.month, day });
                  }}
                  disabled={later}
                  accessibilityRole="button"
                  accessibilityLabel={`${day} ${MONTH_NAMES[view.month]} ${view.year}`}
                  accessibilityState={{ selected, disabled: later }}
                  style={styles.cell}>
                  <View style={[styles.dayDot, isToday && !selected && styles.dayToday, selected && styles.daySelected]}>
                    <AppText
                      variant="bodyStrong"
                      color={selected ? colors.onBrand : later ? colors.textSubtle : colors.text}
                      style={[styles.dayText, later && styles.off]}>
                      {day}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </>
  );

  const timeBlock = (
    <>
      <View style={styles.time}>
        <View style={styles.timeLabel}>
          <Icon name="clock" size={16} color={colors.aqua} />
          <AppText variant="hud" color={colors.aqua}>
            {text.timeSection}
          </AppText>
        </View>
        <View style={styles.timeRow}>
          <TimePart
            label={text.hour}
            value={hour}
            onChangeText={setHour}
            onBlur={() => setHour(twoDigits(clampPart(hour, 23)))}
            onLess={() => stepHour(-1)}
            onMore={() => stepHour(1)}
            lessLabel={text.hourLess}
            moreLabel={text.hourMore}
          />
          <AppText variant="title" color={colors.textMuted}>
            :
          </AppText>
          <TimePart
            label={text.minute}
            value={minute}
            onChangeText={setMinute}
            onBlur={() => setMinute(twoDigits(clampPart(minute, 59)))}
            onLess={() => stepMinute(-1)}
            onMore={() => stepMinute(1)}
            lessLabel={text.minuteLess}
            moreLabel={text.minuteMore}
          />
        </View>
      </View>

      <View accessibilityLiveRegion="polite">
        {inFuture ? (
          <AppText variant="caption" color={colors.danger} style={styles.summary}>
            {text.future}
          </AppText>
        ) : (
          <AppText variant="bodyStrong" color={colors.aqua} style={styles.summary}>
            {formatLongDate(moment)} · {formatTime(moment)}
          </AppText>
        )}
      </View>
    </>
  );

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={text.close} />
        <View style={[styles.sheet, { paddingBottom: space.xl + insets.bottom }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <AppText variant="heading" style={styles.headerText} numberOfLines={2}>
              {text.title}
            </AppText>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={text.close} style={styles.iconButton}>
              <Icon name="x" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {shortScreen ? timeBlock : calendarBlock}
            {shortScreen ? calendarBlock : timeBlock}
          </ScrollView>

          <View style={styles.actions}>
            <GradientButton label={text.apply} icon="check" iconPosition="start" disabled={inFuture} onPress={apply} />
            <GradientButton variant="ghost" label={text.useNow} onPress={onUseNow} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#202122',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    padding: space.xl,
    gap: space.md,
    maxHeight: '94%',
    // On a wide screen (the web preview) the sheet stays phone-sized instead of stretching across it.
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  iconButton: { width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 0 },
  bodyContent: { gap: space.md, paddingBottom: 4 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  monthButton: {
    width: MIN_TARGET,
    height: MIN_TARGET,
    borderRadius: MIN_TARGET / 2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { flex: 1, alignItems: 'center' },
  off: { opacity: 0.35 },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: DAY_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  dayDot: { width: DAY_DOT, height: DAY_DOT, borderRadius: DAY_DOT / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  dayToday: { borderColor: colors.aquaLine },
  daySelected: { backgroundColor: colors.aqua, borderColor: colors.aqua },
  dayText: { textAlign: 'center' },
  time: { gap: space.sm },
  timeLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  part: {
    flex: 1,
    maxWidth: 170,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partInput: {
    flex: 1,
    minWidth: 44,
    height: 52,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: 22,
    color: colors.text,
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 0,
    paddingHorizontal: 0,
    includeFontPadding: false,
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
  summary: { textAlign: 'center', minHeight: 24 },
  actions: { gap: 12 },
});
