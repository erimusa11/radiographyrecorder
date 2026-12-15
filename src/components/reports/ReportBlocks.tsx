import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BarRow } from '@/components/ui/Bar';
import { ColumnChart } from '@/components/ui/ColumnChart';
import { colors, fonts, radius, space } from '@/theme';
import type { ReportBlock, StatItem, TableRow } from '@/types/reportDoc';

/** The surface every report section sits on. */
export function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <AppText variant="hud" color={colors.aqua}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textMuted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function StatGrid({ items }: { items: readonly StatItem[] }) {
  return (
    <View style={styles.stats}>
      {items.map((item) => (
        <View key={item.label} style={styles.stat} accessible accessibilityLabel={`${item.label}: ${item.value}${item.sub ? `, ${item.sub}` : ''}`}>
          <AppText variant="hud" color={colors.textSubtle} numberOfLines={2}>
            {item.label}
          </AppText>
          <AppText variant="title" color={colors.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.statValue}>
            {item.value}
          </AppText>
          {item.sub ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {item.sub}
            </AppText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const toneColor = (tone: TableRow['tone']) => (tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.aqua);

function Rows({ rows }: { rows: readonly TableRow[] }) {
  return (
    <View>
      {rows.map((row, index) => (
        <View key={index} style={[styles.row, index > 0 && styles.rowDivider]} accessible accessibilityLabel={[row.lead, row.title, row.meta].filter(Boolean).join(', ')}>
          {row.lead !== undefined ? (
            <View style={styles.lead}>
              <AppText variant="label" color={toneColor(row.tone)} style={styles.leadText}>
                {row.lead}
              </AppText>
            </View>
          ) : null}
          <View style={styles.rowText}>
            <AppText variant="bodyStrong" numberOfLines={2}>
              {row.title}
            </AppText>
            {row.meta ? (
              <AppText variant="caption" color={row.tone ? toneColor(row.tone) : colors.textMuted}>
                {row.meta}
              </AppText>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function Block({ block }: { block: ReportBlock }) {
  switch (block.kind) {
    case 'stats':
      return <StatGrid items={block.items} />;
    case 'bars': {
      const max = Math.max(1, ...block.rows.map((row) => row.value));
      return (
        <Panel title={block.title} subtitle={block.subtitle}>
          <View style={styles.bars}>
            {block.rows.map((row, index) => (
              <BarRow key={`${row.label}-${index}`} label={row.label} value={row.value} max={max} display={row.display} />
            ))}
          </View>
        </Panel>
      );
    }
    case 'columns':
      return (
        <Panel title={block.title} subtitle={block.subtitle}>
          <ColumnChart items={block.items} label={block.title} />
        </Panel>
      );
    case 'table':
      return (
        <Panel title={block.title} subtitle={block.subtitle}>
          <Rows rows={block.rows} />
        </Panel>
      );
  }
}

/** A report written as plain data (see types/reportDoc.ts), drawn as the app's cards, bars and columns. */
export function ReportBlocks({ blocks }: { blocks: readonly ReportBlock[] }) {
  return (
    <View style={styles.stack}>
      {blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  panel: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: 14,
  },
  panelHead: { gap: 2 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg + 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md + 2,
    gap: 2,
  },
  statValue: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 36 },
  bars: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md - 2 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  lead: { minWidth: 52, alignItems: 'flex-start' },
  leadText: { fontFamily: fonts.semibold },
  rowText: { flex: 1 },
});
