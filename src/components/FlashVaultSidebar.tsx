import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  KeyRound,
  Layers,
  Plus,
  Target,
  X,
} from 'lucide-react';
import type { Subject } from '../core/flashcards/chapters';
import { MAX_VAULT_CARDS, type FlashcardRecord } from '../core/flashcards/types';
import {
  getSavedOpenRouterApiKey,
  getSavedOpenRouterModel,
  OPENROUTER_PRESET_MODELS,
  saveOpenRouterApiKey,
  saveOpenRouterModel,
  testOpenRouterApiKey,
} from '../core/flashcards/FlashcardAiService';
import type { FocusedTarget } from '../state/useFlashVault';
import { FlashcardEditorCard } from './FlashcardEditorCard';

interface FlashVaultSidebarProps {
  cards: FlashcardRecord[];
  activeCardFid: string | null;
  focusedTarget: FocusedTarget | null;
  imageUrls: Record<string, string>;
  isNearLimit: boolean;
  isAtLimit: boolean;
  onSetActiveCard: (fid: string | null) => void;
  onSetFocusedTarget: (target: FocusedTarget | null) => void;
  onUpdateSideText: (fid: string, side: 'front' | 'back', text: string) => void;
  onRemoveSideImage: (fid: string, side: 'front' | 'back') => void;
  onUpdateSubject: (fid: string, subject: Subject) => void;
  onUpdateChapter: (fid: string, subject: Subject, chapterName: string) => void;
  onSaveCard: (fid: string) => void;
  onDeleteCard: (fid: string) => void;
  onCreateManualCard: () => void;
  onOpenExport: () => void;
  onClose: () => void;
}

