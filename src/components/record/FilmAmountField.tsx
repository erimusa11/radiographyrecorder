import { type Ref } from 'react';
import { Pressable, StyleSheet, type TextInputInstance, View } from 'react-native';

import { GlowField } from '@/components/ui/GlowField';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { colors, MIN_TARGET } from '@/theme';
import { MAX_FILM_AMOUNT } from '@/utils/filmStock';
import { haptic } from '@/utils/haptics';

const { record } = strings;

type Props = {
  value: string;
  onChange: (text: string) => void;
  error?: string | null;
  editable?: boolean;
  onFocusChange?: (focused: boolean) => void;
  onSubmit?: () => void;
  ref?: Ref<TextInputInstance>;
};

/**
 * "Sasia e përdorur": how many sheets of the film were used (1 to 9). Someone sometimes has to take the same film twice because
 * the first picture failed. Type the number, or use − and +.
 */
export function FilmAmountField({ value, onChange, error, editable = true, onFocusChange, onSubmit, ref }: Props) {
  const current = Number(value) || 0;

  function step(by: number) {
    haptic.select();
    onChange(String(Math.min(MAX_FILM_AMOUNT, Math.max(1, current + by))));
  }

  return (
    <GlowField
      ref={ref}
      label={record.filmAmount}
      icon="package"
      value={value}
      onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 1))}
      error={error}
      onFocusChange={onFocusChange}
      editable={editable}
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={1}
      autoComplete="off"
      importantForAutofill="no"
      textContentType="none"
      returnKeyType="done"
      onSubmitEditing={onSubmit}
      trailing={
        <View style={styles.steps}>
          <Pressable
            onPress={() => step(-1)}
            disabled={!editable || current <= 1}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={record.filmAmountLess}
            style={[styles.step, (!editable || current <= 1) && styles.stepOff]}>
            <Icon name="minus" size={22} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => step(1)}
            disabled={!editable || current >= MAX_FILM_AMOUNT}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={record.filmAmountMore}
            style={[styles.step, (!editable || current >= MAX_FILM_AMOUNT) && styles.stepOff]}>
            <Icon name="plus" size={22} color={colors.aqua} />
          </Pressable>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', alignItems: 'center' },
  step: { width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.35 },
});
