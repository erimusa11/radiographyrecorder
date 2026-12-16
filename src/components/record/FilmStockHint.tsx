import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { useStock } from '@/context/StockContext';
import { colors } from '@/theme';
import { matchFilm } from '@/utils/filmStock';

const { stockLink: text } = strings;

/**
 * A line under "Lloji i filmit" that says which product of the stock the film will be taken from and how many will be left,
 * so nobody is surprised afterwards. Nothing is shown while the stock is empty (the person may not use it at all).
 */
export function FilmStockHint({ filmType }: { filmType: string }) {
  const { stock, productsKnown } = useStock();
  const match = useMemo(() => matchFilm(filmType, stock), [filmType, stock]);
  if (!productsKnown || stock.length === 0) return null;

  let message: string | null = null;
  let tone: 'ok' | 'quiet' | 'warn' = 'ok';
  if (match.status === 'found') {
    const { item, count } = match;
    if (item.quantity >= count) {
      message = text.willTake(item.name, count, item.quantity - count, item.unit);
    } else {
      message = text.notEnough(item.name, item.quantity, count);
      tone = 'warn';
    }
  } else if (match.status === 'ambiguous') {
    message = text.ambiguous(match.items.map((item) => item.name).join(', '));
    tone = 'warn';
  } else if (match.status === 'packed') {
    message = text.packed(match.item.name, match.item.unit);
    tone = 'warn';
  } else if (match.sized) {
    message = text.none;
    tone = 'quiet';
  }
  if (!message) return null;

  const color = tone === 'warn' ? colors.warning : tone === 'quiet' ? colors.textSubtle : colors.aqua;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <View style={styles.icon}>
        <Icon name="package" size={14} color={color} />
      </View>
      <AppText variant="caption" color={tone === 'ok' ? colors.textMuted : color} style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8, marginLeft: 4 },
  icon: { paddingTop: 2 },
  text: { flex: 1 },
});
