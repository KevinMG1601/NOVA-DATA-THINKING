import { useEffect, useId, useRef, useState } from 'react';
import { MAX_EVIDENCE_BYTES, MAX_EVIDENCE_MB } from '@/types';
import { evidenceService } from '@/services/evidenceService';
import { CameraCapture } from '@/components/CameraCapture';
import { PhotoCropper, type CropTransferDetail } from '@/components/PhotoCropper';
import { PhotoViewer } from '@/components/PhotoViewer';
import { looksLikeImage, prepareGalleryImage } from '@/utils/galleryImage';
import { fileFingerprint } from '@/utils/imageOptimize';
import type { CashClosingEvidence } from '@/types';
import { withUploadRetry } from '@/utils/uploadRetry';
import { centsFromCOP, formatCOP, parseCOPInput } from '@/utils/money';
import { clipboardImageFiles, clipboardPasteEnabled, pasteGoesToText, readClipboardImages } from '@/utils/clipboardPaste';

let activeUploaderId = '';

export interface LocalEvidence {
  key: string;
  file: File;
  preview: string;
  progress: number;
  remoteId?: string;
  error?: string;
  hash?: string;
  amount?: string;
  label?: '' | 'decoracion';
}

interface EvidenceUploaderProps {
  label: string;
  branch: string;
  required?: boolean;
  multiple?: boolean;
  capture?: boolean;
  accept?: string;
  maxFiles?: number;
  value?: string[];
  onChange: (ids: string[]) => void;
  help?: string;
  captureTransfer?: boolean;
  onTransferReady?: (detail: { id: string; amount: string; label: '' | 'decoracion' }) => void;
  transferDetails?: Array<{ id: string; amount: string; label: '' | 'decoracion' }>;
  dropzone?: boolean;
}

