import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CashClosingEvidence } from '@/types';
import { evidenceService } from '@/services/evidenceService';
import { PhotoViewer } from '@/components/PhotoViewer';

interface GalleryItemContext {
  item: CashClosingEvidence;
  index: number;
}

interface EvidenceGalleryProps {
  items: CashClosingEvidence[];
  viewerIndex?: number | null;
  onViewerIndexChange?: (index: number | null) => void;
  viewerFooter?: (ctx: GalleryItemContext) => ReactNode;
  itemFooter?: (ctx: GalleryItemContext) => ReactNode;
  itemClassName?: (ctx: GalleryItemContext) => string | undefined;
  cashId?: string;
}

interface SlottedEvidence extends CashClosingEvidence {
  slot: number;
}

interface LoadedItem extends SlottedEvidence {
  thumb?: string;
  url?: string;
  mime?: string;
  filename?: string;
  error?: string;
}

export function evidenceKey(id: string, index: number): string {
  return `${index}:${id}`;
}

export function gallerySlots(items: CashClosingEvidence[]): SlottedEvidence[] {
  return items.filter((item) => item.id).map((item, slot) => ({ ...item, slot }));
}

function fileKind(mime?: string, filename?: string): 'image' | 'pdf' | 'file' {
  if (mime?.startsWith('image/')) return 'image';
  if (mime === 'application/pdf' || filename?.toLowerCase().endsWith('.pdf')) return 'pdf';
  return 'file';
}

export function patchItem(current: LoadedItem[], item: CashClosingEvidence, slot: number, patch: Partial<LoadedItem>): LoadedItem[] {
  const next = [...current];
  const at = next.findIndex((entry) => entry.slot === slot);
  const base = at >= 0 ? next[at]! : item;
  const merged: LoadedItem = { ...base, ...patch, id: item.id, label: item.label, slot };
  if (at >= 0) next[at] = merged;
  else next.push(merged);
  return next;
}

export function displayGallery(visible: SlottedEvidence[], loaded: LoadedItem[]): LoadedItem[] {
  return visible.map((item) => {
    const known = loaded.find((entry) => entry.slot === item.slot);
    return known ? { ...known, ...item, slot: item.slot } : { ...item };
  });
}

