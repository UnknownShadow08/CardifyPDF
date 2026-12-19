import React from 'react';
import {
  Archive,
  BookMarked,
  BookmarkCheck,
  FileUp,
  MousePointerClick,
  Sigma,
  Sparkles,
  ScanText,
} from 'lucide-react';

interface EmptyStateProps {
  onOpenFile: () => void;
  onLoadBenchmark: () => void;
  isLoading: boolean;
  error: string | null;
}

const MAJOR_FEATURES = [
  {
    icon: ScanText,
    title: 'AI Flash-Vault (Shift+Q / Shift+W)',
    description:
      'Drag over any PDF region for instant OCR or image crop, auto-convert to Q&A via BYOK OpenRouter, or add cards manually.',
  },
  {
    icon: BookMarked,
    title: 'Syllabus Subject & Chapter Tagging',
    description:
      'Built-in Physics, Chemistry, and Maths chapter search that auto-fills your last selected chapter on every new card.',
  },
  {
    icon: Sigma,
    title: 'Math & LaTeX Support',
    description:
      'Live KaTeX math rendering alongside raw LaTeX editing for equations, fractions, and scientific symbols.',
  },
  {
    icon: MousePointerClick,
    title: 'Cursor-Anchored Zoom',
    description:
      'Ctrl + Wheel or trackpad pinch zooms directly at your mouse pointer so your exact line stays locked in place.',
  },
  {
    icon: BookmarkCheck,
    title: 'Resume Reading & ZIP Export',
    description:
      'Remembers your last read page and zoom per PDF, and exports all flashcards (data.json + images/) as a named ZIP.',
  },
] as const;

export const EmptyState: React.FC<EmptyStateProps> = ({
  onOpenFile,
  onLoadBenchmark,
  isLoading,
  error,
}) => {
  return (
    <div className="flex-1 overflow-y-auto flex justify-center p-3 sm:p-6 pdf-scroll-container">
      <div className="w-full max-w-3xl my-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-8 md:p-10">
        {/* Hero */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300 text-xs font-semibold">
            <img
              src="./logo.png"
              alt="CardifyPDF"
              className="w-5 h-5 object-contain brightness-0 contrast-150 dark:invert"
            />
            <span>CardifyPDF</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)]">
            Read PDFs. Turn any excerpt into flashcards.
          </h1>
          <p className="mt-2.5 max-w-xl text-sm text-[var(--color-text-muted)] leading-relaxed">
            Drop any PDF file anywhere in this window or choose one from your device to
            read, capture OCR/images, and build your study deck in seconds.
          </p>

          {error && (
            <div className="mt-4 w-full max-w-md rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              disabled={isLoading}
              onClick={onOpenFile}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-6 rounded-lg text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50 cursor-pointer transition-colors"
            >
              <FileUp className="w-4 h-4" />
              <span>{isLoading ? 'Loading PDF...' : 'Open PDF File'}</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadBenchmark}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg text-sm font-medium border border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Try 250-Page Sample</span>
            </button>
          </div>
        </div>

        {/* 5 Major Features */}
        <div className="mt-8 pt-7 border-t border-[var(--color-border)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              What&apos;s Included
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
              <Archive className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Local-first &amp; private</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {MAJOR_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3.5 text-left"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-xs font-semibold text-[var(--color-text)] leading-snug">
                      {feat.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
