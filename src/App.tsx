import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { EmptyState } from './components/EmptyState';
import { ExportVaultModal } from './components/ExportVaultModal';
import { FlashVaultSidebar } from './components/FlashVaultSidebar';
import { OutlineSidebar } from './components/OutlineSidebar';
import { PdfViewport } from './components/PdfViewport';
import { Toolbar } from './components/Toolbar';
import type { ContentRect } from './core/pdf/RegionCaptureService';
import { useFlashVault } from './state/useFlashVault';
import { usePdfViewer, type CaptureMode } from './state/usePdfViewer';

export const App: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('folio_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [captureMode, setCaptureMode] = useState<CaptureMode>('none');

  const {
    state,
    scheduler,
    loadFile,
    loadBenchmark,
    zoomAtPoint,
    zoomCenter,
    setFitMode,
    jumpToPage,
    updateCurrentPageFromScroll,
    getVisibleRange,
    getSlot,
    flushPendingScroll,
    warmUpOcr,
    captureRegion,
  } = usePdfViewer(viewportRef);

  const vault = useFlashVault();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('folio_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const toggleCaptureMode = useCallback(
    (mode: 'ocr' | 'image') => {
      setCaptureMode((prev) => {
        const next = prev === mode ? 'none' : mode;
        if (next === 'ocr') {
          warmUpOcr();
        }
        return next;
      });
    },
    [warmUpOcr]
  );

  const handleCaptureSelection = useCallback(
    async (contentRect: ContentRect, contentWidth: number) => {
      if (captureMode === 'none') return;
      const mode = captureMode;
      const skipAi = Boolean(vault.focusedTarget);

      setIsVaultOpen(true);

      const raw = await captureRegion(mode, contentRect, contentWidth, skipAi);
      if (!raw) return;

      await vault.handlePdfCapture({
        mode: raw.mode,
        ocrText: raw.ocrText,
        imageBlob: raw.imageBlob,
        pdfTitle: state.title || 'Document.pdf',
        pageNumber: raw.pageNumber,
      });
    },
    [captureMode, captureRegion, state.title, vault]
  );

  const enterFullscreen = useCallback(async () => {
    setIsFullscreen(true);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fallback to UI-hidden fullscreen if browser blocks native Fullscreen API
    }
    window.requestAnimationFrame(() => {
      setFitMode('width');
    });
  }, [setFitMode]);

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Global keyboard shortcuts for zoom, capture tools, fullscreen exit, and fit presets
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isTyping) return;

      if (e.key === 'Escape' && isFullscreen) {
        void exitFullscreen();
        return;
      }

      if (state.numPages === 0) return;

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.code === 'KeyQ' || e.key.toUpperCase() === 'Q') {
          e.preventDefault();
          toggleCaptureMode('ocr');
          return;
        }
        if (e.code === 'KeyW' || e.key.toUpperCase() === 'W') {
          e.preventDefault();
          toggleCaptureMode('image');
          return;
        }
        if (e.code === 'Digit1' || e.key === '!') {
          e.preventDefault();
          setFitMode('width');
          return;
        }
        if (e.code === 'Digit2' || e.key === '@') {
          e.preventDefault();
          setFitMode('height');
          return;
        }
        if (e.code === 'Digit3' || e.key === '#') {
          e.preventDefault();
          zoomCenter('reset');
          return;
        }
      }

      if (!(e.ctrlKey || e.metaKey)) return;

      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        zoomCenter('in');
      } else if (e.key === '-') {
        e.preventDefault();
        zoomCenter('out');
      } else if (e.key === '0') {
        e.preventDefault();
        zoomCenter('reset');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    exitFullscreen,
    isFullscreen,
    setFitMode,
    state.numPages,
    toggleCaptureMode,
    zoomCenter,
  ]);

  const handleOpenFileClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void loadFile(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
      void loadFile(file);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="h-[100dvh] w-screen flex flex-col overflow-hidden bg-[var(--color-bg)] text-[var(--color-text)] relative"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {!isFullscreen && (
        <Toolbar
          title={state.title}
          numPages={state.numPages}
          currentPage={state.currentPage}
          scale={state.scale}
          isDark={isDark}
          isSidebarOpen={isSidebarOpen}
          isCaptureSidebarOpen={isVaultOpen}
          captureMode={captureMode}
          captureCount={vault.totalCount}
          onOpenFile={handleOpenFileClick}
          onLoadBenchmark={() => void loadBenchmark(250)}
          onJumpToPage={jumpToPage}
          onZoomIn={() => zoomCenter('in')}
          onZoomOut={() => zoomCenter('out')}
          onZoomReset={() => zoomCenter('reset')}
          onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
          onToggleCaptureSidebar={() => setIsVaultOpen((v) => !v)}
          onToggleCaptureMode={toggleCaptureMode}
          onToggleTheme={() => setIsDark((v) => !v)}
          onEnterFullscreen={() => void enterFullscreen()}
        />
      )}

      <main className="flex-1 flex min-h-0 overflow-hidden">
        {state.numPages > 0 && isSidebarOpen && !isFullscreen && (
          <OutlineSidebar
            outline={state.outline}
            numPages={state.numPages}
            currentPage={state.currentPage}
            onJumpToPage={jumpToPage}
            onSelectOutlineTopic={() => setIsSidebarOpen(false)}
            onClose={() => setIsSidebarOpen(false)}
          />
        )}

        {state.numPages > 0 ? (
          <PdfViewport
            viewportRef={viewportRef}
            numPages={state.numPages}
            scale={state.scale}
            totalHeight={state.totalHeight}
            maxPageWidth={state.maxPageWidth}
            layoutVersion={state.layoutVersion}
            captureMode={captureMode}
            scheduler={scheduler}
            getVisibleRange={getVisibleRange}
            getSlot={getSlot}
            flushPendingScroll={flushPendingScroll}
            onScrollPositionChange={updateCurrentPageFromScroll}
            onZoomAtPoint={zoomAtPoint}
            onCaptureSelection={(rect, width) => void handleCaptureSelection(rect, width)}
            onCancelCaptureMode={() => setCaptureMode('none')}
          />
        ) : (
          <EmptyState
            onOpenFile={handleOpenFileClick}
            onLoadBenchmark={() => void loadBenchmark(250)}
            isLoading={state.isLoading}
            error={state.error}
          />
        )}

        {isVaultOpen && !isFullscreen && (
          <FlashVaultSidebar
            cards={vault.cards}
            activeCardFid={vault.activeCardFid}
            focusedTarget={vault.focusedTarget}
            imageUrls={vault.imageUrls}
            isNearLimit={vault.isNearLimit}
            isAtLimit={vault.isAtLimit}
            onSetActiveCard={vault.setActiveCardFid}
            onSetFocusedTarget={vault.setFocusedTarget}
            onUpdateSideText={vault.updateSideText}
            onRemoveSideImage={vault.removeSideImage}
            onUpdateSubject={vault.updateSubject}
            onUpdateChapter={vault.updateChapter}
            onSaveCard={vault.saveCard}
            onDeleteCard={vault.deleteCard}
            onCreateManualCard={() =>
              vault.createManualCard(state.title || 'Document.pdf', state.currentPage)
            }
            onOpenExport={() => {
              vault.setRequireClearPrompt(false);
              vault.setIsExportModalOpen(true);
            }}
            onClose={() => setIsVaultOpen(false)}
          />
        )}
      </main>

      {vault.isExportModalOpen && (
        <ExportVaultModal
          cards={vault.cards}
          requireClearPrompt={vault.requireClearPrompt}
          onExport={vault.exportVaultZip}
          onClose={() => {
            vault.setIsExportModalOpen(false);
            vault.setRequireClearPrompt(false);
          }}
        />
      )}

      {isFullscreen && (
        <button
          type="button"
          onClick={() => void exitFullscreen()}
          title="Exit fullscreen (Esc)"
          aria-label="Exit fullscreen"
          className="fixed top-3 right-3 z-40 p-2 rounded-lg bg-slate-900/70 text-white opacity-20 hover:opacity-100 transition-opacity cursor-pointer"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      )}

      {isDraggingFile && (
        <div className="absolute inset-0 z-50 bg-teal-600/15 backdrop-blur-[2px] border-2 border-dashed border-teal-500 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-lg text-sm font-semibold text-[var(--color-text)]">
            Drop PDF file to open
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
