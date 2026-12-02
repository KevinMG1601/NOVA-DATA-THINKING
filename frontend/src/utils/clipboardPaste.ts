const PASTE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg']);

export function clipboardImageFiles(items: Array<{ type: string; getAsFile: () => File | null }>): File[] {
  return items.flatMap((item) => {
    if (!PASTE_IMAGE_TYPES.has(item.type)) return [];
    const file = item.getAsFile();
    return file ? [file] : [];
  });
}

export function pasteGoesToText(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object' || !('closest' in target)) return false;
  const closest = (target as { closest: (selector: string) => unknown }).closest;
  return Boolean(closest.call(target, 'input, textarea, select, [contenteditable="true"]'));
}

export async function readClipboardImages(): Promise<File[]> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.read) return [];
  const items = await navigator.clipboard.read();
  const files: File[] = [];
  for (const item of items) {
    const type = item.types.find((entry) => entry === 'image/png' || entry === 'image/jpeg');
    if (!type) continue;
    const blob = await item.getType(type);
    files.push(new File([blob], type === 'image/png' ? 'foto-pegada.png' : 'foto-pegada.jpg', { type }));
  }
  return files;
}

export function clipboardPasteEnabled(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(min-width: 861px)').matches;
}
