import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Code2,
  Eye,
  ImageOff,
  ImagePlus,
  Loader2,
  Pencil,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  searchChapters,
  SUBJECTS,
  type Subject,
} from '../core/flashcards/chapters';
import {
  hasSideContent,
  isFlashcardComplete,
  type FlashcardRecord,
} from '../core/flashcards/types';
import { hasLatexMath, renderTextWithLatex } from '../core/ocr/latexRenderer';
import type { FocusedTarget } from '../state/useFlashVault';

interface FlashcardEditorCardProps {
  card: FlashcardRecord;
  isExpanded: boolean;
  focusedTarget: FocusedTarget | null;
  imageUrls: Record<string, string>;
  onToggleExpand: () => void;
  onFocusSide: (side: 'front' | 'back') => void;
  onClearFocusTarget: () => void;
  onUpdateSideText: (side: 'front' | 'back', text: string) => void;
  onRemoveSideImage: (side: 'front' | 'back') => void;
  onUpdateSubject: (subject: Subject) => void;
  onUpdateChapter: (subject: Subject, chapterName: string) => void;
  onSave: () => void;
  onDelete: () => void;
}

export const FlashcardEditorCard: React.FC<FlashcardEditorCardProps> = ({
  card,
  isExpanded,
  focusedTarget,
  imageUrls,
  onToggleExpand,
  onFocusSide,
  onClearFocusTarget,
  onUpdateSideText,
  onRemoveSideImage,
  onUpdateSubject,
  onUpdateChapter,
  onSave,
  onDelete,
}) => {
  const frontRef = useRef<HTMLTextAreaElement | null>(null);
  const backRef = useRef<HTMLTextAreaElement | null>(null);
  const subjectGroupRef = useRef<HTMLDivElement | null>(null);
  const chapterInputRef = useRef<HTMLInputElement | null>(null);

  const [previewSides, setPreviewSides] = useState<{ front: boolean; back: boolean }>({
    front: false,
    back: false,
  });
  const [chapterQuery, setChapterQuery] = useState('');
  const [chapterDropdownOpen, setChapterDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const isFrontTargeted =
    focusedTarget?.fid === card.fid && focusedTarget.side === 'front';
  const isBackTargeted =
    focusedTarget?.fid === card.fid && focusedTarget.side === 'back';

  const filteredChapters = useMemo(() => {
    if (!card.subject) return [];
    return searchChapters(card.subject, chapterQuery);
  }, [card.subject, chapterQuery]);

  const canSave = isFlashcardComplete(card);

  const handleGlobalCtrlEnter = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (canSave) {
        onSave();
      }
    }
  };

  const handleFrontKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    handleGlobalCtrlEnter(e);
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      backRef.current?.focus();
    }
  };

  const handleBackKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    handleGlobalCtrlEnter(e);
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const firstBtn = subjectGroupRef.current?.querySelector('button');
      if (firstBtn) {
        (firstBtn as HTMLButtonElement).focus();
      } else {
        chapterInputRef.current?.focus();
      }
    }
  };

  const handleSubjectKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    handleGlobalCtrlEnter(e);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const idx = card.subject ? SUBJECTS.indexOf(card.subject) : -1;
      const nextIdx =
        e.key === 'ArrowRight'
          ? (idx + 1) % SUBJECTS.length
          : (idx - 1 + SUBJECTS.length) % SUBJECTS.length;
      const nextSubject = SUBJECTS[nextIdx]!;
      onUpdateSubject(nextSubject);
      return;
    }

    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (!card.subject) {
        onUpdateSubject('Physics');
      }
      setChapterDropdownOpen(true);
      window.requestAnimationFrame(() => chapterInputRef.current?.focus());
    }
  };

  const handleChapterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    handleGlobalCtrlEnter(e);
    if (!card.subject) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setChapterDropdownOpen(true);
      setHighlightedIdx((prev) =>
        filteredChapters.length === 0 ? 0 : (prev + 1) % filteredChapters.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setChapterDropdownOpen(true);
      setHighlightedIdx((prev) =>
        filteredChapters.length === 0
          ? 0
          : (prev - 1 + filteredChapters.length) % filteredChapters.length
      );
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const chosen = filteredChapters[highlightedIdx] ?? filteredChapters[0];
      if (chosen) {
        onUpdateChapter(card.subject, chosen.name);
        setChapterQuery('');
        setChapterDropdownOpen(false);
      }
    } else if (e.key === 'Escape') {
      setChapterDropdownOpen(false);
    }
  };

  const frontImgUrl = card.front.imagePath ? imageUrls[card.front.imagePath] : undefined;
  const backImgUrl = card.back.imagePath ? imageUrls[card.back.imagePath] : undefined;

  if (!isExpanded) {
    return (
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">
              {card.subject ?? 'No Subject'}
            </span>
            <span className="text-[10px] text-[var(--color-text-muted)] tabular-nums">
              p.{card.sourcePdf.pageNumber}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                card.status === 'saved'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {card.status === 'saved' ? 'Saved' : 'Draft'}
            </span>
          </div>
          <div className="text-xs font-medium text-[var(--color-text)] truncate">
            {card.chapter
              ? `${card.chapterNumber ? `${String(card.chapterNumber).padStart(2, '0')} · ` : ''}${card.chapter}`
              : 'No chapter selected'}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          title="Edit flashcard"
          aria-label={`Edit ${card.fid}`}
          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-teal-600 dark:hover:text-teal-400 hover:bg-teal-500/10 cursor-pointer shrink-0 transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      onKeyDown={handleGlobalCtrlEnter}
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] overflow-visible shadow-sm"
    >
      {/* Card Header */}
      <div
        onClick={onToggleExpand}
        className="px-3 py-2 border-b border-[var(--color-border)] flex items-center justify-between gap-2 cursor-pointer select-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[var(--color-text)] font-semibold">
            {card.fid}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
              card.status === 'saved'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            {card.status === 'saved' ? 'Saved' : 'Draft'}
          </span>
          <span className="text-[10px] text-[var(--color-text-muted)] tabular-nums">
            p.{card.sourcePdf.pageNumber}
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          title="Delete flashcard"
          aria-label={`Delete ${card.fid}`}
          className="p-1 rounded text-[var(--color-text-muted)] hover:text-red-600 hover:bg-red-500/10 cursor-pointer transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {card.isGenerating && (
        <div className="mx-3 mt-2.5 rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-2 text-[11px] text-teal-700 dark:text-teal-300 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>Converting capture into flashcard Q&amp;A...</span>
        </div>
      )}

      {!card.isGenerating && card.aiFallbackReason && (
        <div
          title={card.aiFallbackReason}
          className="mx-3 mt-2.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-800 dark:text-sky-300"
        >
          <span className="font-semibold">Fallback model used:</span>{' '}
          <span className="font-mono">{card.aiModelUsed}</span>
          <div className="opacity-85 truncate">{card.aiFallbackReason}</div>
        </div>
      )}

      {!card.isGenerating && !card.aiFallbackReason && card.aiModelUsed && (
        <div className="mx-3 mt-2 text-[10px] text-[var(--color-text-muted)] flex items-center justify-end">
          <span className="font-mono opacity-80">{card.aiModelUsed}</span>
        </div>
      )}

      {!card.isGenerating && card.aiStatus === 'failed' && (
        <div className="mx-3 mt-2.5 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-semibold">AI failed — fell back to raw capture</div>
            {card.aiError && (
              <div className="text-[10px] opacity-90 break-words mt-0.5">{card.aiError}</div>
            )}
          </div>
        </div>
      )}

      {!card.isGenerating && card.aiStatus === 'partial_no_answer' && !hasSideContent(card.back) && (
        <div className="mx-3 mt-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>Question generated — no answer found in selection. Enter or OCR/Crop an answer below.</span>
        </div>
      )}

      <div className="p-3 space-y-3">
        {/* Input 1: Front Side */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-semibold text-[var(--color-text)] flex items-center gap-1.5">
              <span>1. Front Side</span>
              {isFrontTargeted && (
                <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[9px] font-semibold">
                  OCR/Crop Target
                </span>
              )}
            </label>
            <div className="flex items-center gap-2">
              {!frontImgUrl && card.stashedFrontImagePath && (
                <button
                  type="button"
                  onClick={() => onRemoveSideImage('front')}
                  title="Attach captured image to Front Side"
                  className="text-[10px] text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer font-medium"
                >
                  <ImagePlus className="w-3 h-3" /> Add Image
                </button>
              )}
              {hasLatexMath(card.front.text) && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewSides((p) => ({ ...p, front: !p.front }))
                  }
                  className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] inline-flex items-center gap-1 cursor-pointer"
                >
                  {previewSides.front ? (
                    <>
                      <Code2 className="w-3 h-3" /> Edit
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" /> Math
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {frontImgUrl && (
            <div className="relative rounded-md border border-[var(--color-border)] bg-white p-1">
              <img
                src={frontImgUrl}
                alt={`Front of ${card.fid}`}
                className="w-full max-h-36 object-contain rounded"
              />
              <button
                type="button"
                onClick={() => onRemoveSideImage('front')}
                title="Remove front image"
                className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-900/75 text-white hover:bg-red-600 cursor-pointer"
              >
                <ImageOff className="w-3 h-3" />
              </button>
              <div className="mt-1 px-1 text-[9px] font-mono text-slate-500 truncate">
                {card.front.imagePath}
              </div>
            </div>
          )}

          {previewSides.front && hasLatexMath(card.front.text) ? (
            <div
              onClick={() => {
                setPreviewSides((p) => ({ ...p, front: false }));
                onFocusSide('front');
              }}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-xs leading-relaxed cursor-text"
              dangerouslySetInnerHTML={{
                __html: renderTextWithLatex(card.front.text),
              }}
            />
          ) : (
            <textarea
              ref={frontRef}
              rows={3}
              value={card.front.text}
              onFocus={() => onFocusSide('front')}
              onChange={(e) => onUpdateSideText('front', e.target.value)}
              onKeyDown={handleFrontKeyDown}
              placeholder="Question text (or focus here & Shift+Q / Shift+W to paste)"
              aria-label="Front side question"
              className={`w-full rounded-md border bg-[var(--color-surface)] p-2 text-xs leading-relaxed text-[var(--color-text)] focus:outline-none resize-y ${
                isFrontTargeted
                  ? 'border-teal-500 ring-2 ring-teal-500/30'
                  : 'border-[var(--color-border)] focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25'
              }`}
            />
          )}
        </div>

        {/* Input 2: Back Side */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-semibold text-[var(--color-text)] flex items-center gap-1.5">
              <span>2. Back Side</span>
              {isBackTargeted && (
                <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[9px] font-semibold">
                  OCR/Crop Target
                </span>
              )}
            </label>
            {hasLatexMath(card.back.text) && (
              <button
                type="button"
                onClick={() =>
                  setPreviewSides((p) => ({ ...p, back: !p.back }))
                }
                className="text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] inline-flex items-center gap-1 cursor-pointer"
              >
                {previewSides.back ? (
                  <>
                    <Code2 className="w-3 h-3" /> Edit
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3" /> Math
                  </>
                )}
              </button>
            )}
          </div>

          {backImgUrl && (
            <div className="relative rounded-md border border-[var(--color-border)] bg-white p-1">
              <img
                src={backImgUrl}
                alt={`Back of ${card.fid}`}
                className="w-full max-h-36 object-contain rounded"
              />
              <button
                type="button"
                onClick={() => onRemoveSideImage('back')}
                title="Remove back image"
                className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-900/75 text-white hover:bg-red-600 cursor-pointer"
              >
                <ImageOff className="w-3 h-3" />
              </button>
              <div className="mt-1 px-1 text-[9px] font-mono text-slate-500 truncate">
                {card.back.imagePath}
              </div>
            </div>
          )}

          {previewSides.back && hasLatexMath(card.back.text) ? (
            <div
              onClick={() => {
                setPreviewSides((p) => ({ ...p, back: false }));
                onFocusSide('back');
              }}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-xs leading-relaxed cursor-text"
              dangerouslySetInnerHTML={{
                __html: renderTextWithLatex(card.back.text),
              }}
            />
          ) : (
            <textarea
              ref={backRef}
              rows={2}
              value={card.back.text}
              onFocus={() => onFocusSide('back')}
              onChange={(e) => onUpdateSideText('back', e.target.value)}
              onKeyDown={handleBackKeyDown}
              placeholder={
                card.aiStatus === 'failed' && !hasSideContent(card.back)
                  ? 'AI response failed, Enter Answer'
                  : card.aiStatus === 'partial_no_answer' && !hasSideContent(card.back)
                  ? 'No answer found in selection, Enter Answer'
                  : '1-liner / 1-word answer (focus here & Shift+Q / Shift+W to paste)'
              }
              aria-label="Back side answer"
              className={`w-full rounded-md border bg-[var(--color-surface)] p-2 text-xs leading-relaxed text-[var(--color-text)] focus:outline-none resize-y ${
                card.aiStatus === 'failed' && !hasSideContent(card.back)
                  ? 'border-red-500 ring-2 ring-red-500/40 placeholder:text-red-500/80'
                  : card.aiStatus === 'partial_no_answer' && !hasSideContent(card.back)
                  ? 'border-amber-500 ring-2 ring-amber-500/35 placeholder:text-amber-600/80 dark:placeholder:text-amber-400/80'
                  : isBackTargeted
                  ? 'border-teal-500 ring-2 ring-teal-500/30'
                  : 'border-[var(--color-border)] focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25'
              }`}
            />
          )}

          {card.aiStatus === 'failed' && !hasSideContent(card.back) && (
            <div className="flex items-center gap-1 text-[10px] font-medium text-red-600 dark:text-red-400">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>AI response failed, Enter Answer (or focus &amp; OCR/Crop directly)</span>
            </div>
          )}

          {card.aiStatus === 'partial_no_answer' && !hasSideContent(card.back) && (
            <div className="flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-400">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>AI generated question only — Enter Answer or focus &amp; OCR/Crop</span>
            </div>
          )}
        </div>

        {/* Input 3: Subject Picker */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-[var(--color-text)] block">
            3. Subject
          </label>
          <div
            ref={subjectGroupRef}
            onFocus={onClearFocusTarget}
            onKeyDown={handleSubjectKeyDown}
            className="grid grid-cols-3 gap-1.5"
          >
            {SUBJECTS.map((subj) => {
              const active = card.subject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => onUpdateSubject(subj)}
                  className={`h-8 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        </div>

        {/* Input 4: Chapter Selector + Search */}
        <div className="space-y-1.5 relative">
          <label className="text-[11px] font-semibold text-[var(--color-text)] block">
            4. Chapter
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={chapterInputRef}
              type="text"
              disabled={!card.subject}
              value={chapterDropdownOpen ? chapterQuery : card.chapter}
              onFocus={() => {
                onClearFocusTarget();
                if (card.subject) {
                  setChapterQuery('');
                  setHighlightedIdx(0);
                  setChapterDropdownOpen(true);
                }
              }}
              onBlur={() => {
                window.setTimeout(() => setChapterDropdownOpen(false), 160);
              }}
              onChange={(e) => {
                setChapterQuery(e.target.value);
                setHighlightedIdx(0);
                setChapterDropdownOpen(true);
              }}
              onKeyDown={handleChapterKeyDown}
              placeholder={
                card.subject
                  ? `Search ${card.subject} chapters...`
                  : 'Select a Subject first'
              }
              aria-label="Chapter selector and search"
              className="w-full h-8 pl-8 pr-7 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text)] disabled:opacity-50 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25"
            />
            <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {chapterDropdownOpen && card.subject && (
            <div className="absolute left-0 right-0 top-full mt-1 max-h-52 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl z-50 pdf-scroll-container">
              {filteredChapters.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[var(--color-text-muted)] text-center">
                  No matching chapters
                </div>
              ) : (
                filteredChapters.map((ch, idx) => {
                  const selected = card.chapter === ch.name;
                  const highlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={`${ch.subject}-${ch.number}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onUpdateChapter(card.subject!, ch.name);
                        setChapterQuery('');
                        setChapterDropdownOpen(false);
                      }}
                      className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        highlighted
                          ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-[var(--color-text)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          <span className="text-[10px] font-mono text-[var(--color-text-muted)] mr-1.5">
                            {String(ch.number).padStart(2, '0')}
                          </span>
                          {ch.name}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted)]">
                          {ch.section}
                        </div>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Save Button (Unlocked only when all 4 inputs are complete) */}
        <button
          type="button"
          disabled={!canSave}
          onClick={onSave}
          title={
            canSave
              ? 'Save flashcard (Ctrl+Enter)'
              : 'Complete Front, Back, Subject, and Chapter to unlock Save'
          }
          className={`w-full h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            canSave
              ? 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
          }`}
        >
          {card.status === 'saved' ? (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Update Saved Flashcard (Ctrl+Enter)</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>Save Flashcard (Ctrl+Enter)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
