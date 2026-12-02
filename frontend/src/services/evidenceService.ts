import { readEvidenceCache, writeEvidenceCache } from '@/pwa/evidenceCache';
import { MAX_EVIDENCE_BYTES, MAX_EVIDENCE_MB } from '@/types';
import { apiBlob, apiClient } from '@/services/apiClient';
import { createLimiter } from '@/utils/asyncLimit';
import { fileFingerprint, makeThumbnail, optimizeImage } from '@/utils/imageOptimize';

const thumbLimit = createLimiter(4);

export function evidencePath(id: string, size?: 'thumb' | 'full', cashId?: string): string {
  const params = new URLSearchParams();
  if (size === 'thumb') params.set('size', 'thumb');
  if (cashId) params.set('cash', cashId);
  const query = params.toString();
  return `/api/evidence/${id}${query ? `?${query}` : ''}`;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.split(',')[1] ?? '');
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export const evidenceService = {
  upload: async (file: File, branch: string): Promise<string> => {
    if (file.size > MAX_EVIDENCE_BYTES) {
      throw new Error(`El archivo debe pesar máximo ${MAX_EVIDENCE_MB} MB.`);
    }
    let upload = file;
    let thumb: File | null = null;
    if (file.type.startsWith('image/')) {
      upload = await optimizeImage(file);
      thumb = await makeThumbnail(upload);
    }
    const data = await readAsBase64(upload);
    const payload: Record<string, unknown> = {
      branch,
      mime: upload.type,
      data,
      sha256: await fileFingerprint(upload),
    };
    if (thumb) {
      payload.thumb_mime = thumb.type;
      payload.thumb_data = await readAsBase64(thumb);
    }
    const result = await apiClient<{ id: string }>('/api/evidence', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return result.id;
  },
  fetch: async (id: string, size?: 'thumb' | 'full', cashId?: string) => {
    const cacheId = size === 'thumb' ? `${id}:thumb` : id;
    const cached = await readEvidenceCache(cacheId);
    if (cached) return cached;
    const load = async () => {
      const file = await apiBlob(evidencePath(id, size, cashId));
      await writeEvidenceCache(cacheId, file);
      return file;
    };
    if (size === 'thumb') return thumbLimit(load);
    return load();
  },
};
