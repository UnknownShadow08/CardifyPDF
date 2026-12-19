import React, { useState } from 'react';
import { AlertTriangle, BookOpen, ChevronRight, Hash, RotateCcw, X } from 'lucide-react';
import { clearAllImageBlobs } from '../core/flashcards/FlashVaultStorage';
import type { OutlineNode } from '../core/pdf/PdfDocumentService';

interface OutlineSidebarProps {
  outline: OutlineNode[];
  numPages: number;
  currentPage: number;
  onJumpToPage: (page: number) => void;
  onSelectOutlineTopic?: () => void;
  onClose?: () => void;
}

const OutlineItem: React.FC<{
  node: OutlineNode;
  depth: number;
  onJumpToPage: (page: number) => void;
}> = ({ node, depth, onJumpToPage }) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        className="flex items-center gap-1 py-1.5 pr-2 rounded-md text-xs text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer transition-colors"
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        onClick={() => {
          if (node.pageNumber) {
            onJumpToPage(node.pageNumber);
          } else if (hasChildren) {
            setExpanded((v) => !v);
          }
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
            aria-label={expanded ? 'Collapse section' : 'Expand section'}
            className="p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`}
            />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <span className="truncate flex-1">{node.title}</span>
        {node.pageNumber && (
          <span className="text-[10px] tabular-nums text-[var(--color-text-muted)] shrink-0">
            {node.pageNumber}
          </span>
        )}
      </div>

      {hasChildren && expanded && (
        <div>
          {node.children.map((child, idx) => (
            <OutlineItem
              key={`${child.title}-${idx}`}
              node={child}
              depth={depth + 1}
              onJumpToPage={onJumpToPage}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const OutlineSidebar: React.FC<OutlineSidebarProps> = ({
  outline,
  numPages,
  currentPage,
  onJumpToPage,
  onSelectOutlineTopic,
  onClose,
}) => {
  const [tab, setTab] = useState<'outline' | 'pages'>(
    outline.length > 0 ? 'outline' : 'pages'
  );
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await clearAllImageBlobs();
      localStorage.removeItem('folio_flash_vault_cards_v1');
      localStorage.removeItem('folio_flash_vault_seq_v1');
      localStorage.removeItem('folio_flash_vault_last_chapter_v1');
      localStorage.removeItem('folio_openrouter_api_key');
      localStorage.removeItem('folio_openrouter_model');
      localStorage.removeItem('folio_pdf_reading_progress_v1');
      localStorage.removeItem('folio_theme');
    } catch {
      // Ignore storage errors
    } finally {
      window.location.reload();
    }
  };

  // Build quick-jump chunks for 100+ page documents (e.g. every page or grouped)
  const pages = Array.from({ length: numPages }, (_, i) => i + 1);

  return (
    <>
      {onClose && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
        />
      )}
      <aside
        aria-label="Document outline and pages"
        className="fixed inset-y-0 left-0 z-40 w-[min(18rem,85vw)] shadow-2xl lg:static lg:z-auto lg:w-64 lg:shadow-none shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col min-h-0 select-none"
      >
        <div className="flex items-center border-b border-[var(--color-border)] p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('outline')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
              tab === 'outline'
                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Outline</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('pages')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
              tab === 'pages'
                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <Hash className="w-3.5 h-3.5" />
            <span>Pages</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close outline sidebar"
              className="lg:hidden p-1.5 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

      <div className="flex-1 overflow-y-auto p-2 pdf-scroll-container">
        {tab === 'outline' ? (
          outline.length > 0 ? (
            <div className="space-y-0.5">
              {outline.map((node, idx) => (
                <OutlineItem
                  key={`${node.title}-${idx}`}
                  node={node}
                  depth={0}
                  onJumpToPage={(page) => {
                    onJumpToPage(page);
                    onSelectOutlineTopic?.();
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="px-3 py-8 text-center text-xs text-[var(--color-text-muted)]">
              This PDF has no embedded outline bookmarks. Use the{' '}
              <button
                type="button"
                onClick={() => setTab('pages')}
                className="text-teal-600 dark:text-teal-400 underline cursor-pointer"
              >
                Pages
              </button>{' '}
              tab to jump directly.
            </div>
          )
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {pages.map((p) => {
              const isActive = p === currentPage;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => onJumpToPage(p)}
                  className={`h-8 rounded text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-teal-600 text-white'
                      : 'bg-[var(--color-surface-muted)] text-[var(--color-text)] hover:bg-teal-500/15'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom-left Reset Local Data footer */}
      <div className="p-2 border-t border-[var(--color-border)] flex items-center justify-start">
        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          title="Reset all locally saved browser data"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-transparent text-xs font-medium text-[var(--color-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/30 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Data</span>
        </button>
      </div>

      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-xl border border-red-500/40 bg-[var(--color-surface)] shadow-2xl">
            <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
                <AlertTriangle className="w-4 h-4" />
                <span>Reset All Local Browser Data?</span>
              </div>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                aria-label="Cancel reset"
                className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs text-[var(--color-text)]">
              <p className="text-[var(--color-text-muted)] leading-relaxed">
                This action is permanent and will immediately erase all locally saved data in this browser:
              </p>
              <ul className="space-y-1.5 rounded-lg border border-red-500/25 bg-red-500/5 p-3 text-[11px] text-red-700 dark:text-red-300 list-disc list-inside">
                <li>All saved <strong>FLASH-VAULT</strong> flashcards &amp; FID counter</li>
                <li>All cropped question/answer <strong>images</strong> (IndexedDB)</li>
                <li>Last selected <strong>Subject &amp; Chapter</strong></li>
                <li>Saved <strong>OpenRouter API key &amp; model</strong></li>
                <li>Saved <strong>last read page &amp; zoom</strong> per PDF</li>
                <li>Saved <strong>Dark/Light theme</strong> preference</li>
              </ul>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="h-8 px-3.5 rounded-lg border border-[var(--color-border)] text-xs font-medium text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleConfirmReset()}
                  className="h-8 px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isResetting ? 'Clearing...' : 'Yes, Reset Everything'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
    </>
  );
};
