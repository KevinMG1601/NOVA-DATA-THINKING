import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { CashClosingEvidence } from '@/types';
import { formatDateTime } from '@/utils/dates';

interface PhotoViewerProps {
  items: Array<CashClosingEvidence & { url?: string; mime?: string; filename?: string }>;
  index: number;
  onClose: () => void;
  onIndex: (index: number) => void;
  footer?: ReactNode;
}

export function PhotoViewer({ items, index, onClose, onIndex, footer }: PhotoViewerProps) {
  const current = items[index];
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; panX: number; panY: number; pointerId: number } | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;
  const zoomed = zoom > 1;

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    dialogRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.2 : -0.2;
      setZoom((value) => {
        const next = Math.min(4, Math.max(1, Math.round((value + delta) * 100) / 100));
        if (next === 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [index, current?.url]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight' && hasNext) onIndex(index + 1);
      if (event.key === 'ArrowLeft' && hasPrev) onIndex(index - 1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, hasPrev, index, onClose, onIndex]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button, a')) return;
    if (zoomed) {
      drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y, pointerId: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    swipe.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    setPan({
      x: start.panX + event.clientX - start.x,
      y: start.panY + event.clientY - start.y,
    });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
      return;
    }
    const start = swipe.current;
    swipe.current = null;
    if (!start || zoomed) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx > 0 && hasPrev) onIndex(index - 1);
    if (dx < 0 && hasNext) onIndex(index + 1);
  }

  if (!current) return null;
  const isImage = current.mime?.startsWith('image/') || Boolean(current.url);

  return (
    <div className="photo-viewer" role="dialog" aria-modal="true" aria-label={current.label} ref={dialogRef} tabIndex={-1}>
      <div className="photo-viewer-head">
        <p>{current.label} · {index + 1} de {items.length}</p>
        <div className="photo-viewer-actions">
          {current.url ? (
            <a className="photo-viewer-icon" href={current.url} download={current.filename || current.label} aria-label="Descargar">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M12 4v12M7 11l5 5 5-5M5 19h14" />
              </svg>
            </a>
          ) : null}
          <button type="button" className="photo-viewer-icon" onClick={onClose} aria-label="Cerrar">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      </div>
      <div
        ref={stageRef}
        className={`photo-viewer-stage${zoomed ? ' is-zoomed' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => {
          setZoom((value) => (value > 1 ? 1 : 2));
          setPan({ x: 0, y: 0 });
        }}
      >
        {hasPrev ? (
          <button type="button" className="photo-viewer-nav prev" aria-label="Foto anterior" onClick={() => onIndex(index - 1)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M15 5 8 12l7 7" />
            </svg>
          </button>
        ) : null}
        {isImage && current.url ? (
          <img
            src={current.url}
            alt={current.label}
            draggable={false}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          />
        ) : current.mime === 'application/pdf' && current.url ? (
          <iframe className="pdf-frame" title={current.label} src={current.url} />
        ) : (
          <p>Cargando foto…</p>
        )}
        {hasNext ? (
          <button type="button" className="photo-viewer-nav next" aria-label="Foto siguiente" onClick={() => onIndex(index + 1)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ) : null}
      </div>
      {footer ? <div className="photo-viewer-foot">{footer}</div> : (
        <p className="help">
          {current.filename ? <>{current.filename} · </> : null}
          {current.at ? formatDateTime(current.at) : null}
          {current.uploadedBy ? ` · ${current.uploadedBy}` : ''}
        </p>
      )}
    </div>
  );
}
