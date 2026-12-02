import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { legacyReportDirectory, reportDirectory } from '../src/modules/cuadres/report.service.js';

describe('directorio de PDF de reportes', () => {
  it('guarda dentro de EVIDENCE_DIR y no en el directorio padre', () => {
    expect(reportDirectory('/data/evidence')).toBe(path.resolve('/data/evidence/reports'));
    expect(reportDirectory('data/evidence')).toBe(path.resolve('data/evidence/reports'));
    expect(reportDirectory('/data/evidence').startsWith(`${path.resolve('/data/evidence')}${path.sep}`)).toBe(true);
    expect(legacyReportDirectory('/data/evidence')).toBe(path.resolve('/data/reports'));
    expect(reportDirectory('/data/evidence')).not.toBe(legacyReportDirectory('/data/evidence'));
  });
});
