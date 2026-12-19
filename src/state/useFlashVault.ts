import { useCallback, useEffect, useRef, useState } from 'react';
import { findChapter, type Subject } from '../core/flashcards/chapters';
import {
  generateFlashcardFromCapture,
  getSavedOpenRouterApiKey,
  getSavedOpenRouterModel,
} from '../core/flashcards/FlashcardAiService';
import {
  buildVaultZipBlob,
  clearAllImageBlobs,
  deleteImageBlob,
  getImageBlob,
  loadLastChapterSelection,
  loadStoredCards,
  nextFidSequence,
  sanitizeZipFileName,
  saveImageBlob,
  saveLastChapterSelection,
  saveStoredCards,
  triggerBlobDownload,
} from '../core/flashcards/FlashVaultStorage';
import {
  buildImagePath,
  generateFid,
  isFlashcardComplete,
  MAX_VAULT_CARDS,
  VAULT_WARNING_THRESHOLD,
  type FlashcardRecord,
  type LastChapterSelection,
} from '../core/flashcards/types';

export interface FocusedTarget {
  fid: string;
  side: 'front' | 'back';
}

export function useFlashVault() {
  const [cards, setCards] = useState<FlashcardRecord[]>(() => loadStoredCards());
  const [lastChapter, setLastChapter] = useState<LastChapterSelection | null>(() =>
    loadLastChapterSelection()
  );
  const [focusedTarget, setFocusedTarget] = useState<FocusedTarget | null>(null);
  const [activeCardFid, setActiveCardFid] = useState<string | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [requireClearPrompt, setRequireClearPrompt] = useState(false);

  const imageUrlsRef = useRef<Record<string, string>>({});
  imageUrlsRef.current = imageUrls;

  // Persist cards JSON to localStorage whenever cards change
  useEffect(() => {
    saveStoredCards(cards);
  }, [cards]);

  // Hydrate Object URLs for any persisted imagePaths from IndexedDB on load / card changes
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const neededPaths: string[] = [];
      for (const card of cards) {
        if (card.front.imagePath && !imageUrlsRef.current[card.front.imagePath]) {
          neededPaths.push(card.front.imagePath);
        }
        if (
          card.stashedFrontImagePath &&
          !imageUrlsRef.current[card.stashedFrontImagePath]
        ) {
          neededPaths.push(card.stashedFrontImagePath);
        }
        if (card.back.imagePath && !imageUrlsRef.current[card.back.imagePath]) {
          neededPaths.push(card.back.imagePath);
        }
      }
      if (neededPaths.length === 0) return;

      const resolved: Record<string, string> = {};
      for (const path of neededPaths) {
        const blob = await getImageBlob(path);
        if (blob && !cancelled) {
          resolved[path] = URL.createObjectURL(blob);
        }
      }

      if (!cancelled && Object.keys(resolved).length > 0) {
        setImageUrls((prev) => ({ ...prev, ...resolved }));
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [cards]);

  // Revoke all Object URLs on unmount
  useEffect(() => {
    return () => {
      for (const url of Object.values(imageUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const savedCount = cards.filter((c) => c.status === 'saved').length;
  const totalCount = cards.length;
  const isNearLimit = totalCount >= VAULT_WARNING_THRESHOLD;
  const isAtLimit = totalCount >= MAX_VAULT_CARDS;

  const storeSideImage = useCallback(
    async (fid: string, side: 'front' | 'back', blob: Blob): Promise<string> => {
      const path = buildImagePath(fid, side);
      await saveImageBlob(path, blob);

      const oldUrl = imageUrlsRef.current[path];
      if (oldUrl) URL.revokeObjectURL(oldUrl);

      const nextUrl = URL.createObjectURL(blob);
      setImageUrls((prev) => ({ ...prev, [path]: nextUrl }));
      return path;
    },
    []
  );

  const toggleFrontImage = useCallback((fid: string) => {
    setCards((prev) =>
      prev.map((card) => {
        if (card.fid !== fid) return card;
        if (card.front.imagePath) {
          return {
            ...card,
            stashedFrontImagePath: card.stashedFrontImagePath ?? card.front.imagePath,
            front: { ...card.front, imagePath: null },
            updatedAt: new Date().toISOString(),
          };
        }
        if (card.stashedFrontImagePath) {
          return {
            ...card,
            front: { ...card.front, imagePath: card.stashedFrontImagePath },
            updatedAt: new Date().toISOString(),
          };
        }
        return card;
      })
    );
  }, []);

  const removeSideImage = useCallback(async (fid: string, side: 'front' | 'back') => {
    if (side === 'front') {
      toggleFrontImage(fid);
      return;
    }

    const path = buildImagePath(fid, side);
    await deleteImageBlob(path);
    const oldUrl = imageUrlsRef.current[path];
    if (oldUrl) URL.revokeObjectURL(oldUrl);

    setImageUrls((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });

    setCards((prev) =>
      prev.map((card) =>
        card.fid === fid
          ? {
              ...card,
              [side]: { ...card[side], imagePath: null },
              updatedAt: new Date().toISOString(),
            }
          : card
      )
    );
  }, [toggleFrontImage]);

  /**
   * Handles a PDF selection confirmed with Enter:
   * - If a Front/Back input box is currently selected (`focusedTarget`), pastes
   *   the raw OCR text or cropped image directly into that input box (NO AI call).
   * - Otherwise, creates a brand new Flashcard with a unique FID and runs AI
   *   conversion (with graceful fallback to raw OCR text / cropped image).
   */
  const handlePdfCapture = useCallback(
    async (params: {
      mode: 'ocr' | 'image';
      ocrText?: string;
      imageBlob: Blob;
      pdfTitle: string;
      pageNumber: number;
    }): Promise<void> => {
      // Case 1: Direct paste into selected Front or Back box (no AI!)
      if (focusedTarget) {
        const { fid, side } = focusedTarget;
        const targetExists = cards.some((c) => c.fid === fid);
        if (targetExists) {
          if (params.mode === 'image') {
            const path = await storeSideImage(fid, side, params.imageBlob);
            setCards((prev) =>
              prev.map((card) =>
                card.fid === fid
                  ? {
                      ...card,
                      [side]: { ...card[side], imagePath: path },
                      aiStatus:
                        side === 'back' && card.aiStatus !== 'ok'
                          ? 'ok'
                          : card.aiStatus,
                      updatedAt: new Date().toISOString(),
                    }
                  : card
              )
            );
          } else {
            const pastedText = (params.ocrText ?? '').trim();
            setCards((prev) =>
              prev.map((card) => {
                if (card.fid !== fid) return card;
                const existing = card[side].text.trim();
                const merged = existing
                  ? `${existing}\n${pastedText}`
                  : pastedText;
                return {
                  ...card,
                  [side]: { ...card[side], text: merged },
                  aiStatus:
                    side === 'back' && merged.length > 0 && card.aiStatus !== 'ok'
                      ? 'ok'
                      : card.aiStatus,
                  updatedAt: new Date().toISOString(),
                };
              })
            );
          }
          setActiveCardFid(fid);
          return;
        }
      }

      // Case 2: Enforce vault capacity limit before creating a new card
      if (cards.length >= MAX_VAULT_CARDS) {
        setRequireClearPrompt(true);
        setIsExportModalOpen(true);
        return;
      }

      const fid = generateFid(nextFidSequence());
      const now = new Date().toISOString();

      const inheritedSubject = lastChapter?.subject ?? null;
      const inheritedChapterName = lastChapter?.chapter ?? '';
      const chapterMeta =
        inheritedSubject && inheritedChapterName
          ? findChapter(inheritedSubject, inheritedChapterName)
          : undefined;

      let stashedImagePath: string | null = null;
      if (params.mode === 'image') {
        stashedImagePath = await storeSideImage(fid, 'front', params.imageBlob);
      }

      const draftCard: FlashcardRecord = {
        fid,
        front: {
          text: params.mode === 'ocr' ? (params.ocrText ?? '').trim() : '',
          imagePath: null,
        },
        back: {
          text: '',
          imagePath: null,
        },
        stashedFrontImagePath: stashedImagePath,
        subject: inheritedSubject,
        chapter: chapterMeta ? chapterMeta.name : '',
        chapterSection: chapterMeta ? chapterMeta.section : '',
        chapterNumber: chapterMeta ? chapterMeta.number : null,
        sourcePdf: {
          title: params.pdfTitle || 'Document.pdf',
          pageNumber: params.pageNumber,
        },
        aiStatus: 'generating',
        isGenerating: true,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };

      setCards((prev) => [draftCard, ...prev]);
      setActiveCardFid(fid);

      // Run AI conversion in background with fixed prompt via OpenRouter
      const apiKey = getSavedOpenRouterApiKey();
      const model = getSavedOpenRouterModel();
      const aiResult = await generateFlashcardFromCapture({
        apiKey,
        model,
        ocrText: params.mode === 'ocr' ? params.ocrText : undefined,
        imageBlob: params.imageBlob,
      });

      setCards((prev) =>
        prev.map((card) => {
          if (card.fid !== fid) return card;

          if (aiResult.status === 'ok' || aiResult.status === 'partial_no_answer') {
            return {
              ...card,
              front: {
                text: aiResult.question,
                // Do not attach image by default when AI succeeds; user can add it via the toggle button
                imagePath: null,
              },
              back: {
                text: aiResult.answer,
                imagePath: card.back.imagePath,
              },
              aiStatus: aiResult.status,
              aiModelUsed: aiResult.modelUsed,
              aiFallbackReason: aiResult.fallbackReason,
              aiError: undefined,
              isGenerating: false,
              updatedAt: new Date().toISOString(),
            };
          }

          // Type 1 Failure: AI completely failed — Front falls back to exact OCR text / cropped image;
          // Back left blank with red warning.
          return {
            ...card,
            front: {
              text: params.mode === 'ocr' ? (params.ocrText ?? '').trim() : '',
              imagePath: stashedImagePath,
            },
            back: {
              text: '',
              imagePath: null,
            },
            aiStatus: 'failed',
            aiError: aiResult.error ?? 'AI request failed.',
            isGenerating: false,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [cards, focusedTarget, lastChapter, storeSideImage]
  );

  const updateSideText = useCallback(
    (fid: string, side: 'front' | 'back', text: string) => {
      setCards((prev) =>
        prev.map((card) =>
          card.fid === fid
            ? {
                ...card,
                [side]: { ...card[side], text },
                aiStatus:
                  side === 'back' && text.trim().length > 0 && card.aiStatus !== 'ok'
                    ? 'ok'
                    : card.aiStatus,
                updatedAt: new Date().toISOString(),
              }
            : card
        )
      );
    },
    []
  );

  const updateSubject = useCallback((fid: string, subject: Subject) => {
    setCards((prev) =>
      prev.map((card) => {
        if (card.fid !== fid) return card;
        // Clear chapter if switching subjects since chapters differ per subject
        const keepChapter = card.subject === subject;
        return {
          ...card,
          subject,
          chapter: keepChapter ? card.chapter : '',
          chapterSection: keepChapter ? card.chapterSection : '',
          chapterNumber: keepChapter ? card.chapterNumber : null,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  }, []);

  const updateChapter = useCallback(
    (fid: string, subject: Subject, chapterName: string) => {
      const meta = findChapter(subject, chapterName);
      if (!meta) return;

      const selection: LastChapterSelection = { subject, chapter: meta.name };
      setLastChapter(selection);
      saveLastChapterSelection(selection);

      setCards((prev) =>
        prev.map((card) =>
          card.fid === fid
            ? {
                ...card,
                subject,
                chapter: meta.name,
                chapterSection: meta.section,
                chapterNumber: meta.number,
                updatedAt: new Date().toISOString(),
              }
            : card
        )
      );
    },
    []
  );

  const saveCard = useCallback(
    (fid: string): boolean => {
      const target = cards.find((c) => c.fid === fid);
      if (!target || !isFlashcardComplete(target)) return false;

      if (target.subject && target.chapter) {
        const selection: LastChapterSelection = {
          subject: target.subject,
          chapter: target.chapter,
        };
        setLastChapter(selection);
        saveLastChapterSelection(selection);
      }

      setCards((prev) =>
        prev.map((card) =>
          card.fid === fid
            ? {
                ...card,
                status: 'saved',
                aiStatus: 'ok',
                aiError: undefined,
                updatedAt: new Date().toISOString(),
              }
            : card
        )
      );
      setFocusedTarget((prev) => (prev?.fid === fid ? null : prev));
      setActiveCardFid((prev) => (prev === fid ? null : prev));
      return true;
    },
    [cards]
  );

  const deleteCard = useCallback(async (fid: string) => {
    const target = cards.find((c) => c.fid === fid);
    if (target?.front.imagePath) {
      await deleteImageBlob(target.front.imagePath);
    }
    if (target?.stashedFrontImagePath) {
      await deleteImageBlob(target.stashedFrontImagePath);
    }
    if (target?.back.imagePath) {
      await deleteImageBlob(target.back.imagePath);
    }

    setCards((prev) => prev.filter((c) => c.fid !== fid));
    setFocusedTarget((prev) => (prev?.fid === fid ? null : prev));
    setActiveCardFid((prev) => (prev === fid ? null : prev));
  }, [cards]);

  const clearVault = useCallback(async () => {
    await clearAllImageBlobs();
    for (const url of Object.values(imageUrlsRef.current)) {
      URL.revokeObjectURL(url);
    }
    setImageUrls({});
    setCards([]);
    setFocusedTarget(null);
    setActiveCardFid(null);
    setRequireClearPrompt(false);
  }, []);

  const exportVaultZip = useCallback(
    async (rawZipName: string, clearAfterExport: boolean) => {
      if (cards.length === 0) return;
      const blob = await buildVaultZipBlob(cards);
      const fileName = sanitizeZipFileName(rawZipName);
      triggerBlobDownload(blob, fileName);

      if (clearAfterExport) {
        await clearVault();
      }
      setIsExportModalOpen(false);
      setRequireClearPrompt(false);
    },
    [cards, clearVault]
  );

  const createManualCard = useCallback(
    (pdfTitle: string, pageNumber: number) => {
      if (cards.length >= MAX_VAULT_CARDS) {
        setRequireClearPrompt(true);
        setIsExportModalOpen(true);
        return;
      }

      const fid = generateFid(nextFidSequence());
      const now = new Date().toISOString();

      const inheritedSubject = lastChapter?.subject ?? null;
      const inheritedChapterName = lastChapter?.chapter ?? '';
      const chapterMeta =
        inheritedSubject && inheritedChapterName
          ? findChapter(inheritedSubject, inheritedChapterName)
          : undefined;

      const manualCard: FlashcardRecord = {
        fid,
        front: { text: '', imagePath: null },
        back: { text: '', imagePath: null },
        subject: inheritedSubject,
        chapter: chapterMeta ? chapterMeta.name : '',
        chapterSection: chapterMeta ? chapterMeta.section : '',
        chapterNumber: chapterMeta ? chapterMeta.number : null,
        sourcePdf: {
          title: pdfTitle || 'Document.pdf',
          pageNumber: pageNumber || 1,
        },
        aiStatus: 'idle',
        isGenerating: false,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };

      setCards((prev) => [manualCard, ...prev]);
      setActiveCardFid(fid);
      setFocusedTarget({ fid, side: 'front' });
    },
    [cards.length, lastChapter]
  );

  return {
    cards,
    savedCount,
    totalCount,
    isNearLimit,
    isAtLimit,
    focusedTarget,
    activeCardFid,
    imageUrls,
    isExportModalOpen,
    requireClearPrompt,
    setFocusedTarget,
    setActiveCardFid,
    setIsExportModalOpen,
    setRequireClearPrompt,
    handlePdfCapture,
    createManualCard,
    removeSideImage,
    updateSideText,
    updateSubject,
    updateChapter,
    saveCard,
    deleteCard,
    clearVault,
    exportVaultZip,
  };
}
