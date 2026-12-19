import JSZip from 'jszip';
import type { FlashcardRecord, LastChapterSelection } from './types';

const CARDS_STORAGE_KEY = 'folio_flash_vault_cards_v1';
const SEQ_STORAGE_KEY = 'folio_flash_vault_seq_v1';
const LAST_CHAPTER_KEY = 'folio_flash_vault_last_chapter_v1';

const DB_NAME = 'folio_flash_vault_db';
const DB_VERSION = 1;
const IMAGES_STORE = 'images';

// In-memory fallback when IndexedDB is unavailable (e.g. unit tests or private mode)
const memoryImageStore = new Map<string, Blob>();

function openImagesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IMAGES_STORE)) {
          db.createObjectStore(IMAGES_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveImageBlob(imagePath: string, blob: Blob): Promise<void> {
  memoryImageStore.set(imagePath, blob);
  const db = await openImagesDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(IMAGES_STORE, 'readwrite');
    tx.objectStore(IMAGES_STORE).put(blob, imagePath);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getImageBlob(imagePath: string): Promise<Blob | null> {
  const cached = memoryImageStore.get(imagePath);
  if (cached) return cached;

  const db = await openImagesDb();
  if (!db) return null;

  return new Promise<Blob | null>((resolve) => {
    const tx = db.transaction(IMAGES_STORE, 'readonly');
    const req = tx.objectStore(IMAGES_STORE).get(imagePath);
    req.onsuccess = () => {
      const result = req.result instanceof Blob ? req.result : null;
      if (result) {
        memoryImageStore.set(imagePath, result);
      }
      resolve(result);
    };
    req.onerror = () => resolve(null);
  });
}

export async function deleteImageBlob(imagePath: string): Promise<void> {
  memoryImageStore.delete(imagePath);
  const db = await openImagesDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(IMAGES_STORE, 'readwrite');
    tx.objectStore(IMAGES_STORE).delete(imagePath);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function clearAllImageBlobs(): Promise<void> {
  memoryImageStore.clear();
  const db = await openImagesDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(IMAGES_STORE, 'readwrite');
    tx.objectStore(IMAGES_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function loadStoredCards(): FlashcardRecord[] {
  try {
    const raw = localStorage.getItem(CARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((card: FlashcardRecord) => ({
      ...card,
      aiStatus: card.aiStatus === 'generating' ? 'idle' : card.aiStatus ?? 'idle',
      isGenerating: false,
    }));
  } catch {
    return [];
  }
}

export function saveStoredCards(cards: FlashcardRecord[]): void {
  try {
    localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // Ignore storage quota errors
  }
}

export function nextFidSequence(): number {
  try {
    const current = parseInt(localStorage.getItem(SEQ_STORAGE_KEY) ?? '0', 10);
    const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
    localStorage.setItem(SEQ_STORAGE_KEY, String(next));
    return next;
  } catch {
    return Date.now() % 10000;
  }
}

export function loadLastChapterSelection(): LastChapterSelection | null {
  try {
    const raw = localStorage.getItem(LAST_CHAPTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastChapterSelection>;
    if (
      (parsed.subject === 'Physics' ||
        parsed.subject === 'Chemistry' ||
        parsed.subject === 'Maths') &&
      typeof parsed.chapter === 'string' &&
      parsed.chapter.length > 0
    ) {
      return { subject: parsed.subject, chapter: parsed.chapter };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastChapterSelection(selection: LastChapterSelection): void {
  try {
    localStorage.setItem(LAST_CHAPTER_KEY, JSON.stringify(selection));
  } catch {
    // Ignore
  }
}

export interface ExportFlashcardEntry {
  fid: string;
  front: {
    text: string;
    imagePath: string | null;
  };
  back: {
    text: string;
    imagePath: string | null;
  };
  subject: string | null;
  chapter: string;
  chapterSection: string;
  chapterNumber: number | null;
  sourcePdf: {
    title: string;
    pageNumber: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface FlashVaultExportManifest {
  version: number;
  exportedAt: string;
  totalFlashcards: number;
  flashcards: ExportFlashcardEntry[];
}

/**
 * Builds a ZIP archive containing `data.json` and the `images/` folder with all linked PNGs.
 */
export async function buildVaultZipBlob(cards: FlashcardRecord[]): Promise<Blob> {
  const zip = new JSZip();
  const imagesFolder = zip.folder('images');

  const exportCards: ExportFlashcardEntry[] = [];

  for (const card of cards) {
    if (card.front.imagePath && imagesFolder) {
      const blob = await getImageBlob(card.front.imagePath);
      if (blob) {
        const fileName = card.front.imagePath.replace(/^images\//, '');
        imagesFolder.file(fileName, blob);
      }
    }

    if (card.back.imagePath && imagesFolder) {
      const blob = await getImageBlob(card.back.imagePath);
      if (blob) {
        const fileName = card.back.imagePath.replace(/^images\//, '');
        imagesFolder.file(fileName, blob);
      }
    }

    exportCards.push({
      fid: card.fid,
      front: {
        text: card.front.text,
        imagePath: card.front.imagePath,
      },
      back: {
        text: card.back.text,
        imagePath: card.back.imagePath,
      },
      subject: card.subject,
      chapter: card.chapter,
      chapterSection: card.chapterSection,
      chapterNumber: card.chapterNumber,
      sourcePdf: card.sourcePdf,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
    });
  }

  const manifest: FlashVaultExportManifest = {
    version: 1,
    exportedAt: new Date().toISOString(),
    totalFlashcards: exportCards.length,
    flashcards: exportCards,
  };

  zip.file('data.json', JSON.stringify(manifest, null, 2));

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export function sanitizeZipFileName(rawName: string): string {
  const trimmed = rawName.trim().replace(/[<>:"/\\|?*]+/g, '-');
  const base = trimmed || `flash-vault-${new Date().toISOString().slice(0, 10)}`;
  return base.toLowerCase().endsWith('.zip') ? base : `${base}.zip`;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