export function EvidenceGallery({
  items,
  viewerIndex,
  onViewerIndexChange,
  viewerFooter,
  itemFooter,
  itemClassName,
  cashId,
}: EvidenceGalleryProps) {
  const visible = gallerySlots(items);
  const [loaded, setLoaded] = useState<LoadedItem[]>([]);
  const [internalIndex, setInternalIndex] = useState<number | null>(null);
  const index = viewerIndex !== undefined ? viewerIndex : internalIndex;
  const loadedRef = useRef(loaded);
  const urlsRef = useRef<string[]>([]);
  const fullGen = useRef(0);
  loadedRef.current = loaded;

  function setIndex(next: number | null) {
    onViewerIndexChange?.(next);
    if (viewerIndex === undefined) setInternalIndex(next);
  }

  const ids = visible.map((item) => evidenceKey(item.id, item.slot)).join(',');
  const galleryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const started = new Set<number>();
    setLoaded([]);
    const loadThumb = (item: CashClosingEvidence, slot: number) => {
      if (started.has(slot)) return;
      started.add(slot);
      void evidenceService.fetch(item.id, 'thumb', cashId).then((file) => {
        if (cancelled) return;
        const thumb = URL.createObjectURL(file.blob);
        urlsRef.current.push(thumb);
        setLoaded((current) => patchItem(current, item, slot, { thumb, mime: file.mime, filename: file.filename, error: undefined }));
      }).catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'No se pudo abrir este archivo.';
        setLoaded((current) => patchItem(current, item, slot, { error: message }));
      });
    };
    const root = galleryRef.current;
    const nodes = root ? [...root.querySelectorAll<HTMLElement>('[data-evidence-slot]')] : [];
    const bySlot = new Map(visible.map((item) => [String(item.slot), item]));
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const item = bySlot.get((entry.target as HTMLElement).dataset.evidenceSlot || '');
        if (item) loadThumb(item, item.slot);
        observer?.unobserve(entry.target);
      }
    }, { rootMargin: '200px' });
    if (!nodes.length || !observer) visible.slice(0, 4).forEach((item) => loadThumb(item, item.slot));
    else {
      nodes.slice(0, 4).forEach((node) => {
        const item = bySlot.get(node.dataset.evidenceSlot || '');
        if (item) loadThumb(item, item.slot);
      });
      nodes.slice(4).forEach((node) => observer.observe(node));
    }
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [ids, cashId]);

  useEffect(() => () => {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = [];
  }, [ids]);

  useEffect(() => {
    if (index == null) return;
    const gen = ++fullGen.current;
    const around = [index - 1, index, index + 1];
    for (const position of around) {
      const item = visible[position];
      if (!item) continue;
      const known = loadedRef.current.find((entry) => entry.slot === item.slot);
      if (known?.url) continue;
      void evidenceService.fetch(item.id, 'full', cashId).then((file) => {
        if (fullGen.current !== gen) return;
        const url = URL.createObjectURL(file.blob);
        urlsRef.current.push(url);
        setLoaded((current) => patchItem(current, item, item.slot, { url, mime: file.mime, filename: file.filename }));
      }).catch(() => undefined);
    }
  }, [index, ids]);

  if (!visible.length) return <p className="help">Sin evidencias.</p>;

  const display = displayGallery(visible, loaded);

  function contextFor(item: LoadedItem, itemIndex: number): GalleryItemContext {
    const meta = visible[itemIndex];
    return { item: { ...item, ...(meta || {}), id: meta?.id ?? item.id, label: meta?.label ?? item.label }, index: itemIndex };
  }

  const viewerItems = display.map((item) => ({ ...item, url: item.url || item.thumb }));

  return (
    <>
      <div className="gallery" ref={galleryRef}>
        {display.map((item, itemIndex) => {
          const kind = fileKind(item.mime, item.filename);
          const ctx = contextFor(item, itemIndex);
          const tone = ctx.item.tone ?? item.tone;
          const badge = ctx.item.badge ?? item.badge;
          const label = ctx.item.label ?? item.label;
          const extraClass = itemClassName?.(ctx);
          const footer = itemFooter?.(ctx);
          const pending = !item.thumb && !item.error && !item.mime;
          const photo = (
            <>
              {badge ? <span className={`gallery-flag${tone ? ` gallery-flag--${tone}` : ''}`}>{badge}</span> : null}
              {item.thumb && kind === 'image' ? (
                <img src={item.thumb} alt={label} loading="lazy" />
              ) : pending ? (
                <div className="skeleton gallery-thumb-skeleton" aria-hidden="true" />
              ) : (
                <div className={`gallery-doc${item.error ? ' error' : ''}`}>
                  <span className="gallery-doc-badge">{item.error ? 'Error' : kind === 'pdf' ? 'PDF' : 'Archivo'}</span>
                  <b>{item.error || (kind === 'pdf' ? 'Documento PDF' : 'Documento')}</b>
                  <small>{item.error ? 'No se pudo cargar' : item.filename || 'Abrir documento'}</small>
                </div>
              )}
            </>
          );

          if (footer) {
            return (
              <article key={evidenceKey(item.id, itemIndex)} data-evidence-slot={itemIndex} className={['gallery-card', tone ? `gallery-item--${tone}` : '', extraClass].filter(Boolean).join(' ')}>
                <button type="button" className="gallery-thumb" disabled={Boolean(item.error) && !item.thumb} onClick={() => setIndex(itemIndex)}>
                  {photo}
                </button>
                <div className="gallery-card-body">
                  <small>{label}</small>
                  {footer}
                </div>
              </article>
            );
          }

          return (
            <button type="button" key={evidenceKey(item.id, itemIndex)} data-evidence-slot={itemIndex} className={tone ? `gallery-item--${tone}` : undefined} disabled={Boolean(item.error) && !item.thumb} onClick={() => setIndex(itemIndex)}>
              {photo}
              <small>{label}</small>
            </button>
          );
        })}
      </div>
      {index != null && display[index] ? (
        <PhotoViewer
          items={viewerItems}
          index={index}
          onClose={() => setIndex(null)}
          onIndex={setIndex}
          footer={viewerFooter ? viewerFooter(contextFor(display[index], index)) : undefined}
        />
      ) : null}
    </>
  );
}
