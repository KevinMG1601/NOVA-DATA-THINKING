import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { CurrencyInput } from '@/components/CurrencyInput';
import { parseCOPInput } from '@/utils/money';
import { GALLERY_IMAGE_ERROR } from '@/utils/galleryImage';
import { cropImageFile } from '@/utils/perspectiveCrop';
import {
  CROP_HANDLES,
  DEFAULT_RECT,
  FULL_RECT,
  moveFreeCrop,
  resizeFreeCrop,
  cornersFromRect,
  moveCrop,
  resizeCrop,
  type CropHandle,
  type CropRect,
} from '@/utils/cropRect';

export const DEFAULT_CORNERS = cornersFromRect(DEFAULT_RECT);

export interface CropTransferDetail {
  amount: string;
  label: '' | 'decoracion';
}

interface CropItem {
  file: File;
  rect: CropRect;
  cropped?: File;
  amount: string;
  label: '' | 'decoracion';
}

interface PhotoCropperProps {
  files: File[];
  onCancel: () => void;
  onConfirmAll: (files: File[], details?: CropTransferDetail[]) => void;
  onRemove?: (index: number) => void;
  captureTransfer?: boolean;
  fullFrame?: boolean;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function PhotoCropper({ files, onCancel, onConfirmAll, onRemove, captureTransfer = false, fullFrame = false }: PhotoCropperProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const boxRef = useRef<Box>({ left: 0, top: 0, width: 1, height: 1 });
  const dragRef = useRef<{ handle: CropHandle | 'move'; start: CropRect; originX: number; originY: number } | null>(null);
  const fullFrameRef = useRef(fullFrame);
  fullFrameRef.current = fullFrame;
  const openingRect = fullFrame ? FULL_RECT : DEFAULT_RECT;
  const [items, setItems] = useState<CropItem[]>(() => files.map((file) => ({ file, rect: { ...openingRect }, amount: '', label: '' })));
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box>(boxRef.current);
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);
  const [error, setError] = useState('');
  const current = items[index];
  const [url, setUrl] = useState('');

  useEffect(() => {
    setItems(files.map((file, fileIndex) => items[fileIndex] && items[fileIndex].file === file
      ? items[fileIndex]
      : { file, rect: { ...(fullFrame ? FULL_RECT : DEFAULT_RECT) }, amount: '', label: '' }));
    setIndex((currentIndex) => Math.min(currentIndex, Math.max(0, files.length - 1)));
  }, [files]);

