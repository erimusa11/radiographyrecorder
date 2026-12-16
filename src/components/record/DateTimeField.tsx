import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { colors, radius } from '@/theme';
import { formatDateTime } from '@/utils/dates';

import { DateTimeSheet } from './DateTimeSheet';

const { record } = strings;

type Props = {
  /** The date and time chosen by hand, or null while they are automatic (taken when the record is saved). */
  value: number | null;
  onChange: (moment: number | null) => void;
  disabled?: boolean;
};

/**
 * A field that shows when the exam was done. It looks like the other fields; tapping it opens a sheet to choose
 * another date and time (for someone who was seen on an earlier day). Left alone, the time is taken when the record is saved.
 */
export function DateTimeField({ value, onChange, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const chosen = value !== null;
  const shown = chosen ? formatDateTime(value) : record.whenAuto;

  return (
    <View>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${record.when}: ${shown}. ${record.whenChoose}`}
        accessibilityState={{ disabled }}
        style={[styles.box, chosen && styles.boxChosen, disabled && styles.disabled]}>
        <Icon name="clock" size={20} color={chosen ? colors.aqua : colors.textSubtle} />
        <View style={styles.texts}>
          <AppText variant="caption" color={chosen ? colors.aqua : colors.textSubtle} style={styles.label} numberOfLines={1}>
            {record.when}
          </AppText>
          <AppText variant="body" numberOfLines={1} style={styles.value}>
            {shown}
          </AppText>
        </View>
        <Icon name="chevron-right" size={20} color={colors.textMuted} />
      </Pressable>

      {open ? (
        <DateTimeSheet
          value={value}
          onApply={(moment) => {
            onChange(moment);
            setOpen(false);
          }}
          onUseNow={() => {
            onChange(null);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 58,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 15,
    paddingRight: 14,
  },
  boxChosen: { borderColor: colors.aquaLine },
  disabled: { opacity: 0.55 },
  texts: { flex: 1, justifyContent: 'center' },
  label: { fontSize: 12, lineHeight: 16 },
  value: { lineHeight: 22 },
});
