import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { strings } from '@/constants/strings';
import type { ReportDoc } from '@/types/reportDoc';
import { renderReportHtml } from '@/utils/reportHtml';

/** A4 in points (what expo-print counts in), and the margins iOS needs. Android reads the margin written in the page itself. */
const PAGE = { width: 595, height: 842 } as const;
const MARGINS = { top: 36, right: 34, bottom: 36, left: 34 } as const;
/** Where the finished PDFs wait for the share sheet. Inside the app's own cache: no other app can open it. */
const FOLDER = 'reports';

/** Phones have a separate "Shtyp" button next to the download. */
export const HAS_PRINT_BUTTON = true;

/**
 * Gives the PDF a readable name ("Regjistri-2026-12-15.pdf" instead of a random one), keeping only the newest report,
 * because older ones hold patient names. If anything goes wrong the file simply keeps the name it was made with.
 */
async function nameTheFile(madeAt: string, fileName: string): Promise<string> {
  try {
    const folder = new Directory(Paths.cache, FOLDER);
    if (folder.exists) folder.delete();
    folder.create();
    const target = new File(folder, `${fileName}.pdf`);
    await new File(madeAt).move(target);
    return target.uri;
  } catch {
    return madeAt;
  }
}

/** Makes the PDF and opens the phone's share sheet: save to Files or Drive, send by WhatsApp or email, print. */
export async function downloadReportPdf(doc: ReportDoc): Promise<void> {
  const html = renderReportHtml(doc, Date.now());
  const { uri } = await Print.printToFileAsync({ html, ...PAGE, margins: MARGINS });
  const file = await nameTheFile(uri, doc.fileName);
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing-unavailable');
  await Sharing.shareAsync(file, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: strings.reports.pdf.shareTitle });
}

/**
 * Opens the phone's print window (it can also "Save as PDF").
 * Android's print window chooses the paper itself (Letter on many phones) and lays an HTML page out again on it, so the
 * report would stop being A4. There the finished A4 file is printed instead: its pages stay A4, and "Save as PDF" in
 * that window keeps the report's name. iOS honours the A4 size given here.
 */
export async function printReport(doc: ReportDoc): Promise<void> {
  try {
    const html = renderReportHtml(doc, Date.now());
    if (Platform.OS === 'android') {
      const { uri } = await Print.printToFileAsync({ html, ...PAGE });
      await Print.printAsync({ uri: await nameTheFile(uri, doc.fileName) });
    } else {
      await Print.printAsync({ html, ...PAGE, margins: MARGINS });
    }
  } catch (e) {
    // iOS rejects when the person closes the print window without printing. That is a choice, not a failure.
    if (/did not complete|cancel/i.test(String((e as { message?: string })?.message ?? e))) return;
    throw e;
  }
}
