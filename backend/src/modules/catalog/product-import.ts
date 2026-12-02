import { ensure } from '../../shared/errors.js';
import { money } from '../../shared/money.js';

export interface ProductImportRow {
  line: number;
  name: string;
  priceUnit: number;
  priceKg: number;
  active: boolean;
}

export interface ProductImportError {
  line: number;
  message: string;
}

const NAME_KEYS = new Set(['nombre', 'name', 'producto']);
const UNIT_KEYS = new Set(['precio_unidad', 'precio unidad', 'unidad', 'price_unit']);
const KG_KEYS = new Set(['precio_kg', 'precio kg', 'kilo', 'price_kg']);
const ACTIVE_KEYS = new Set(['activo', 'active', 'estado']);

export function parseProductCsv(csv: string): { rows: ProductImportRow[]; errors: ProductImportError[] } {
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  ensure(text.length > 0, 'El archivo está vacío.');
  const lines = text.split('\n').filter((line) => line.trim());
  ensure(lines.length >= 2, 'El archivo debe tener encabezado y al menos una fila.');
  const delimiter = detectDelimiter(lines[0] ?? '');
  const headers = splitCsvLine(lines[0] ?? '', delimiter).map(normalizeHeader);
  const nameIdx = headers.findIndex((item) => NAME_KEYS.has(item));
  const unitIdx = headers.findIndex((item) => UNIT_KEYS.has(item));
  const kgIdx = headers.findIndex((item) => KG_KEYS.has(item));
  const activeIdx = headers.findIndex((item) => ACTIVE_KEYS.has(item));
  ensure(nameIdx >= 0 && unitIdx >= 0 && kgIdx >= 0, 'El archivo debe tener las columnas nombre, precio_unidad y precio_kg.');

  const rows: ProductImportRow[] = [];
  const errors: ProductImportError[] = [];
  const seen = new Set<string>();

  for (let index = 1; index < lines.length; index += 1) {
    const line = index + 1;
    const cells = splitCsvLine(lines[index] ?? '', delimiter);
    const name = (cells[nameIdx] ?? '').trim();
    const unitRaw = (cells[unitIdx] ?? '').trim();
    const kgRaw = (cells[kgIdx] ?? '').trim();
    const activeRaw = activeIdx >= 0 ? (cells[activeIdx] ?? '').trim() : 'si';
    if (!name && !unitRaw && !kgRaw) continue;
    if (!name) {
      errors.push({ line, message: 'Falta el nombre.' });
      continue;
    }
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) {
      errors.push({ line, message: `Producto repetido: ${name}.` });
      continue;
    }
    seen.add(key);
    try {
      const priceUnit = money(unitRaw);
      const priceKg = money(kgRaw);
      ensure(priceUnit > 0 && priceKg > 0, 'Los dos precios deben ser mayores que cero.');
      rows.push({
        line,
        name,
        priceUnit,
        priceKg,
        active: !['0', 'no', 'false', 'inactivo'].includes(activeRaw.toLocaleLowerCase()),
      });
    } catch (error) {
      errors.push({ line, message: error instanceof Error ? error.message : 'Fila inválida.' });
    }
  }
  return { rows, errors };
}

function normalizeHeader(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase().replace(/\s+/g, '_');
}

function detectDelimiter(header: string): string {
  const counts = [',', ';', '\t'].map((item) => ({ item, count: header.split(item).length }));
  return counts.sort((a, b) => b.count - a.count)[0]?.item ?? ',';
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}
