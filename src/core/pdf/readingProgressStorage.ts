export interface ReadingProgress {
  page: number;
  scale: number;
  updatedAt: number;
}

const PROGRESS_STORAGE_KEY = 'folio_pdf_reading_progress_v1';
const MAX_TRACKED_PDFS = 50;

export function buildPdfProgressKey(fileName: string, byteLength: number): string {
  return `${fileName.trim()}::${byteLength}`;
}

function readAllProgress(): Record<string, ReadingProgress> {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ReadingProgress>) : {};
  } catch {
    return {};
  }
}

export function loadReadingProgress(docKey: string): ReadingProgress | null {
  const all = readAllProgress();
  const entry = all[docKey];
  if (
    entry &&
    typeof entry.page === 'number' &&
    typeof entry.scale === 'number' &&
    Number.isFinite(entry.page) &&
    Number.isFinite(entry.scale)
  ) {
    return entry;
  }
  return null;
}

export function saveReadingProgress(
  docKey: string,
  page: number,
  scale: number
): void {
  if (!docKey) return;
  try {
    const all = readAllProgress();
    all[docKey] = {
      page: Math.max(1, Math.floor(page)),
      scale,
      updatedAt: Date.now(),
    };

    // Keep only the 50 most recently read PDFs
    const entries = Object.entries(all);
    if (entries.length > MAX_TRACKED_PDFS) {
      entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
      const trimmed = Object.fromEntries(entries.slice(0, MAX_TRACKED_PDFS));
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }

    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}
