import { describe, expect, it } from 'vitest';
import { uniqueEvidenceIds } from '../src/modules/cuadres/cash-input.js';
import { appendUniqueIds } from '../src/modules/cuadres/correction-fields.js';
import { MAX_NOTES_EVIDENCE, MAX_TRANSFER_PHOTOS } from '../src/shared/types.js';

describe('límites de transferencias y soportes de notas', () => {
  it('el tope por defecto de transferencias es 150 por cuadre', () => {
    expect(MAX_TRANSFER_PHOTOS).toBe(150);
    const ids = Array.from({ length: 150 }, (_, index) => `id-${index}`);
    expect(uniqueEvidenceIds(ids, MAX_TRANSFER_PHOTOS, 'Máximo 150 fotos de transferencias.')).toHaveLength(150);
    expect(() => uniqueEvidenceIds([...ids, 'extra'], MAX_TRANSFER_PHOTOS, 'Máximo 150 fotos de transferencias.')).toThrow(
      /Máximo 150 fotos de transferencias/,
    );
  });

  it('el tope de soportes de notas es 4', () => {
    expect(MAX_NOTES_EVIDENCE).toBe(4);
    expect(uniqueEvidenceIds(['a', 'b', 'c', 'd'], MAX_NOTES_EVIDENCE, 'Máximo 4 soportes de notas.')).toEqual(['a', 'b', 'c', 'd']);
    expect(() => uniqueEvidenceIds(['a', 'b', 'c', 'd', 'e'], MAX_NOTES_EVIDENCE, 'Máximo 4 soportes de notas.')).toThrow(
      /Máximo 4 soportes de notas/,
    );
  });

  it('la corrección no deja pasar del tope total al concatenar', () => {
    const previous = Array.from({ length: 147 }, (_, index) => `t-${index}`);
    const incoming = ['n1', 'n2', 'n3'];
    const next = appendUniqueIds(previous, incoming);
    expect(next).toHaveLength(150);
    expect(appendUniqueIds(previous, [...incoming, 'n4'])).toHaveLength(151);
  });
});
