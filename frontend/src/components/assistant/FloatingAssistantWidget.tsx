import { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, X, Maximize2, GripHorizontal, Minus, Square } from 'lucide-react';
import AssistantChat from './AssistantChat';

const POS_STORAGE_KEY = 'workmate-assistant-widget-pos';
const SIZE_STORAGE_KEY = 'workmate-assistant-widget-size';
const MARGIN = 16;
const MIN_WIDTH = 300;
const MIN_HEIGHT = 360;
const PILL_SIZE = { width: 116, height: 46 };
const MINIMIZED_SIZE = { width: 260, height: 46 };

type WidgetMode = 'closed' | 'open' | 'minimized';
type ResizeDir = 'right' | 'bottom' | 'left' | 'bottom-right' | 'bottom-left';

interface Position {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

function clampSize(size: Size): Size {
  if (typeof window === 'undefined') return size;
  const maxW = Math.max(MIN_WIDTH, window.innerWidth - MARGIN * 2);
  const maxH = Math.max(MIN_HEIGHT, window.innerHeight - MARGIN * 2);
  return {
    width: Math.min(Math.max(MIN_WIDTH, size.width), maxW),
    height: Math.min(Math.max(MIN_HEIGHT, size.height), maxH),
  };
}

function getActiveDimensions(mode: WidgetMode, openSize: Size): Size {
  if (mode === 'closed') return PILL_SIZE;
  if (mode === 'minimized') return MINIMIZED_SIZE;
  return clampSize(openSize);
}

function clampPosition(pos: Position, mode: WidgetMode, openSize: Size): Position {
  if (typeof window === 'undefined') return pos;
  const { width, height } = getActiveDimensions(mode, openSize);
  const maxX = Math.max(MARGIN, window.innerWidth - width - MARGIN);
  const maxY = Math.max(MARGIN, window.innerHeight - height - MARGIN);
  return {
    x: Math.min(Math.max(MARGIN, pos.x), maxX),
    y: Math.min(Math.max(MARGIN, pos.y), maxY),
  };
}

function getInitialSize(): Size {
  if (typeof window === 'undefined') return { width: 390, height: 540 };
  try {
    const saved = localStorage.getItem(SIZE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Size;
      if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
        return clampSize(parsed);
      }
    }
  } catch {
    // Ignore invalid stored size
  }
  return clampSize({ width: 390, height: 540 });
}

function getBottomRightPosition(dim: Size): Position {
  if (typeof window === 'undefined') return { x: 20, y: 20 };
  return {
    x: Math.max(MARGIN, window.innerWidth - dim.width - 20),
    y: Math.max(MARGIN, window.innerHeight - dim.height - 20),
  };
}

function getInitialPosition(): Position {
  if (typeof window === 'undefined') return { x: 20, y: 20 };
  try {
    const saved = localStorage.getItem(POS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Position;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return clampPosition(parsed, 'closed', { width: 390, height: 540 });
      }
    }
  } catch {
    // Ignore invalid stored coordinates
  }
  return getBottomRightPosition(PILL_SIZE);
}