function UploadRing({ done, total }: { done: number; total: number }) {
  const radius = 18;
  const circ = 2 * Math.PI * radius;
  const filled = total === 0 ? 0 : (done / total) * circ;
  return (
    <span className="upload-ring" aria-label={`${done} de ${total} comprobantes subidos`}>
      <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
        <circle cx="26" cy="26" r={radius} fill="none" stroke="currentColor" strokeWidth="4" opacity="0.25" />
        <circle
          cx="26"
          cy="26"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circ}`}
          transform="rotate(-90 26 26)"
        />
      </svg>
      <b>{done}/{total}</b>
    </span>
  );
}

function UploadStatus({ status }: { status: 'loaded' | 'loading' | 'failed' }) {
  const label = status === 'loaded' ? 'Cargada' : status === 'loading' ? 'Cargando' : 'No cargó';
  return (
    <span className={`upload-status upload-status--${status}`} aria-label={label}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="var(--panel)" stroke="currentColor" strokeWidth="1.8" />
        {status === 'loaded' ? <path d="M7.5 12.2 10.4 15.1 16.5 8.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
        {status === 'loading' ? <path d="M12 6.5a5.5 5.5 0 0 1 5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
        {status === 'failed' ? <path d="M9 9l6 6M15 9l-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : null}
      </svg>
    </span>
  );
}

function fromRemoteIds(ids: string[]): LocalEvidence[] {
  return ids.map((id) => ({
    key: id,
    file: new File([], id, { type: 'image/jpeg' }),
    preview: '',
    progress: 100,
    remoteId: id,
  }));
}

const uploadLimit = 2;
const inflight = new Set<Promise<unknown>>();

async function withLimit<T>(task: () => Promise<T>): Promise<T> {
  while (inflight.size >= uploadLimit) {
    await Promise.race(inflight);
  }
  const pending = task();
  inflight.add(pending);
  try {
    return await pending;
  } finally {
    inflight.delete(pending);
  }
}

export function EvidenceUploader({
  label,
  branch,
  required,
  multiple,
  capture,
  accept = 'image/png,image/jpeg,application/pdf',
  maxFiles = 1,
  value,
  onChange,
  help,
  captureTransfer = false,
  onTransferReady,
  transferDetails = [],
  dropzone = false,
}: EvidenceUploaderProps) {
  const uploaderId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const galleryId = useId();
  const nativeId = useId();
  const pdfId = useId();
  const galleryRef = useRef<HTMLInputElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<LocalEvidence[]>(() => fromRemoteIds(value ?? []));
  const [formError, setFormError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const onChangeRef = useRef(onChange);
  const onTransferReadyRef = useRef(onTransferReady);
  onChangeRef.current = onChange;
  onTransferReadyRef.current = onTransferReady;
  const itemsRef = useRef<LocalEvidence[]>([]);
  itemsRef.current = items;
  const hashes = useRef(new Set<string>());
  const skipEmit = useRef(true);
  const pendingRef = useRef<File[]>([]);
  const ingestRef = useRef<(list: FileList | File[] | null) => Promise<void>>(async () => undefined);
  pendingRef.current = pendingFiles;
  const allowPdf = accept.includes('pdf');
  const allowImages = !accept || accept.includes('image') || accept.includes('*');
  const showCamera = Boolean(capture) || allowImages;

  useEffect(() => {
    const ids = items.map((item) => item.remoteId).filter((id): id is string => Boolean(id));
    if (skipEmit.current) {
      skipEmit.current = false;
      return;
    }
    onChangeRef.current(ids);
  }, [items]);

  useEffect(() => {
    if (!value?.length) return;
    const current = itemsRef.current.map((item) => item.remoteId).filter((id): id is string => Boolean(id));
    const missing = value.filter((id) => !current.includes(id));
    if (!missing.length) return;
    skipEmit.current = true;
    setItems(fromRemoteIds(value));
  }, [value?.join(',')]);

  useEffect(() => {
    let cancelled = false;
    items.filter((item) => item.remoteId && !item.preview).forEach((item) => {
      void evidenceService.fetch(item.remoteId as string, 'thumb').then((file) => {
        if (cancelled) return;
        const preview = URL.createObjectURL(file.blob);
        setItems((current) => current.map((entry) => entry.key === item.key && !entry.preview ? { ...entry, preview } : entry));
      }).catch(() => undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [items.map((item) => item.remoteId).join(',')]);

  useEffect(() => () => {
    itemsRef.current.forEach((item) => URL.revokeObjectURL(item.preview));
  }, []);

  async function uploadOne(local: LocalEvidence) {
    try {
      if (!branch) throw new Error('Selecciona una sede antes de cargar evidencias.');
      const remoteId = await withLimit(() => withUploadRetry(() => evidenceService.upload(local.file, branch)));
      setItems((current) => current.map((item) => item.key === local.key ? { ...item, progress: 100, remoteId, error: undefined } : item));
      if (local.amount) onTransferReadyRef.current?.({ id: remoteId, amount: local.amount, label: local.label || '' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo cargar el archivo.';
      setItems((current) => current.map((item) => item.key === local.key ? { ...item, error: message, progress: 0 } : item));
    }
  }

  async function addFiles(fileList: FileList | File[] | null, details?: CropTransferDetail[]) {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    if (itemsRef.current.length + incoming.length > maxFiles) {
      setFormError(`Máximo ${maxFiles} archivo(s).`);
      return;
    }
    setFormError('');
    for (const [fileIndex, file] of incoming.entries()) {
      const detail = details?.[fileIndex];
      if (file.size > MAX_EVIDENCE_BYTES) {
        setFormError(`El archivo debe pesar máximo ${MAX_EVIDENCE_MB} MB.`);
        continue;
      }
      const hash = await fileFingerprint(file).catch(() => `${file.name}-${file.size}`);
      if (hashes.current.has(hash) || itemsRef.current.some((item) => item.hash === hash)) {
        setFormError('Ese archivo ya está en la lista.');
        continue;
      }
      hashes.current.add(hash);
      const local: LocalEvidence = {
        key: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        preview: URL.createObjectURL(file),
        progress: 15,
        hash,
        amount: detail?.amount,
        label: detail?.label,
      };
      setItems((current) => [...current, local]);
      await uploadOne(local);
    }
  }

  async function ingest(list: FileList | File[] | null) {
    if (!list) return;
    const files = Array.from(list);
    const images = files.filter((file) => looksLikeImage(file));
    const other = files.filter((file) => !looksLikeImage(file));
    if (other.length) void addFiles(other).catch(() => undefined);
    const ready: File[] = [];
    for (const file of images) {
      try {
        ready.push(await prepareGalleryImage(file));
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'No se pudo abrir la foto.');
      }
    }
    if (ready.length) setPendingFiles((current) => [...current, ...ready]);
  }
  ingestRef.current = ingest;

  useEffect(() => {
    if (!dropzone || activeUploaderId) return undefined;
    activeUploaderId = uploaderId;
    return () => {
      if (activeUploaderId === uploaderId) activeUploaderId = '';
    };
  }, [dropzone, uploaderId]);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return undefined;
    function markActive() {
      activeUploaderId = uploaderId;
    }
    node.addEventListener('pointerdown', markActive);
    return () => {
      node.removeEventListener('pointerdown', markActive);
      if (activeUploaderId === uploaderId) activeUploaderId = '';
    };
  }, [uploaderId]);

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      if (!clipboardPasteEnabled() || activeUploaderId !== uploaderId) return;
      if (pasteGoesToText(event.target) || pendingRef.current.length) return;
      const files = clipboardImageFiles(Array.from(event.clipboardData?.items ?? []));
      if (!files.length) return;
      event.preventDefault();
      void ingestRef.current(files);
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [uploaderId]);

  async function pasteClipboard() {
    activeUploaderId = uploaderId;
    setFormError('');
    try {
      const files = await readClipboardImages();
      if (!files.length) {
        setFormError('No hay una foto en el portapapeles. Cópiala y pégala con Control+V.');
        return;
      }
      await ingest(files);
    } catch {
      setFormError('No se pudo leer el portapapeles. Pega la foto con Control+V.');
    }
  }

  function remove(key: string) {
    setItems((current) => {
      const found = current.find((item) => item.key === key);
      if (found) {
        URL.revokeObjectURL(found.preview);
        if (found.hash) hashes.current.delete(found.hash);
      }
      return current.filter((item) => item.key !== key);
    });
  }

  return (
    <div className="uploader field full" ref={rootRef}>
      <span>{label}{required ? ' *' : ''}</span>
      {dropzone ? (
        <div
          className={`dropzone ${dragOver ? 'is-over' : ''}`}
          onDragEnter={(event) => { event.preventDefault(); activeUploaderId = uploaderId; setDragOver(true); }}
          onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            activeUploaderId = uploaderId;
            void ingest(event.dataTransfer.files);
          }}
          onClick={() => galleryRef.current?.click()}
        >
          <strong>{dragOver ? 'Suelta aquí' : 'Arrastra la foto aquí'}</strong>
          <p>Pega con Control+V.{help ? ` ${help}` : ` Máximo ${MAX_EVIDENCE_MB} MB.`}</p>
          <div className="dropzone-actions">
            {showCamera ? (
              <button type="button" className="btn btn-secondary" onClick={(event) => { event.stopPropagation(); setCameraOpen(true); }}>Tomar foto</button>
            ) : null}
            {allowImages ? (
              <button type="button" className="btn btn-secondary" onClick={(event) => { event.stopPropagation(); void pasteClipboard(); }}>Pegar foto</button>
            ) : null}
            {allowImages ? (
              <button type="button" className="btn btn-secondary" onClick={(event) => { event.stopPropagation(); galleryRef.current?.click(); }}>Subir foto</button>
            ) : null}
            {allowPdf ? (
              <button type="button" className="btn btn-secondary" onClick={(event) => { event.stopPropagation(); pdfRef.current?.click(); }}>Subir archivo</button>
            ) : null}
          </div>
        </div>
      ) : null}
      {dropzone ? null : <div className="uploader-actions">
        {showCamera ? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => setCameraOpen(true)}>Cámara en la app (recomendado)</button>
            <button type="button" className="btn btn-secondary" onClick={() => nativeRef.current?.click()}>Cámara del celular</button>
          </>
        ) : null}
        {allowImages ? (
          <button type="button" className="btn btn-secondary" onClick={() => galleryRef.current?.click()}>Galería</button>
        ) : null}
        {allowPdf ? (
          <button type="button" className="btn btn-secondary" onClick={() => pdfRef.current?.click()}>PDF</button>
        ) : null}
      </div>}
      <input id={nativeId} ref={nativeRef} hidden type="file" accept="image/jpeg,image/png" capture="environment" onChange={(event) => { void ingest(event.target.files); event.target.value = ''; }} />
      <input id={galleryId} ref={galleryRef} hidden type="file" accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif" multiple={multiple} onChange={(event) => { void ingest(event.target.files); event.target.value = ''; }} />
      {allowPdf ? (
        <input id={pdfId} ref={pdfRef} hidden type="file" accept="application/pdf" multiple={multiple} onChange={(event) => { void addFiles(event.target.files).catch(() => undefined); event.target.value = ''; }} />
      ) : null}
      {dropzone ? null : help ? <small>{help}</small> : <small>Foto o PDF · Máximo {MAX_EVIDENCE_MB} MB. En el computador, pega una foto con Control+V.</small>}
      {formError ? <div className="error">{formError}</div> : null}
      {!captureTransfer && (items.length || pendingFiles.length) ? (
        <p className="upload-count">
          {items.filter((item) => item.remoteId && !item.error).length} de {items.length + pendingFiles.length} {items.length + pendingFiles.length === 1 ? 'foto' : 'fotos'} subidas
          {items.some((item) => item.error) ? ` · ${items.filter((item) => item.error).length} con error` : ''}
          {items.some((item) => !item.remoteId && !item.error) || pendingFiles.length ? ' · subiendo…' : ''}
        </p>
      ) : null}
      {captureTransfer && items.length ? (
        <div className="transfer-upload">
          <div className="transfer-progress">
            <UploadRing done={items.filter((item) => item.remoteId && !item.error).length} total={items.length} />
            <strong>Comprobantes subidos</strong>
          </div>
          <div className="transfer-cards">
            {items.map((item, index) => {
              const status = item.error ? 'failed' : item.remoteId ? 'loaded' : 'loading';
              const saved = transferDetails.find((entry) => entry.id === item.remoteId);
              const pesos = parseCOPInput(item.amount || saved?.amount || '') || 0;
              const label = item.label || saved?.label || '';
              return (
                <article className="transfer-card" key={item.key}>
                  <div className="preview-thumb">
                    {item.preview ? (
                      <button
                        type="button"
                        className="preview-open"
                        aria-label={`Ver transferencia ${index + 1}`}
                        onClick={() => {
                          const openIndex = items.filter((entry) => entry.preview).findIndex((entry) => entry.key === item.key);
                          if (openIndex >= 0) setViewerIndex(openIndex);
                        }}
                      >
                        <img src={item.preview} alt="" width={72} height={72} />
                      </button>
                    ) : <div className="preview-open preview-open-empty">…</div>}
                    <UploadStatus status={status} />
                  </div>
                  <div className="transfer-card-copy">
                    <small>Transferencia {index + 1}</small>
                    <b>{pesos ? formatCOP(centsFromCOP(pesos)) : 'Sin valor'}</b>
                    <span>{label === 'decoracion' ? 'Decoración' : 'Venta'}</span>
                  </div>
                  <button type="button" className="transfer-delete" aria-label={`Eliminar transferencia ${index + 1}`} onClick={() => remove(item.key)}>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                      <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" />
                    </svg>
                  </button>
                  {item.error ? <button type="button" className="btn btn-secondary transfer-retry" onClick={() => void uploadOne(item)}>Reintentar</button> : null}
                </article>
              );
            })}
          </div>
        </div>
      ) : null}
      {!captureTransfer ? <div className="preview-list">
        {items.map((item) => (
          <div className="preview-row" key={item.key}>
            <div className="preview-thumb">
              {item.preview ? (
                <button
                  type="button"
                  className="preview-open"
                  aria-label={`Ver ${item.file.name || 'foto'}`}
                  onClick={() => {
                    const openIndex = items.filter((entry) => entry.preview).findIndex((entry) => entry.key === item.key);
                    if (openIndex >= 0) setViewerIndex(openIndex);
                  }}
                >
                  {item.file.type === 'application/pdf' ? (
                    <span className="gallery-doc-badge">PDF</span>
                  ) : (
                    <img src={item.preview} alt="" width={72} height={72} style={{ aspectRatio: '1 / 1' }} />
                  )}
                </button>
              ) : (
                <div className="preview-open preview-open-empty">{item.file.type === 'application/pdf' ? 'PDF' : '…'}</div>
              )}
              <button
                type="button"
                className="preview-remove"
                aria-label="Quitar foto"
                onClick={() => remove(item.key)}
              >
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div>
              <strong>{item.file.name || 'Foto'}</strong>
              <div className="upload-bar" aria-hidden="true"><span style={{ width: `${item.progress}%` }} /></div>
              <small>{item.error || (item.remoteId ? 'Cargado' : 'Cargando…')}</small>
            </div>
            {item.error ? (
              <button type="button" className="btn btn-secondary" onClick={() => void uploadOne(item)}>Reintentar</button>
            ) : null}
          </div>
        ))}
      </div> : null}
      <CameraCapture open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(file) => { void ingest([file]); }} />
      {pendingFiles.length ? (
        <PhotoCropper
          files={pendingFiles}
          captureTransfer={captureTransfer}
          fullFrame={dropzone}
          onCancel={() => setPendingFiles([])}
          onRemove={(index) => setPendingFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
          onConfirmAll={(files, details) => {
            setPendingFiles([]);
            void addFiles(files, details).catch(() => undefined);
          }}
        />
      ) : null}
      {viewerIndex != null ? (
        <PhotoViewer
          items={items.filter((item) => item.preview).map((item): CashClosingEvidence & { url: string; mime: string; filename: string } => ({
            id: item.key,
            label: item.file.name || 'Foto',
            url: item.preview,
            mime: item.file.type || 'image/jpeg',
            filename: item.file.name,
          }))}
          index={Math.min(viewerIndex, Math.max(0, items.filter((item) => item.preview).length - 1))}
          onClose={() => setViewerIndex(null)}
          onIndex={setViewerIndex}
        />
      ) : null}
      {value?.length && !items.length ? <small>Hay {value.length} archivo(s) ya guardados en el borrador.</small> : null}
    </div>
  );
}
