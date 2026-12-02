import { ensure } from '../../shared/errors.js';

export interface EmployeeImportRow {
  line: number;
  name: string;
  document: string;
  siigoContract: string;
  branchId: string;
}

export interface EmployeeImportError {
  line: number;
  message: string;
}

const NAME_KEYS = new Set(['nombre', 'name']);
const DOCUMENT_KEYS = new Set(['cc', 'cedula', 'documento', 'document']);
const CONTRACT_KEYS = new Set(['contrato', 'contrato_siigo', 'siigo', 'n_contrato', 'ncontrato']);
const BRANCH_KEYS = new Set(['sede', 'branch', 'sucursal']);

export function parseEmployeeCsv(
  csv: string,
  branches: Array<{ id: string; name: string }>,
): { rows: EmployeeImportRow[]; errors: EmployeeImportError[] } {
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  ensure(text.length > 0, 'El archivo está vacío.');
  const lines = text.split('\n').filter((line) => line.trim());
  ensure(lines.length >= 2, 'El archivo debe tener encabezado y al menos una fila.');
  const delimiter = detectDelimiter(lines[0] ?? '');
  const headers = splitCsvLine(lines[0] ?? '', delimiter).map(normalizeHeader);
  const nameIdx = headers.findIndex((item) => NAME_KEYS.has(item));
  const documentIdx = headers.findIndex((item) => DOCUMENT_KEYS.has(item));
  const contractIdx = headers.findIndex((item) => CONTRACT_KEYS.has(item));
  const branchIdx = headers.findIndex((item) => BRANCH_KEYS.has(item));
  ensure(nameIdx >= 0 && documentIdx >= 0 && branchIdx >= 0, 'El archivo debe tener las columnas nombre, cc y sede.');

  const rows: EmployeeImportRow[] = [];
  const errors: EmployeeImportError[] = [];
  const seen = new Set<string>();

  for (let index = 1; index < lines.length; index += 1) {
    const line = index + 1;
    const cells = splitCsvLine(lines[index] ?? '', delimiter);
    const name = (cells[nameIdx] ?? '').trim();
    const document = normalizeDocument(cells[documentIdx] ?? '');
    const siigoContract = (cells[contractIdx] ?? '').trim();
    const branchValue = (cells[branchIdx] ?? '').trim();
    if (!name && !document && !branchValue) continue;
    if (!name) {
      errors.push({ line, message: 'Falta el nombre.' });
      continue;
    }
    if (!document) {
      errors.push({ line, message: 'Falta la cédula.' });
      continue;
    }
    if (!/^\d{5,15}$/.test(document)) {
      errors.push({ line, message: 'La cédula debe tener entre 5 y 15 dígitos.' });
      continue;
    }
    if (seen.has(document)) {
      errors.push({ line, message: `La cédula ${document} está repetida en el archivo.` });
      continue;
    }
    const branch = resolveBranch(branchValue, branches);
    if (!branch) {
      errors.push({ line, message: `No existe la sede “${branchValue}”.` });
      continue;
    }
    seen.add(document);
    rows.push({ line, name, document, siigoContract, branchId: branch.id });
  }

  return { rows, errors };
}

export function normalizeDocument(value: string): string {
  return value.replace(/[\s.]/g, '');
}

export function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function resolveBranch(value: string, branches: Array<{ id: string; name: string }>) {
  const needle = normalizeHeader(value);
  return branches.find((branch) => normalizeHeader(branch.id) === needle || normalizeHeader(branch.name) === needle);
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
