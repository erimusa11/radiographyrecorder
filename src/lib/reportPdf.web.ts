import type { ReportDoc } from '@/types/reportDoc';
import { renderReportHtml } from '@/utils/reportHtml';

/** A browser has one print window, and it is also where "Save as PDF" is: one button is enough. */
export const HAS_PRINT_BUTTON = false;

/**
 * Prints the report from a hidden frame, so the browser prints the report and not the app around it
 * (expo-print on the web can only print the page that is open).
 */
function printHtml(html: string, fileName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    // The browser suggests the page title as the name of the saved file.
    const previousTitle = document.title;
    document.title = fileName;
    let cleaned = false;
    const cleanUp = () => {
      if (cleaned) return;
      cleaned = true;
      document.title = previousTitle;
      frame.remove();
    };
    frame.onload = () => {
      try {
        const view = frame.contentWindow;
        if (!view) throw new Error('no-print-window');
        view.addEventListener('afterprint', cleanUp);
        view.focus();
        view.print();
        resolve();
      } catch (e) {
        cleanUp();
        reject(e);
        return;
      }
      // Some browsers print in the background and never say when they are done.
      setTimeout(cleanUp, 120_000);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

export async function downloadReportPdf(doc: ReportDoc): Promise<void> {
  await printHtml(renderReportHtml(doc, Date.now()), doc.fileName);
}

export const printReport = downloadReportPdf;
