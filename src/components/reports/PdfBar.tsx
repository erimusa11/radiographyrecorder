import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { GradientButton } from '@/components/ui/GradientButton';
import { Icon } from '@/components/ui/Icon';
import { strings } from '@/constants/strings';
import { HAS_PRINT_BUTTON } from '@/lib/reportPdf';
import { colors, radius } from '@/theme';
import { haptic } from '@/utils/haptics';

const { pdf } = strings.reports;

export type PdfAction = 'download' | 'print';

/**
 * The buttons that turn the report on screen into a PDF. They float above the report, like the "add" buttons of the
 * other tabs: "Shkarko PDF" makes the file and opens the share sheet; the square button opens the print window.
 */
export function PdfBar({ busy, disabled, onAction }: { busy: PdfAction | null; disabled: boolean; onAction: (action: PdfAction) => void }) {
  const inactive = disabled || busy !== null;
  return (
    <View style={styles.bar}>
      <LinearGradient colors={['rgba(25,25,25,0)', colors.ink]} style={styles.fade} />
      <View style={styles.row}>
        <View style={styles.main}>
          <GradientButton
            label={pdf.download}
            loadingLabel={pdf.preparing}
            loading={busy === 'download'}
            disabled={inactive && busy !== 'download'}
            icon="download"
            iconPosition="start"
            onPress={() => onAction('download')}
          />
        </View>
        {HAS_PRINT_BUTTON ? (
          <Pressable
            onPress={() => {
              if (inactive) return;
              haptic.tap();
              onAction('print');
            }}
            accessibilityRole="button"
            accessibilityLabel={pdf.print}
            accessibilityState={{ disabled: inactive, busy: busy === 'print' }}
            style={[styles.print, inactive && styles.printOff]}>
            <Icon name="printer" size={22} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 14, pointerEvents: 'box-none' },
  fade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  main: { flex: 1 },
  print: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  printOff: { opacity: 0.5 },
});
