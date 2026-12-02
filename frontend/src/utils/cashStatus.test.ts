import { describe, expect, it } from 'vitest';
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
import {
  adminSalesLocked,
  hasOpenAdminCorrection,
  inAdminQueue,
  inCashierCorrection,
  inTreasuryQueue,
  isDraft,
  openCorrections,
  unansweredCorrections,
} from './cashStatus';

describe('flujo de correcciones', () => {
  it('la corrección del cajero pedida por administrador vuelve a revisión administrativa', () => {
    expect(inAdminQueue({ status: CASH_RESUBMITTED, review_return_to: 'admin' })).toBe(true);
    expect(inTreasuryQueue({ status: CASH_RESUBMITTED, review_return_to: 'admin' })).toBe(false);
  });

  it('la corrección pedida por Tesorería vuelve a Tesorería', () => {
    expect(inTreasuryQueue({ status: CASH_RESUBMITTED, review_return_to: 'treasury' })).toBe(true);
    expect(inAdminQueue({ status: CASH_RESUBMITTED, review_return_to: 'treasury' })).toBe(false);
    expect(inTreasuryQueue({ status: CASH_REVIEWED })).toBe(true);
    expect(inAdminQueue({ status: CASH_CREATED })).toBe(true);
    expect(inAdminQueue({ status: CASH_ADMIN_CORRECTION })).toBe(true);
    expect(inAdminQueue({ status: CASH_CASHIER_CORRECTION })).toBe(false);
  });

  it('Tesorería no confirma con solicitudes abiertas, pero sí si ya las respondieron', () => {
    const open = unansweredCorrections({
      corrections: [{ status: 'Abierta' }, { status: 'Resuelta' }, { status: 'Respondida' }],
    } as never);
    expect(open).toHaveLength(1);
    expect(unansweredCorrections({
      corrections: [{ status: 'Respondida' }, { status: 'Resuelta' }],
    } as never)).toHaveLength(0);
    expect(unansweredCorrections({ status: CASH_CONFIRMED, corrections: [] } as never)).toHaveLength(0);
  });

  it('después de enviar ventas el administrador no las edita, salvo corrección de Tesorería', () => {
    expect(adminSalesLocked({ sales: 150000 })).toBe(true);
    expect(adminSalesLocked({ sales: null })).toBe(false);
    expect(adminSalesLocked({ sales: 150000 }, 'superadmin')).toBe(false);
    expect(hasOpenAdminCorrection({
      corrections: [{ assignee_type: 'admin', assignee_id: 'ana', status: 'Abierta' }],
    } as never, 'ana')).toBe(true);
    expect(hasOpenAdminCorrection({
      corrections: [{ assignee_type: 'cashier', assignee_id: 'ana', status: 'Abierta' }],
    } as never, 'ana')).toBe(false);
  });

  it('el cajero ve su corrección y el borrador no entra a ninguna cola', () => {
    expect(inCashierCorrection({ status: CASH_CASHIER_CORRECTION })).toBe(true);
    expect(inCashierCorrection({ status: CASH_CORRECTIONS_PENDING })).toBe(true);
    expect(inCashierCorrection({ status: CASH_CREATED })).toBe(false);
    expect(isDraft(CASH_DRAFT)).toBe(true);
    expect(isDraft(CASH_CREATED)).toBe(false);
    expect(inAdminQueue({ status: CASH_CORRECTIONS_PENDING })).toBe(true);
    expect(inAdminQueue({ status: CASH_RESUBMITTED })).toBe(true);
    expect(inTreasuryQueue({ status: CASH_DRAFT })).toBe(false);
  });

  it('las abiertas incluyen las ya respondidas y las sin responder no', () => {
    expect(openCorrections({
      corrections: [
        { status: 'Abierta' },
        { status: 'Leída' },
        { status: 'Respondida' },
        { status: 'Resuelta' },
      ],
    } as never)).toHaveLength(3);
    expect(hasOpenAdminCorrection({
      corrections: [{ assignee_type: 'admin', assignee_id: 'ana', status: 'Abierta' }],
    } as never)).toBe(true);
    expect(hasOpenAdminCorrection({
      corrections: [{ assignee_type: 'admin', assignee_id: 'otro', status: 'Abierta' }],
    } as never, 'ana')).toBe(false);
  });
});
