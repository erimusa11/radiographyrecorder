import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import type { BannerTone } from '@/components/ui/Banner';
import { Banner } from '@/components/ui/Banner';
import { GradientButton } from '@/components/ui/GradientButton';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { useStock } from '@/context/StockContext';
import { colors, MIN_TARGET, radius, space } from '@/theme';
import { dataErrorMessage } from '@/utils/dataErrors';
import { formatDayMonth } from '@/utils/dates';
import { haptic } from '@/utils/haptics';
import type { CatchUpPlan } from '@/utils/stockMoves';

const { catchUp: text } = strings;

/** The note at the top of the Stoku list: some old records have not been taken out of the stock yet. */
export function CatchUpCard({ plan, onOpen }: { plan: CatchUpPlan; onOpen: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Icon name="film" size={20} color={colors.warning} />
        <AppText variant="heading" style={styles.cardTitle}>
          {text.cardTitle}
        </AppText>
      </View>
      <AppText variant="caption" color={colors.textMuted}>
        {text.cardText(plan.records, plan.films)}
      </AppText>
      <GradientButton variant="ghost" label={text.cardButton} onPress={onOpen} />
    </View>
  );
}

type Props = {
  onClose: () => void;
  /** Called when the job is finished (taken out, or left as it is), with what to tell the person. */
  onDone: (tone: BannerTone, message: string) => void;
};

/**
 * What would be taken out of each product, before anything is: how many old records, how many films, and the quantity before and
 * after. "Zbrit nga stoku" does it; "Mos i zbrit" leaves the stock as it is and stops offering these records.
 * Mount it only while it should be visible.
 */
export function CatchUpSheet({ onClose, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const { catchUp: plan, applyCatchUp, declineCatchUp } = useStock();
  const [busy, setBusy] = useState<'apply' | 'decline' | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  async function handleApply() {
    if (busy || !plan) return;
    setBusy('apply');
    setBanner(null);
    setProgress({ done: 0, total: plan.records });
    try {
      const result = await applyCatchUp((done, total) => setProgress({ done, total }));
      if (result.error) {
        // What was done stays done; the rest is offered again.
        setBanner(result.records > 0 ? `${text.partial(result.records, plan.records)} ${dataErrorMessage(result.error)}` : dataErrorMessage(result.error));
        haptic.error();
        setBusy(null);
        return;
      }
      haptic.success();
      onDone('info', text.done(result.films));
    } catch (e) {
      setBanner(dataErrorMessage(e));
      haptic.error();
      setBusy(null);
    }
  }

  async function handleDecline() {
    if (busy || !plan) return;
    setBusy('decline');
    setBanner(null);
    try {
      await declineCatchUp();
      haptic.success();
      onDone('info', text.declined);
    } catch (e) {
      setBanner(dataErrorMessage(e));
      haptic.error();
      setBusy(null);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={busy ? undefined : onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={busy ? undefined : onClose} accessibilityRole="button" accessibilityLabel={text.close} />
        <View style={[styles.sheet, { paddingBottom: space.xl + insets.bottom }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <AppText variant="heading" style={styles.headerText} numberOfLines={2}>
              {text.title}
            </AppText>
            <Pressable onPress={onClose} disabled={busy !== null} hitSlop={8} accessibilityRole="button" accessibilityLabel={text.close} style={styles.iconButton}>
              <Icon name="x" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.lines} showsVerticalScrollIndicator={false}>
            {banner ? <Banner tone="error" message={banner} /> : null}
            <AppText variant="caption" color={colors.textMuted}>
              {text.intro}
            </AppText>
            {plan?.lines.map((line) => (
              <View key={line.item.id} style={styles.line}>
                <AppText variant="heading" numberOfLines={2}>
                  {line.item.name}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {text.line(line.entries.length, line.films)}
                </AppText>
                <AppText variant="caption" color={colors.textSubtle}>
                  {text.since(formatDayMonth(Math.max(line.item.createdAt, plan.since)))}
                </AppText>
                <View style={styles.change}>
                  <AppText variant="title" color={line.short > 0 ? colors.warning : colors.aqua}>
                    {text.change(line.item.quantity, line.after)}
                  </AppText>
                  {line.item.unit ? (
                    <AppText variant="caption" color={colors.textMuted}>
                      {line.item.unit}
                    </AppText>
                  ) : null}
                </View>
                {line.short > 0 ? (
                  <AppText variant="caption" color={colors.warning}>
                    {text.short(line.short)}
                  </AppText>
                ) : null}
              </View>
            ))}
          </ScrollView>

          <View style={styles.actions}>
            <GradientButton
              label={text.apply}
              loadingLabel={progress ? text.applying(progress.done, progress.total) : text.apply}
              loading={busy === 'apply'}
              disabled={busy === 'decline'}
              icon="check"
              iconPosition="start"
              onPress={handleApply}
            />
            <View style={styles.decline}>
              <GradientButton
                variant="ghost"
                label={text.decline}
                loadingLabel={text.declining}
                loading={busy === 'decline'}
                disabled={busy === 'apply'}
                onPress={handleDecline}
              />
              <AppText variant="caption" color={colors.textSubtle} style={styles.declineHint}>
                {text.declineHint}
              </AppText>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningLine,
    borderRadius: radius.lg + 2,
    padding: space.lg,
    gap: space.md,
    marginBottom: 4,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  cardTitle: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#202122',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    padding: space.xl,
    gap: space.lg,
    maxHeight: '92%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  iconButton: { width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 0 },
  lines: { gap: space.md, paddingBottom: 4 },
  line: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: 4,
  },
  change: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: 2 },
  actions: { gap: 16 },
  decline: { gap: 6 },
  declineHint: { textAlign: 'center' },
});