export default function FloatingAssistantWidget() {
  const [mode, setMode] = useState<WidgetMode>('closed');
  const [size, setSize] = useState<Size>(getInitialSize);
  const [position, setPosition] = useState<Position>(getInitialPosition);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const resizeRef = useRef<{
    dir: ResizeDir;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);

  const location = useLocation();
  const navigate = useNavigate();

  const savePosition = useCallback((next: Position, activeMode: WidgetMode, activeSize: Size) => {
    const clamped = clampPosition(next, activeMode, activeSize);
    setPosition(clamped);
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(clamped));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const saveSize = useCallback((next: Size) => {
    const clamped = clampSize(next);
    setSize(clamped);
    try {
      localStorage.setItem(SIZE_STORAGE_KEY, JSON.stringify(clamped));
    } catch {
      // Ignore storage errors
    }
    return clamped;
  }, []);

  // Re-clamp when mode or window size changes
  useEffect(() => {
    setPosition((prev) => clampPosition(prev, mode, size));
  }, [mode, size]);

  useEffect(() => {
    const onResize = () => {
      setSize((prevSize) => {
        const nextSize = clampSize(prevSize);
        setPosition((prevPos) => clampPosition(prevPos, mode, nextSize));
        return nextSize;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [mode]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (drag) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) >= 5) {
          drag.moved = true;
          setDragging(true);
        }
        if (drag.moved) {
          savePosition({ x: drag.originX + dx, y: drag.originY + dy }, mode, size);
        }
        return;
      }

      const resize = resizeRef.current;
      if (resize) {
        const dx = e.clientX - resize.startX;
        const dy = e.clientY - resize.startY;

        let nextW = resize.originW;
        let nextH = resize.originH;
        let nextX = resize.originX;

        if (resize.dir === 'right' || resize.dir === 'bottom-right') {
          const maxRightW = window.innerWidth - resize.originX - MARGIN;
          nextW = Math.min(Math.max(MIN_WIDTH, resize.originW + dx), maxRightW);
        }
        if (resize.dir === 'left' || resize.dir === 'bottom-left') {
          const maxDelta = resize.originW - MIN_WIDTH;
          const clampedDx = Math.min(Math.max(dx, -(resize.originX - MARGIN)), maxDelta);
          nextX = resize.originX + clampedDx;
          nextW = resize.originW - clampedDx;
        }
        if (resize.dir === 'bottom' || resize.dir === 'bottom-right' || resize.dir === 'bottom-left') {
          const maxBottomH = window.innerHeight - resize.originY - MARGIN;
          nextH = Math.min(Math.max(MIN_HEIGHT, resize.originH + dy), maxBottomH);
        }

        const clampedSize = saveSize({ width: nextW, height: nextH });
        savePosition({ x: nextX, y: resize.originY }, 'open', clampedSize);
      }
    };

    const onPointerUp = () => {
      const drag = dragRef.current;
      if (drag) {
        const wasMoved = drag.moved;
        dragRef.current = null;
        setDragging(false);

        if (mode === 'closed' && !wasMoved) {
          setMode('open');
        }
      }
      if (resizeRef.current) {
        resizeRef.current = null;
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [mode, size, savePosition, saveSize]);

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    };
  };

  const startResize = (dir: ResizeDir) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const clamped = clampSize(size);
    resizeRef.current = {
      dir,
      startX: e.clientX,
      startY: e.clientY,
      originX: position.x,
      originY: position.y,
      originW: clamped.width,
      originH: clamped.height,
    };
  };

  // Avoid duplicating the chat UI when already on the dedicated /assistant page
  if (location.pathname === '/assistant') {
    return null;
  }

  const activeSize = getActiveDimensions(mode, size);

  return (
    <div
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      className="fixed z-50 select-none"
    >
      {mode === 'open' && (
        <div
          style={{ width: `${activeSize.width}px`, height: `${activeSize.height}px` }}
          className="relative rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col overflow-hidden"
        >
          {/* Draggable Header */}
          <div
            onPointerDown={startDrag}
            className={`flex items-center justify-between px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white touch-none ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            title="Drag to move"
          >
            <div className="flex items-center gap-2">
              <GripHorizontal size={15} className="opacity-75" />
              <Sparkles size={16} />
              <span className="text-sm font-semibold">AI Assistant</span>
            </div>
            <div
              className="flex items-center gap-1"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  setMode('minimized');
                  setPosition(getBottomRightPosition(MINIMIZED_SIZE));
                }}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                title="Minimize"
                aria-label="Minimize"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('closed');
                  navigate('/assistant');
                }}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                title="Open full page"
                aria-label="Open full page"
              >
                <Maximize2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('closed');
                  setPosition(getBottomRightPosition(PILL_SIZE));
                }}
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
                title="Close"
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <AssistantChat compact className="flex-1 min-h-0 select-text" />

          {/* Resize Handles */}
          <div
            onPointerDown={startResize('left')}
            className="absolute left-0 top-12 bottom-3 w-1.5 cursor-ew-resize hover:bg-blue-500/20 transition-colors touch-none"
            title="Resize width"
          />
          <div
            onPointerDown={startResize('right')}
            className="absolute right-0 top-12 bottom-3 w-1.5 cursor-ew-resize hover:bg-blue-500/20 transition-colors touch-none"
            title="Resize width"
          />
          <div
            onPointerDown={startResize('bottom')}
            className="absolute left-3 right-3 bottom-0 h-1.5 cursor-ns-resize hover:bg-blue-500/20 transition-colors touch-none"
            title="Resize height"
          />
          <div
            onPointerDown={startResize('bottom-left')}
            className="absolute left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize touch-none"
            title="Resize"
          />
          <div
            onPointerDown={startResize('bottom-right')}
            className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize flex items-end justify-end p-0.5 touch-none"
            title="Resize"
          >
            <span className="w-2 h-2 border-r-2 border-b-2 border-slate-400/70 rounded-br-xs" />
          </div>
        </div>
      )}

      {mode === 'minimized' && (
        <div
          style={{ width: `${MINIMIZED_SIZE.width}px` }}
          onPointerDown={startDrag}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl shadow-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white touch-none ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          title="Drag to move or restore"
        >
          <div className="flex items-center gap-2">
            <GripHorizontal size={14} className="opacity-75" />
            <Sparkles size={15} />
            <span className="text-xs font-semibold">AI Assistant</span>
          </div>
          <div
            className="flex items-center gap-1"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMode('open')}
              className="p-1 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              title="Restore"
              aria-label="Restore"
            >
              <Square size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('closed');
                navigate('/assistant');
              }}
              className="p-1 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              title="Open full page"
              aria-label="Open full page"
            >
              <Maximize2 size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('closed');
                setPosition(getBottomRightPosition(PILL_SIZE));
              }}
              className="p-1 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              title="Close"
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {mode === 'closed' && (
        <button
          type="button"
          onPointerDown={startDrag}
          className={`flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-lg hover:shadow-xl transition-shadow touch-none ${
            dragging ? 'cursor-grabbing scale-105' : 'cursor-grab active:scale-95'
          }`}
          title="Drag to move or click to open AI Assistant"
        >
          <Sparkles size={18} />
          <span className="text-sm font-semibold">Ask AI</span>
        </button>
      )}
    </div>
  );
}
