import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  Expand,
  FileUp,
  Moon,
  PanelLeft,
  PanelRight,
  ScanText,
  Sparkles,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CaptureMode } from '../state/usePdfViewer';

interface ToolbarProps {
  title: string;
  numPages: number;
  currentPage: number;
  scale: number;
  isDark: boolean;
  isSidebarOpen: boolean;
  isCaptureSidebarOpen: boolean;
  captureMode: CaptureMode;
  captureCount: number;
  onOpenFile: () => void;
  onLoadBenchmark: () => void;
  onJumpToPage: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggleSidebar: () => void;
  onToggleCaptureSidebar: () => void;
  onToggleCaptureMode: (mode: 'ocr' | 'image') => void;
  onToggleTheme: () => void;
  onEnterFullscreen: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  title,
  numPages,
  currentPage,
  scale,
  isDark,
  isSidebarOpen,
  isCaptureSidebarOpen,
  captureMode,
  captureCount,
  onOpenFile,
  onLoadBenchmark,
  onJumpToPage,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onToggleSidebar,
  onToggleCaptureSidebar,
  onToggleCaptureMode,
  onToggleTheme,
  onEnterFullscreen,
}) => {
  const [pageInput, setPageInput] = useState(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const handlePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      onJumpToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const hasDoc = numPages > 0;
  const zoomPercent = Math.round(scale * 100);

  const navigationControls = hasDoc && (
    <div className="flex items-center justify-center gap-2 sm:gap-3">
      {/* Page Jump */}
      <div className="flex items-center gap-0.5 sm:gap-1">
        <button
          type="button"
          onClick={() => onJumpToPage(currentPage - 1)}
          disabled={currentPage <= 1}
          title="Previous page"
          aria-label="Previous page"
          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer disabled:cursor-default transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <form onSubmit={handlePageSubmit} className="flex items-center gap-1 text-xs">
          <input
            type="text"
            inputMode="numeric"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={handlePageSubmit}
            aria-label="Current page number"
            className="w-11 h-7 px-1 text-center font-medium rounded border border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-teal-500/50"
          />
          <span className="text-[var(--color-text-muted)] font-medium tabular-nums whitespace-nowrap shrink-0">
            / {numPages}
          </span>
        </form>

        <button
          type="button"
          onClick={() => onJumpToPage(currentPage + 1)}
          disabled={currentPage >= numPages}
          title="Next page"
          aria-label="Next page"
          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer disabled:cursor-default transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="h-4 w-px bg-[var(--color-border)]" />

      {/* Zoom Controls */}
      <div className="flex items-center gap-0.5 sm:gap-1">
        <button
          type="button"
          onClick={onZoomOut}
          title="Zoom out (Ctrl + -)"
          aria-label="Zoom out"
          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onZoomReset}
          title="Reset zoom to 100% (Ctrl + 0)"
          className="min-w-[46px] sm:min-w-[52px] h-7 px-1.5 sm:px-2 rounded text-xs font-semibold tabular-nums text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          onClick={onZoomIn}
          title="Zoom in (Ctrl + +)"
          aria-label="Zoom in"
          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <header className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)] select-none z-20">
      {/* Primary Toolbar Row */}
      <div className="h-12 flex items-center justify-between gap-2 px-2.5 sm:px-3">
        {/* Left: Sidebar toggle, Logo, Document Title */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            disabled={!hasDoc}
            title="Toggle outline & page navigator"
            aria-label="Toggle outline sidebar"
            className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default transition-colors shrink-0"
          >
            <PanelLeft
              className={`w-4 h-4 ${isSidebarOpen ? 'text-[var(--color-primary)]' : ''}`}
            />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <img
              src="./logo.png"
              alt="CardifyPDF"
              className="w-6 h-6 object-contain dark:invert shrink-0"
            />
            <span
              className={`font-semibold text-sm tracking-tight text-[var(--color-text)] truncate ${
                hasDoc
                  ? 'max-w-[110px] sm:max-w-[200px] lg:max-w-[280px]'
                  : 'inline'
              }`}
            >
              {hasDoc ? title : 'CardifyPDF'}
            </span>
          </div>
        </div>

        {/* Center: Desktop/Tablet Inline Controls */}
        <div className="hidden md:flex items-center">{navigationControls}</div>

        {/* Right: Capture Tools & Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {hasDoc && (
            <>
              <button
                type="button"
                onClick={() => onToggleCaptureMode('ocr')}
                aria-pressed={captureMode === 'ocr'}
                aria-label="OCR Text Selector"
                title="OCR Text Selector (Shift+Q)"
                className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                  captureMode === 'ocr'
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ScanText className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onToggleCaptureMode('image')}
                aria-pressed={captureMode === 'image'}
                aria-label="Image Crop Selector"
                title="Image Crop Selector (Shift+W)"
                className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                  captureMode === 'image'
                    ? 'border-orange-600 bg-orange-600 text-white'
                    : 'border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Crop className="w-4 h-4" />
              </button>
            </>
          )}

          {(hasDoc || captureCount > 0) && (
            <>
              <button
                type="button"
                onClick={onToggleCaptureSidebar}
                title="Toggle FLASH-VAULT"
                aria-label="Toggle FLASH-VAULT"
                className={`relative p-1.5 rounded-md border hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors ${
                  isCaptureSidebarOpen
                    ? 'border-teal-600/40 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                    : 'border-[var(--color-border)] text-[var(--color-text)]'
                }`}
              >
                <PanelRight className="w-4 h-4" />
                {captureCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-teal-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {captureCount}
                  </span>
                )}
              </button>

              <div className="h-4 w-px bg-[var(--color-border)] mx-0.5 hidden sm:block" />
            </>
          )}

          <button
            type="button"
            onClick={onLoadBenchmark}
            title="Generate & load a 250-page benchmark PDF"
            className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium border border-[var(--color-border)] text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>250p Test</span>
          </button>

          <button
            type="button"
            onClick={onOpenFile}
            aria-label="Open PDF"
            title="Open PDF file"
            className="inline-flex items-center gap-1.5 h-8 px-2 sm:px-3 rounded-md text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Open PDF</span>
          </button>

          <button
            type="button"
            onClick={onEnterFullscreen}
            disabled={!hasDoc}
            title="Fullscreen"
            aria-label="Enter fullscreen"
            className="hidden sm:inline-flex p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default transition-colors"
          >
            <Expand className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle color theme"
            className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Compact Secondary Row for Mobile Navigation & Zoom (< md) */}
      {hasDoc && (
        <div className="md:hidden h-10 px-2 border-t border-[var(--color-border)] bg-[var(--color-surface-muted)] flex items-center justify-center">
          {navigationControls}
        </div>
      )}
    </header>
  );
};
