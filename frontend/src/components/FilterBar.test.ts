import { describe, expect, it } from 'vitest';
import { emptyFilters, matchesFilters } from './FilterBar';
import {
  CASH_ADMIN_CORRECTION,
  CASH_CASHIER_CORRECTION,
  CASH_CONFIRMED,
  CASH_CORRECTIONS_PENDING,
  CASH_CREATED,
  CASH_DRAFT,
  CASH_RESUBMITTED,
  CASH_REVIEWED,
} from '@/types';

const row = {
  branch: 'norte',
  date: '2026-09-13',
  shift: 'Mañana',
  cashier: 'c1',
  status: CASH_REVIEWED,
  difference: -5000,
};

describe('matchesFilters cashState', () => {
  it('filtra pendientes, revisados, confirmados y faltantes', () => {
    expect(matchesFilters(row, { ...emptyFilters, cashState: 'reviewed' })).toBe(true);
    expect(matchesFilters(row, { ...emptyFilters, cashState: 'created' })).toBe(false);
    expect(matchesFilters({ ...row, status: CASH_CREATED }, { ...emptyFilters, cashState: 'created' })).toBe(true);
    expect(matchesFilters({ ...row, status: CASH_ADMIN_CORRECTION }, { ...emptyFilters, cashState: 'correction' })).toBe(true);
    expect(matchesFilters({ ...row, status: CASH_CONFIRMED }, { ...emptyFilters, cashState: 'confirmed' })).toBe(true);
    expect(matchesFilters(row, { ...emptyFilters, cashState: 'shortage' })).toBe(true);
    expect(matchesFilters({ ...row, difference: 1200 }, { ...emptyFilters, cashState: 'shortage' })).toBe(false);
    expect(matchesFilters({
      ...row,
      status: CASH_CONFIRMED,
      difference: 20_000_00,
      discount_cents: 50_000_00,
    }, { ...emptyFilters, cashState: 'shortage' })).toBe(true);
    expect(matchesFilters({
      ...row,
      status: CASH_CONFIRMED,
      difference: -200_000_00,
      discount_cents: 700_000_00,
    }, { ...emptyFilters, cashState: 'shortage' })).toBe(true);
  });

  it('sin estado deja pasar cualquier cuadre que cumpla sede, fecha, jornada y cajero', () => {
    expect(matchesFilters(row, emptyFilters)).toBe(true);
    expect(matchesFilters(row, { ...emptyFilters, branch: 'norte' })).toBe(true);
    expect(matchesFilters(row, { ...emptyFilters, branch: 'sur' })).toBe(false);
    expect(matchesFilters(row, { ...emptyFilters, from: '2026-09-13', to: '2026-09-13' })).toBe(true);
    expect(matchesFilters(row, { ...emptyFilters, from: '2026-09-14' })).toBe(false);
    expect(matchesFilters(row, { ...emptyFilters, to: '2026-09-12' })).toBe(false);
    expect(matchesFilters(row, { ...emptyFilters, shift: 'Noche' })).toBe(false);
    expect(matchesFilters(row, { ...emptyFilters, cashier: 'otro' })).toBe(false);
  });

  it('separa cola de admin y cola de tesorería', () => {
    expect(matchesFilters({ ...row, status: CASH_CREATED }, { ...emptyFilters, cashState: 'draft' })).toBe(true);
    expect(matchesFilters({ ...row, status: CASH_DRAFT }, { ...emptyFilters, cashState: 'draft' })).toBe(true);
    expect(matchesFilters({ ...row, status: CASH_CASHIER_CORRECTION }, { ...emptyFilters, cashState: 'correction' })).toBe(true);
    expect(matchesFilters({ ...row, status: CASH_CORRECTIONS_PENDING }, { ...emptyFilters, cashState: 'correction' })).toBe(true);
    expect(matchesFilters({ ...row, status: CASH_CONFIRMED }, { ...emptyFilters, cashState: 'correction' })).toBe(false);
    expect(matchesFilters({
      ...row,
      status: CASH_RESUBMITTED,
      review_return_to: 'treasury',
    }, { ...emptyFilters, cashState: 'reviewed' })).toBe(true);
    expect(matchesFilters({
      ...row,
      status: CASH_RESUBMITTED,
      review_return_to: 'admin',
    }, { ...emptyFilters, cashState: 'created' })).toBe(true);
    expect(matchesFilters({
      ...row,
      status: CASH_RESUBMITTED,
      review_return_to: 'admin',
    }, { ...emptyFilters, cashState: 'reviewed' })).toBe(false);
  });
});
