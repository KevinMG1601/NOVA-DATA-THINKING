import type { NamedItem } from '@/types';

export function nameOf(items: NamedItem[], id: string, fallback = id): string {
  if (id === 'empresa') return 'Empresa';
  return items.find((item) => item.id === id)?.name ?? fallback;
}

export function nameInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts[0]) return '?';
  if (!parts[1]) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}
