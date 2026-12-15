import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { Bar, BarRow } from '@/components/ui/Bar';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { colors, fonts, MIN_TARGET, radius, space } from '@/theme';
import { countOf, type DoctorReport, type Report, type Scope, sortByScope, type Tally } from '@/utils/reports';

import { Panel } from './ReportBlocks';

const { reports } = strings;

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.sectionTitle}>
      <AppText variant="heading">{title}</AppText>
      {hint ? (
        <AppText variant="caption" color={colors.textMuted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** A small pill: a name and how many. */
function Chip({ item, scope }: { item: Tally; scope: Scope }) {
  return (
    <View style={styles.chip}>
      <AppText variant="caption" color={colors.text}>
        {item.label}
      </AppText>
      <AppText variant="caption" color={colors.aqua} style={styles.chipCount}>
        {countOf(item, scope)}
      </AppText>
    </View>
  );
}

/** Only what happened in the chosen period, biggest first. */
const inScope = <T extends Tally>(items: readonly T[], scope: Scope): T[] => sortByScope(items, scope).filter((item) => countOf(item, scope) > 0);

function DoctorCard({
  doctor,
  rank,
  scope,
  max,
  periodLabel,
  expanded,
  onToggle,
}: {
  doctor: DoctorReport;
  rank: number;
  scope: Scope;
  max: number;
  periodLabel: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const name = doctor.none ? reports.noDoctor : doctor.label;
  const value = countOf(doctor, scope);
  const combos = inScope(doctor.combos, scope);
  const exams = inScope(doctor.exams, scope);
  const films = inScope(doctor.films, scope);
  const comboMax = combos.length ? countOf(combos[0], scope) : 1;

  return (
    <View style={[styles.doctor, expanded && styles.doctorOpen]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${name}: ${reports.doctorTotals(doctor.month, doctor.year)}`}
        accessibilityHint={expanded ? reports.collapse : reports.expand}
        style={styles.doctorHead}>
        <View style={styles.rank}>
          <AppText variant="hud" color={colors.aqua} style={styles.rankText}>
            {rank}
          </AppText>
        </View>
        <View style={styles.doctorName}>
          <AppText variant="heading" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {reports.doctorTotals(doctor.month, doctor.year)}
          </AppText>
        </View>
        <AppText variant="title" color={value > 0 ? colors.aqua : colors.textSubtle}>
          {value}
        </AppText>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>

      <Bar ratio={value > 0 ? Math.max(value / max, 0.04) : 0} />

      {expanded ? (
        <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)} style={styles.detail}>
          <AppText variant="hud" color={colors.aqua}>
            {reports.sent}  ·  {periodLabel}
          </AppText>
          {combos.length === 0 ? (
            <AppText variant="caption" color={colors.textMuted}>
              {reports.nothingInPeriod}
            </AppText>
          ) : (
            <>
              <AppText variant="label" color={colors.textMuted}>
                {reports.combos}
              </AppText>
              <View style={styles.rows}>
                {combos.map((combo) => (
                  <BarRow key={combo.key} label={combo.label} value={countOf(combo, scope)} max={comboMax} />
                ))}
              </View>
              <AppText variant="label" color={colors.textMuted}>
                {reports.exams}
              </AppText>
              <View style={styles.chips}>
                {exams.map((item) => (
                  <Chip key={item.key} item={item} scope={scope} />
                ))}
              </View>
              <AppText variant="label" color={colors.textMuted}>
                {reports.films}
              </AppText>
              <View style={styles.chips}>
                {films.map((item) => (
                  <Chip key={item.key} item={item} scope={scope} />
                ))}
              </View>
            </>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

function TotalsPanel({ title, items, scope }: { title: string; items: Tally[]; scope: Scope }) {
  const list = inScope(items, scope);
  const max = list.length ? countOf(list[0], scope) : 1;
  return (
    <Panel title={title}>
      {list.length === 0 ? (
        <AppText variant="caption" color={colors.textMuted}>
          {reports.nothingInPeriod}
        </AppText>
      ) : (
        <View style={styles.rows}>
          {list.map((item) => (
            <BarRow key={item.key} label={item.label} value={countOf(item, scope)} max={max} />
          ))}
        </View>
      )}
    </Panel>
  );
}

/** How many patients each referring doctor sent, this month and this year, and what they sent. */
export function DoctorsReport({ report, scope, periodLabel }: { report: Report; scope: Scope; periodLabel: string }) {
  const [expanded, setExpanded] = useState<string | null>(null);

  const doctors = useMemo(() => {
    const sorted = sortByScope(report.doctors, scope);
    // The records with no doctor written always come last.
    return [...sorted.filter((d) => !d.none), ...sorted.filter((d) => d.none)];
  }, [report, scope]);
  const max = Math.max(1, ...doctors.map((d) => countOf(d, scope)));

  return (
    <>
      <SectionTitle title={reports.byDoctor} hint={reports.byDoctorHint} />
      <View style={styles.list}>
        {doctors.map((doctor, index) => (
          <DoctorCard
            key={doctor.key}
            doctor={doctor}
            rank={index + 1}
            scope={scope}
            max={max}
            periodLabel={periodLabel}
            expanded={expanded === doctor.key}
            onToggle={() => setExpanded((current) => (current === doctor.key ? null : doctor.key))}
          />
        ))}
      </View>

      <SectionTitle title={reports.overall} hint={periodLabel} />
      <TotalsPanel title={reports.exams} items={report.exams} scope={scope} />
      <TotalsPanel title={reports.films} items={report.films} scope={scope} />
    </>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { gap: 2, marginTop: space.sm },
  list: { gap: 12 },
  doctor: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: 12,
  },
  doctorOpen: { borderColor: colors.aquaLine },
  doctorHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TARGET },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.aquaLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { letterSpacing: 0, lineHeight: 16, fontSize: 11 },
  doctorName: { flex: 1 },
  detail: { gap: 10, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
  rows: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  chipCount: { fontFamily: fonts.semibold },
});
