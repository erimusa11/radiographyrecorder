import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { colors, MIN_TARGET, radius } from '@/theme';
import { haptic } from '@/utils/haptics';

import { AppText } from './AppText';

type Option<K extends string> = { key: K; label: string };

type Props<K extends string> = {
  /** The name of the whole group, read out by a screen reader before the options. */
  label: string;
  options: readonly Option<K>[];
  /** The chosen option, or null while nothing is chosen. */
  value: K | null;
  onChange: (key: K) => void;
  error?: string | null;
  disabled?: boolean;
};

const DOT = 22;

/** A few options written one under the other, one of them chosen: each is a whole row, so it is easy to hit with a thumb. */
export function ChoiceGroup<K extends string>({ label, options, value, onChange, error, disabled = false }: Props<K>) {
  return (
    <View>
      <View role="radiogroup" aria-label={label} style={styles.group}>
        {options.map((option) => {
          const checked = option.key === value;
          return (
            <Pressable
              key={option.key}
              onPress={() => {
                if (checked) return;
                haptic.select();
                onChange(option.key);
              }}
              disabled={disabled}
              role="radio"
              aria-label={option.label}
              aria-checked={checked}
              aria-disabled={disabled}
              style={[styles.row, checked && styles.rowChecked, !checked && error ? styles.rowError : null, disabled && styles.disabled]}>
              <View style={[styles.dot, checked && styles.dotChecked]}>{checked ? <View style={styles.dotCore} /> : null}</View>
              <AppText variant="bodyStrong" color={checked ? colors.text : colors.textMuted} style={styles.text}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Animated.View
          entering={FadeInDown.duration(180).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
          accessibilityLiveRegion="polite">
          <AppText variant="caption" color={colors.danger} style={styles.error}>
            {error}
          </AppText>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  row: {
    minHeight: MIN_TARGET + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.field,
  },
  rowChecked: { borderColor: colors.aquaLine, backgroundColor: colors.aquaSoft },
  rowError: { borderColor: colors.dangerLine },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotChecked: { borderColor: colors.aqua },
  dotCore: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.aqua },
  text: { flex: 1 },
  disabled: { opacity: 0.55 },
  error: { marginTop: 6, marginLeft: 4 },
});
