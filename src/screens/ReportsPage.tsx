import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, RefreshControl, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { LungMark } from '@/components/brand/LungMark';
import { DoctorsReport } from '@/components/reports/DoctorsReport';
import { type PdfAction, PdfBar } from '@/components/reports/PdfBar';
import { DayStepper, MonthStepper, StatTile } from '@/components/reports/PeriodControls';
import { ReportBlocks } from '@/components/reports/ReportBlocks';
import { ReportPicker } from '@/components/reports/ReportPicker';
import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { GradientButton } from '@/components/ui/GradientButton';
import { strings } from '@/constants/strings';
import { useStock } from '@/context/StockContext';
import { type RecordRange, useRangeRecords } from '@/hooks/useRangeRecords';
import { downloadReportPdf, printReport } from '@/lib/reportPdf';
import { colors, space } from '@/theme';
import type { ReportDoc, ReportKind } from '@/types/reportDoc';
import { addDays, formatDate, formatWeekday, MONTH_NAMES, startOfDay } from '@/utils/dates';
import {
  buildDoctorsDoc,
  buildExamsDoc,
  buildOverviewDoc,
  buildPatientsDoc,
  buildRegisterDoc,
  buildStockDoc,
  type Period,
  periodLabel,
  periodTotals,
} from '@/utils/reportDocs';
import { buildReport, type Scope } from '@/utils/reports';

const { reports } = strings;

/** How many years back the month and day arrows can go. */
const YEARS_BACK = 5;

const PERIOD_KINDS: readonly ReportKind[] = ['doctors', 'overview', 'exams', 'patients'];

