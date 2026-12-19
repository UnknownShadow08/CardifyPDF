import { findChapter, type Subject } from './chapters';

export const MAX_VAULT_CARDS = 100;
export const VAULT_WARNING_THRESHOLD = 85;

export interface FlashcardSide {
  text: string;
  /** Relative path inside ZIP & IndexedDB key, e.g. "images/FID-0001-K9M2-front.png" */
  imagePath: string | null;
}

export type FlashcardAiStatus =
  | 'idle'
  | 'generating'
  | 'ok'
  | 'partial_no_answer'
  | 'failed';

export interface FlashcardRecord {
  fid: string;
  front: FlashcardSide;
  back: FlashcardSide;
  /** Captured front image path kept available to attach/detach via the Add/Remove Image toggle */
  stashedFrontImagePath?: string | null;
  subject: Subject | null;
  chapter: string;
  chapterSection: string;
  chapterNumber: number | null;
  sourcePdf: {
    title: string;
    pageNumber: number;
  };
  aiStatus: FlashcardAiStatus;
  aiError?: string;
  aiModelUsed?: string;
  aiFallbackReason?: string;
  isGenerating: boolean;
  status: 'draft' | 'saved';
  createdAt: string;
  updatedAt: string;
}

export interface LastChapterSelection {
  subject: Subject;
  chapter: string;
}

/**
 * Generates a globally unique Flashcard ID (FID), e.g. "FID-0001-K9M2".
 */
export function generateFid(sequenceNumber: number): string {
  const seq = String(sequenceNumber).padStart(4, '0');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `FID-${seq}-${suffix}`;
}

export function buildImagePath(fid: string, side: 'front' | 'back'): string {
  return `images/${fid}-${side}.png`;
}

export function hasSideContent(side: FlashcardSide): boolean {
  return side.text.trim().length > 0 || Boolean(side.imagePath);
}

/**
 * Save button is only unlocked when all 4 inputs are valid:
 * 1. Front Side has text or image
 * 2. Back Side has text or image
 * 3. Subject is selected
 * 4. Chapter belonging to that subject is selected
 */
export function isFlashcardComplete(card: FlashcardRecord): boolean {
  if (card.isGenerating) return false;
  if (!hasSideContent(card.front)) return false;
  if (!hasSideContent(card.back)) return false;
  if (!card.subject) return false;
  if (!card.chapter.trim()) return false;
  return Boolean(findChapter(card.subject, card.chapter));
}