export const FlashVaultSidebar: React.FC<FlashVaultSidebarProps> = ({
  cards,
  activeCardFid,
  focusedTarget,
  imageUrls,
  isNearLimit,
  isAtLimit,
  onSetActiveCard,
  onSetFocusedTarget,
  onUpdateSideText,
  onRemoveSideImage,
  onUpdateSubject,
  onUpdateChapter,
  onSaveCard,
  onDeleteCard,
  onCreateManualCard,
  onOpenExport,
  onClose,
}) => {
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState(() => getSavedOpenRouterApiKey());
  const [modelInput, setModelInput] = useState(() => getSavedOpenRouterModel());
  const [hasSavedKey, setHasSavedKey] = useState(() => Boolean(getSavedOpenRouterApiKey()));
  const [keyTestStatus, setKeyTestStatus] = useState<{
    testing: boolean;
    ok?: boolean;
    message?: string;
  }>({ testing: false });

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    saveOpenRouterApiKey(apiKeyInput);
    saveOpenRouterModel(modelInput);
    setHasSavedKey(Boolean(apiKeyInput.trim()));
    setKeyTestStatus({ testing: false });
    setShowKeyConfig(false);
  };

  const handleTestKey = async () => {
    saveOpenRouterApiKey(apiKeyInput);
    saveOpenRouterModel(modelInput);
    setHasSavedKey(Boolean(apiKeyInput.trim()));
    setKeyTestStatus({ testing: true });
    const res = await testOpenRouterApiKey(apiKeyInput, modelInput);
    setKeyTestStatus({
      testing: false,
      ok: res.ok,
      message: res.ok
        ? `Connected (${res.model})`
        : res.error ?? 'Key test failed',
    });
  };

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
      />
      <aside
        aria-label="FLASH-VAULT sidebar"
        className="fixed inset-y-0 right-0 z-40 w-[min(25rem,94vw)] shadow-2xl lg:relative lg:inset-auto lg:z-10 lg:w-[380px] xl:w-[400px] lg:shadow-none shrink-0 border-l border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col min-h-0"
      >
      {/* Header */}
      <div className="h-11 px-3 border-b border-[var(--color-border)] flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="text-xs font-bold tracking-wide text-[var(--color-text)] truncate">
            FLASH-VAULT
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
              isAtLimit
                ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                : isNearLimit
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
            }`}
          >
            {cards.length} / {MAX_VAULT_CARDS}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowKeyConfig((v) => !v)}
            title={
              hasSavedKey
                ? 'OpenRouter API Key configured — Click to edit'
                : 'Add OpenRouter API Key for automatic AI Q&A flashcards'
            }
            aria-label="Configure OpenRouter API Key"
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              hasSavedKey
                ? 'text-teal-600 dark:text-teal-400 bg-teal-500/10'
                : 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={cards.length === 0}
            onClick={onOpenExport}
            title="Export FLASH-VAULT as ZIP"
            className="inline-flex items-center gap-1 h-7 px-2 rounded text-[11px] font-semibold border border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default transition-colors"
          >
            <Archive className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Export ZIP</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close FLASH-VAULT"
            aria-label="Close FLASH-VAULT"
            className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* API Key & Model Config Popover */}
      {showKeyConfig && (
        <form
          onSubmit={handleSaveKey}
          className="p-3 border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] space-y-2"
        >
          <div className="text-[11px] font-semibold text-[var(--color-text)]">
            OpenRouter API Key &amp; Model
          </div>
          <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">
            Stored locally in your browser. Use any OpenRouter vision/multimodal model (or coding model for text OCR).
          </p>
          <div className="flex gap-1.5">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="sk-or-v1-..."
              className="flex-1 h-7 px-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
            <button
              type="button"
              disabled={keyTestStatus.testing}
              onClick={() => void handleTestKey()}
              className="h-7 px-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-[var(--color-text)] cursor-pointer disabled:opacity-50"
            >
              {keyTestStatus.testing ? 'Testing...' : 'Test'}
            </button>
            <button
              type="submit"
              className="h-7 px-2.5 rounded bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium cursor-pointer"
            >
              Save
            </button>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-semibold text-[var(--color-text-muted)] block">
              Model ID (type any OpenRouter model or pick preset)
            </label>
            <input
              type="text"
              list="openrouter-model-presets"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              placeholder="openai/gpt-4o-mini"
              className="w-full h-7 px-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
            <datalist id="openrouter-model-presets">
              {OPENROUTER_PRESET_MODELS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
          {keyTestStatus.message && (
            <div
              className={`text-[11px] font-medium ${
                keyTestStatus.ok
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {keyTestStatus.message}
            </div>
          )}
        </form>
      )}

      {/* Limit Warning Banner */}
      {isNearLimit && (
        <div
          className={`px-3 py-2 border-b border-[var(--color-border)] flex items-center justify-between gap-2 text-[11px] ${
            isAtLimit
              ? 'bg-red-500/10 text-red-700 dark:text-red-300'
              : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-medium">
              {isAtLimit
                ? `Vault full (${MAX_VAULT_CARDS}/${MAX_VAULT_CARDS}) — export ZIP & clear`
                : `Near limit (${cards.length}/${MAX_VAULT_CARDS}) — export ZIP soon`}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenExport}
            className="px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-semibold shrink-0 cursor-pointer hover:bg-teal-700"
          >
            Export
          </button>
        </div>
      )}

      {/* Active Direct-Paste Target Indicator */}
      {focusedTarget && (
        <div className="px-3 py-1.5 border-b border-[var(--color-border)] bg-teal-500/10 text-[11px] text-teal-800 dark:text-teal-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Target className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
            <span className="truncate">
              Pasting directly to <strong>{focusedTarget.side === 'front' ? 'Front' : 'Back'}</strong> ({focusedTarget.fid}) · skips AI
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSetFocusedTarget(null)}
            title="Clear target so next scan creates a new flashcard"
            className="px-1.5 py-0.5 rounded text-[10px] font-semibold hover:bg-teal-500/20 cursor-pointer shrink-0"
          >
            New Card Mode
          </button>
        </div>
      )}

      {/* Cards List */}
      <div className="flex-1 overflow-y-auto p-3 pb-16 space-y-3 pdf-scroll-container">
        {cards.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-[var(--color-text-muted)] space-y-2.5">
            <p className="font-semibold text-[var(--color-text)]">
              FLASH-VAULT is empty
            </p>
            <p className="leading-relaxed">
              Use <strong>OCR</strong> (<kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-[var(--color-border)]">Shift+Q</kbd>) or{' '}
              <strong>Crop</strong> (<kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-[var(--color-border)]">Shift+W</kbd>), select an area on the PDF, and hit{' '}
              <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-[var(--color-border)]">Enter</kbd> to auto-create a flashcard.
            </p>
            {!hasSavedKey && (
              <button
                type="button"
                onClick={() => setShowKeyConfig(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Add OpenRouter API Key</span>
              </button>
            )}
          </div>
        ) : (
          cards.map((card) => {
            const isExpanded = activeCardFid === card.fid;

            return (
              <FlashcardEditorCard
                key={card.fid}
                card={card}
                isExpanded={isExpanded}
                focusedTarget={focusedTarget}
                imageUrls={imageUrls}
                onToggleExpand={() =>
                  onSetActiveCard(activeCardFid === card.fid ? null : card.fid)
                }
                onFocusSide={(side) => onSetFocusedTarget({ fid: card.fid, side })}
                onClearFocusTarget={() => onSetFocusedTarget(null)}
                onUpdateSideText={(side, text) =>
                  onUpdateSideText(card.fid, side, text)
                }
                onRemoveSideImage={(side) => void onRemoveSideImage(card.fid, side)}
                onUpdateSubject={(subject) => onUpdateSubject(card.fid, subject)}
                onUpdateChapter={(subject, chapterName) =>
                  onUpdateChapter(card.fid, subject, chapterName)
                }
                onSave={() => onSaveCard(card.fid)}
                onDelete={() => void onDeleteCard(card.fid)}
              />
            );
          })
        )}
      </div>

      {/* Bottom-right + button to manually create a flashcard without AI */}
      <button
        type="button"
        onClick={onCreateManualCard}
        title="Add manual flashcard (paste OCR/Crop directly without AI)"
        aria-label="Add manual flashcard"
        className="absolute bottom-4 right-4 w-11 h-11 rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95 z-20"
      >
        <Plus className="w-5 h-5" />
      </button>
    </aside>
    </>
  );
};