/** The Raporte tab: six reports, each with its own period, and a PDF of whatever is on the screen. */
export function ReportsPage({ active }: { active: boolean }) {
  const stockState = useStock();
  const { stock, buy, loaded: stockLoaded, status: stockStatus, error: stockError, load: loadStock, refresh: refreshStock } = stockState;
  // "Today" and the newest month come from here. A phone keeps the app alive overnight, so take the date again whenever
  // the app comes back to the front.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => subscription.remove();
  }, []);
  const today = startOfDay(now);
  const newest = new Date(now);
  const oldestDay = startOfDay(new Date(newest.getFullYear() - YEARS_BACK, 0, 1).getTime());

  const [kind, setKind] = useState<ReportKind>('doctors');
  const [year, setYear] = useState(newest.getFullYear());
  const [month, setMonth] = useState(newest.getMonth());
  const [scope, setScope] = useState<Scope>('month');
  const [day, setDay] = useState(today);
  const [pdfBusy, setPdfBusy] = useState<PdfAction | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const scroller = useRef<ScrollViewInstance>(null);

  // The stock lists are read the first time the stock report is shown.
  useEffect(() => {
    if (active && kind === 'stock') loadStock();
  }, [active, kind, loadStock]);

  // Year reports read the whole year once and share it; the register reads only its day.
  const range = useMemo<RecordRange | null>(() => {
    if (kind === 'stock') return null;
    if (kind === 'register') return { key: `day-${day}`, startMs: day, endMs: addDays(day, 1) };
    return { key: `year-${year}`, startMs: new Date(year, 0, 1).getTime(), endMs: new Date(year + 1, 0, 1).getTime() };
  }, [kind, year, day]);
  const { records, status, error, refreshing, reload } = useRangeRecords(range, active);

  const period = useMemo<Period>(() => ({ year, month, scope }), [year, month, scope]);
  const totals = useMemo(() => (records && PERIOD_KINDS.includes(kind) ? periodTotals(records, year, month) : null), [records, kind, year, month]);
  const report = useMemo(() => (records && kind === 'doctors' ? buildReport(records, year, month) : null), [records, kind, year, month]);

  const doc = useMemo<ReportDoc | null>(() => {
    switch (kind) {
      case 'doctors':
        return report ? buildDoctorsDoc(report, period) : null;
      case 'overview':
        return records ? buildOverviewDoc(records, period) : null;
      case 'exams':
        return records ? buildExamsDoc(records, period) : null;
      case 'patients':
        return records ? buildPatientsDoc(records, period) : null;
      case 'register':
        return records ? buildRegisterDoc(records, day) : null;
      case 'stock':
        return stockLoaded ? buildStockDoc(stock, buy, now) : null;
    }
  }, [kind, report, records, period, day, stockLoaded, stock, buy, now]);

  const atNewest = year === newest.getFullYear() && month === newest.getMonth();
  const atOldest = year === newest.getFullYear() - YEARS_BACK && month === 0;
  const label = periodLabel(period);
  const unit = kind === 'doctors' ? reports.referrals : reports.examsUnit;

  function shiftMonth(delta: number) {
    let nextYear = year;
    let nextMonth = month + delta;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setYear(nextYear);
    setMonth(nextMonth);
  }

  function shiftDay(delta: number) {
    setDay((current) => Math.min(today, Math.max(oldestDay, addDays(current, delta))));
  }

  function changeKind(next: ReportKind) {
    setKind(next);
    setPdfError(null);
    scroller.current?.scrollTo({ y: 0, animated: false });
  }

  async function runPdf(action: PdfAction) {
    if (!doc || doc.empty || pdfBusy) return;
    setPdfBusy(action);
    setPdfError(null);
    try {
      await (action === 'download' ? downloadReportPdf(doc) : printReport(doc));
    } catch (e) {
      if (__DEV__) console.warn('[pdf] could not make the PDF', e);
      setPdfError(reports.pdf.failed);
    } finally {
      setPdfBusy(null);
    }
  }

  // ── what to show under the controls
  let body;
  const failed = kind === 'stock' ? !stockLoaded && stockStatus === 'error' : status === 'error' && records === null;
  const waiting = kind === 'stock' ? !stockLoaded && !failed : records === null && !failed;
  if (failed) {
    body = (
      <View style={styles.state}>
        <Banner tone="error" message={(kind === 'stock' ? stockError : error) ?? strings.errors.loadFailed} />
        <GradientButton variant="ghost" label={reports.retry} onPress={kind === 'stock' ? refreshStock : reload} />
      </View>
    );
  } else if (waiting) {
    body = (
      <View style={styles.state}>
        <BrandLoader size={32} color={colors.aqua} />
        <AppText variant="caption" color={colors.textMuted}>
          {reports.loading}
        </AppText>
      </View>
    );
  } else if (totals && totals.year === 0) {
    body = <EmptyState text={reports.emptyYear(year)} />;
  } else if (doc?.empty) {
    const text = kind === 'register' ? reports.emptyDay(formatDate(day)) : kind === 'stock' ? reports.emptyStock : reports.emptyPeriod;
    body = <EmptyState text={text} />;
  } else if (kind === 'doctors' && report) {
    body = <DoctorsReport key={`${year}-${month}`} report={report} scope={scope} periodLabel={label} />;
  } else if (doc) {
    body = <ReportBlocks blocks={doc.blocks} />;
  }

  const refreshingNow = kind === 'stock' ? stockStatus === 'loading' && stockLoaded : refreshing;
  const onRefresh = kind === 'stock' ? refreshStock : reload;

  return (
    <View style={styles.flex}>
      <ScrollView
        ref={scroller}
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        refreshControl={<RefreshControl refreshing={refreshingNow} onRefresh={onRefresh} tintColor={colors.aqua} />}>
        <View style={styles.header}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LungMark width={44} variant="lit" />
          </View>
          <View style={styles.headerText}>
            <AppText variant="title" accessibilityRole="header">
              {reports.title}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {reports.hints[kind]}
            </AppText>
          </View>
        </View>

        <ReportPicker value={kind} onChange={changeKind} />

        {PERIOD_KINDS.includes(kind) ? (
          <>
            <MonthStepper year={year} month={month} atStart={atOldest} atEnd={atNewest} onShift={shiftMonth} />
            <View style={styles.tiles}>
              <StatTile
                label={reports.month}
                sub={MONTH_NAMES[month]}
                unit={unit}
                value={totals ? totals.month : null}
                selected={scope === 'month'}
                onPress={() => setScope('month')}
              />
              <StatTile
                label={reports.year}
                sub={String(year)}
                unit={unit}
                value={totals ? totals.year : null}
                selected={scope === 'year'}
                onPress={() => setScope('year')}
              />
            </View>
            <AppText variant="caption" color={colors.textSubtle} style={styles.pick}>
              {reports.pickPeriod}
            </AppText>
          </>
        ) : null}

        {kind === 'register' ? (
          <DayStepper
            weekday={formatWeekday(day)}
            date={formatDate(day)}
            atStart={day <= oldestDay}
            atEnd={day >= today}
            onShift={shiftDay}
            onToday={day === today ? undefined : () => setDay(today)}
          />
        ) : null}

        {pdfError ? <Banner tone="error" message={pdfError} /> : null}
        {body}
      </ScrollView>

      <PdfBar busy={pdfBusy} disabled={!doc || doc.empty} onAction={(action) => void runPdf(action)} />
    </View>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.state}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LungMark width={110} variant="ghost" />
      </View>
      <AppText variant="body" color={colors.textMuted} style={styles.center}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Room at the end so the last section is never hidden behind the floating PDF buttons.
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 120, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  tiles: { flexDirection: 'row', gap: space.md },
  pick: { textAlign: 'center', marginTop: -6 },
  state: { alignItems: 'center', gap: space.lg, paddingTop: 24 },
  center: { textAlign: 'center' },
});
