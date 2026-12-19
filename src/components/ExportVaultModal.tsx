import React, { useState } from 'react';
import { Archive, AlertTriangle, Loader2, X } from 'lucide-react';
import { MAX_VAULT_CARDS, type FlashcardRecord } from '../core/flashcards/types';

interface ExportVaultModalProps {
  cards: FlashcardRecord[];
  requireClearPrompt: boolean;
  onExport: (zipFileName: string, clearAfterExport: boolean) => Promise<void>;
  onClose: () => void;
}

export const ExportVaultModal: React.FC<ExportVaultModalProps> = ({
  cards,
  requireClearPrompt,
  onExport,
  onClose,
}) => {
  const defaultName = `flash-vault-${new Date().toISOString().slice(0, 10)}`;
  const [zipName, setZipName] = useState(defaultName);
  const [clearAfterExport, setClearAfterExport] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const imageCount = cards.reduce(
    (acc, c) => acc + (c.front.imagePath ? 1 : 0) + (c.back.imagePath ? 1 : 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExporting || cards.length === 0) return;
    setIsExporting(true);
    try {
      await onExport(zipName, clearAfterExport);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl">
        <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text)]">
            <Archive className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Export Flash-Vault as ZIP</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-4">
          {requireClearPrompt && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  Flash-Vault Limit Reached ({cards.length} / {MAX_VAULT_CARDS})
                </div>
                <p className="mt-0.5 leading-snug">
                  Export your flashcards now to keep the website fast, and free up
                  the local database so you can save more cards.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 text-xs space-y-1 text-[var(--color-text-muted)]">
            <div className="font-semibold text-[var(--color-text)]">
              Archive Contents
            </div>
            <div>
              • <span className="font-mono">data.json</span> ({cards.length} flashcards with FIDs, metadata &amp; image paths)
            </div>
            <div>
              • <span className="font-mono">images/</span> folder ({imageCount} linked PNG image{imageCount === 1 ? '' : 's'})
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--color-text)] block">
              ZIP File Name
            </label>
            <div className="flex items-center">
              <input
                type="text"
                value={zipName}
                onChange={(e) => setZipName(e.target.value)}
                placeholder="my-flashcards"
                autoFocus
                className="flex-1 h-9 px-3 rounded-l-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              <span className="h-9 px-3 inline-flex items-center rounded-r-lg border border-l-0 border-[var(--color-border)] bg-slate-100 dark:bg-slate-800 text-xs font-mono text-[var(--color-text-muted)]">
                .zip
              </span>
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-[var(--color-text)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={clearAfterExport}
              onChange={(e) => setClearAfterExport(e.target.checked)}
              className="mt-0.5 rounded border-[var(--color-border)] text-teal-600 focus:ring-teal-500"
            />
            <span>
              Free up local Flash-Vault after export (clears local cards &amp; images so you can continue saving new flashcards)
            </span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-xs font-medium text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isExporting || cards.length === 0}
              className="h-9 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Building ZIP...</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  <span>Export ZIP</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
