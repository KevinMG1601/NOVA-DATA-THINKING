export function asNumber(value: bigint | number | null | undefined): number | null {
  if (value == null) return null;
  return typeof value === 'bigint' ? Number(value) : value;
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function parsePosEvidenceIds(value: unknown): string[] {
  if (Array.isArray(value)) return asStringArray(value);
  if (typeof value !== 'string' || !value) return [];
  if (value.startsWith('[')) {
    try {
      return asStringArray(JSON.parse(value));
    } catch {
      return [value];
    }
  }
  return [value];
}

export function jsonClone<T>(value: T): T {
  return structuredClone(value);
}