  useEffect(() => {
    if (!current) return undefined;
    const next = URL.createObjectURL(current.file);
    setUrl(next);
    setBroken(false);
    setError('');
    return () => URL.revokeObjectURL(next);
  }, [current?.file]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  function measure() {
    const wrap = wrapRef.current;
    const image = imgRef.current;
    if (!wrap || !image?.naturalWidth) return;
    const bounds = wrap.getBoundingClientRect();
    const scale = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
    const next = {
      left: (bounds.width - image.naturalWidth * scale) / 2,
      top: (bounds.height - image.naturalHeight * scale) / 2,
      width: image.naturalWidth * scale,
      height: image.naturalHeight * scale,
    };
    boxRef.current = next;
    setBox(next);
  }

  useEffect(() => {
    measure();
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [url]);

  function pointerToNorm(event: PointerEvent) {
    const wrap = wrapRef.current?.getBoundingClientRect();
    const currentBox = boxRef.current;
    if (!wrap) return { x: 0, y: 0 };
    return {
      x: (event.clientX - wrap.left - currentBox.left) / currentBox.width,
      y: (event.clientY - wrap.top - currentBox.top) / currentBox.height,
    };
  }

  useEffect(() => {
    function move(event: PointerEvent) {
      const drag = dragRef.current;
      if (!drag) return;
      const point = pointerToNorm(event);
      setItems((prev) => prev.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const move = fullFrameRef.current ? moveFreeCrop : moveCrop;
        const resize = fullFrameRef.current ? resizeFreeCrop : resizeCrop;
        const rect = drag.handle === 'move'
          ? move(drag.start, point.x - drag.originX, point.y - drag.originY)
          : resize(drag.start, drag.handle, point);
        return { ...item, rect };
      }));
    }
    function up() {
      dragRef.current = null;
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [index]);

  function beginDrag(handle: CropHandle | 'move', event: ReactPointerEvent<HTMLElement>) {
    if (!current) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const origin = pointerToNorm(event.nativeEvent);
    dragRef.current = { handle, start: current.rect, originX: origin.x, originY: origin.y };
  }

  async function confirmCurrent(useOriginal = false) {
    const item = items[index];
    const image = imgRef.current;
    if (!item || broken || !image?.naturalWidth) {
      setError(GALLERY_IMAGE_ERROR);
      return;
    }
    if (captureTransfer && (parseCOPInput(item.amount) || 0) <= 0) {
      setError('Escribe el valor de esta transferencia.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      let cropped = item.file;
      if (!useOriginal) {
        const natural = cornersFromRect(item.rect).map((corner) => ({
          x: corner.x * image.naturalWidth,
          y: corner.y * image.naturalHeight,
        }));
        cropped = await cropImageFile(item.file, natural);
      }
      const nextItems = items.map((entry, entryIndex) => entryIndex === index ? { ...entry, cropped } : entry);
      setItems(nextItems);
      if (index < nextItems.length - 1) {
        setIndex(index + 1);
        setBusy(false);
        return;
      }
      onConfirmAll(
        nextItems.map((entry) => entry.cropped ?? entry.file),
        captureTransfer ? nextItems.map((entry) => ({ amount: entry.amount, label: entry.label })) : undefined,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo recortar la foto.');
      setBusy(false);
    }
  }

  function removeCurrent() {
    if (!onRemove || !current) return;
    onRemove(index);
    if (items.length <= 1) {
      onCancel();
      return;
    }
    setItems((currentItems) => currentItems.filter((_, itemIndex) => itemIndex !== index));
    setIndex((value) => Math.max(0, Math.min(value, items.length - 2)));
  }

  if (!current) return null;
  const rect = current.rect;

  return (
    <div className="crop-overlay" role="dialog" aria-modal="true" aria-label="Recortar foto">
      <header className="crop-head">
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>Cancelar</button>
        <p>
          <strong>Recortar</strong>
          <small>{index + 1} de {items.length}</small>
        </p>
        {onRemove ? (
          <button type="button" className="crop-icon-btn" disabled={busy} aria-label="Quitar esta foto" onClick={removeCurrent}>
            <CloseIcon />
          </button>
        ) : <span />}
      </header>
      <p className="crop-hint">{fullFrame
        ? 'El recuadro cubre toda la foto. Muévelo solo si quieres recortar.'
        : 'Arrastra los lados o las esquinas. El recuadro se mantiene cuadrado.'}</p>
      <div className="crop-stage" ref={wrapRef}>
        <img
          ref={imgRef}
          src={url}
          alt={broken ? '' : `Foto ${index + 1} de ${items.length}`}
          draggable={false}
          onLoad={() => { setBroken(false); measure(); }}
          onError={() => { setBroken(true); setError(GALLERY_IMAGE_ERROR); }}
        />
        {broken ? null : <div
          className="crop-box"
          style={{
            left: box.left + rect.x * box.width,
            top: box.top + rect.y * box.height,
            width: rect.w * box.width,
            height: rect.h * box.height,
          }}
          onPointerDown={(event) => beginDrag('move', event)}
        >
          {CROP_HANDLES.map((handle) => (
            <button
              key={handle.id}
              type="button"
              className={`crop-handle ${handle.className}`}
              aria-label={handle.label}
              onPointerDown={(event) => beginDrag(handle.id, event)}
            />
          ))}
        </div>}
      </div>
      {captureTransfer ? (
        <div className="crop-transfer">
          <CurrencyInput
            label="Valor de esta transferencia (COP)"
            required
            value={current.amount}
            onChange={(event) => setItems((prev) => prev.map((entry, entryIndex) => entryIndex === index ? { ...entry, amount: event.target.value } : entry))}
          />
          <button
            type="button"
            className={`choice-card ${current.label === 'decoracion' ? 'selected' : ''}`}
            onClick={() => setItems((prev) => prev.map((entry, entryIndex) => entryIndex === index ? { ...entry, label: entry.label === 'decoracion' ? '' : 'decoracion' } : entry))}
          >
            <strong>Decoración</strong>
            <small>Márcala si esta transferencia es de decoraciones.</small>
          </button>
        </div>
      ) : null}
      {error ? <p className="camera-error">{error}</p> : null}
      <div className="crop-toolbar">
        {index > 0 ? (
          <button type="button" className="btn btn-ghost crop-toolbar-back" disabled={busy} onClick={() => setIndex((value) => Math.max(0, value - 1))}>
            Anterior
          </button>
        ) : null}
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void confirmCurrent(true)}>Usar así</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirmCurrent(false)}>
          {busy ? 'Recortando…' : index === items.length - 1 ? 'Recortar' : 'Recortar y siguiente'}
        </button>
      </div>
    </div>
  );
}
