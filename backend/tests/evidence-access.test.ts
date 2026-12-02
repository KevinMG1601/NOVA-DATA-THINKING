import { describe, expect, it } from 'vitest';
import { cashEvidenceIds, recordEvidenceIds } from '../src/modules/evidence/evidence.access.js';
import { parsePosEvidenceIds } from '../src/shared/serialize.js';

describe('cashEvidenceIds', () => {
  it('incluye soporte de ventas y transferencias en camelCase o snake_case', () => {
    expect(cashEvidenceIds({
      evidence: 'caja',
      cardEvidence: ['card2'],
      posEvidence: '["pos","pos2"]',
      salesEvidence: 'ventas',
      transferEvidence: ['t1', 't2'],
      notesEvidence: ['nota1'],
    })).toEqual(['caja', 'ventas', 'pos', 'pos2', 'card2', 't1', 't2', 'nota1']);
    expect(cashEvidenceIds({
      evidence: 'caja',
      sales_evidence: 'ventas',
      transfer_evidence: ['t1'],
    })).toEqual(['caja', 'ventas', 't1']);
  });
});

describe('recordEvidenceIds', () => {
  it('incluye la autorización de una baja', () => {
    expect(recordEvidenceIds({ evidence: 'baja', authorization_evidence: 'nomina' })).toEqual(['baja', 'nomina']);
  });
});

describe('parsePosEvidenceIds', () => {
  it('conserva la tirilla original y lee las agregadas', () => {
    expect(parsePosEvidenceIds('abc')).toEqual(['abc']);
    expect(parsePosEvidenceIds('["abc","def"]')).toEqual(['abc', 'def']);
    expect(parsePosEvidenceIds(null)).toEqual([]);
  });
});
