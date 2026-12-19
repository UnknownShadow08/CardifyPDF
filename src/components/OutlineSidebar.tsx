import React, { useState } from 'react';
import { BookOpen, ChevronRight, Hash } from 'lucide-react';
import type { OutlineNode } from '../core/pdf/PdfDocumentService';

interface OutlineSidebarProps {
  outline: OutlineNode[];
  numPages: number;
  currentPage: number;
  onJumpToPage: (page: number) => void;
  onSelectOutlineTopic?: () => void;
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
}) => {
  const [tab, setTab] = useState<'outline' | 'pages'>(
    outline.length > 0 ? 'outline' : 'pages'
  );

  // Build quick-jump chunks for 100+ page documents (e.g. every page or grouped)
  const pages = Array.from({ length: numPages }, (_, i) => i + 1);

  return (
    <aside className="w-64 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col min-h-0 select-none">
      <div className="flex border-b border-[var(--color-border)] p-1 gap-1">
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
    </aside>
  );
};
