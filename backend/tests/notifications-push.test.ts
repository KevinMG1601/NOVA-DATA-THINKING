import { describe, expect, it } from 'vitest';
import { kindOf, pushDeepLink, shouldReceivePush } from '../src/modules/notifications/notification.service.js';
import type { AuthUser } from '../src/shared/types.js';

function user(partial: Partial<AuthUser> & Pick<AuthUser, 'id' | 'role'>): AuthUser {
  return {
    name: partial.id,
    email: '',
    branches: ['norte'],
    active: true,
    ...partial,
  };
}

const cash = { branch: 'norte', cashier: 'cajero-1' };

describe('destinatarios de avisos push', () => {
  it('no avisa a quien acaba de hacer el cambio', () => {
    const admin = user({ id: 'admin-1', role: 'administrador' });
    expect(shouldReceivePush(admin, 'cash.create', cash, 'admin-1')).toBe(false);
  });

  it('avisa al administrador de la sede cuando el cajero envía un cuadre', () => {
    const admin = user({ id: 'admin-1', role: 'administrador' });
    expect(shouldReceivePush(admin, 'cash.create', cash, 'cajero-1')).toBe(true);
  });

  it('no avisa a un cajero de otro turno o sede', () => {
    const other = user({ id: 'cajero-2', role: 'cajero', branches: ['norte'] });
    expect(shouldReceivePush(other, 'cash.create', cash, 'cajero-1')).toBe(false);
  });

  it('avisa a tesorería al confirmarse un cuadre, no al cajero de otra sede', () => {
    const treasury = user({ id: 'teso', role: 'tesoreria', branches: ['norte', 'sur'] });
    const foreign = user({ id: 'cajero-sur', role: 'cajero', branches: ['sur'] });
    expect(shouldReceivePush(treasury, 'cash.review', cash, 'admin-1')).toBe(true);
    expect(shouldReceivePush(foreign, 'cash.confirm', cash, 'teso')).toBe(false);
  });

  it('las bajas no llegan a tesorería ni a cajeros', () => {
    const treasury = user({ id: 'teso', role: 'tesoreria' });
    const cashier = user({ id: 'cajero-1', role: 'cajero' });
    const engineer = user({ id: 'ing', role: 'ingeniera' });
    expect(shouldReceivePush(treasury, 'loss.create', cash, 'jefe-1')).toBe(false);
    expect(shouldReceivePush(cashier, 'loss.create', cash, 'jefe-1')).toBe(false);
    expect(shouldReceivePush(engineer, 'loss.create', cash, 'jefe-1')).toBe(true);
  });

  it('respeta la preferencia del usuario', () => {
    const admin = user({ id: 'admin-1', role: 'administrador' });
    expect(shouldReceivePush(admin, 'cash.create', cash, 'cajero-1', { cash: false })).toBe(false);
    expect(shouldReceivePush(admin, 'loss.create', cash, 'jefe-1', { losses: true })).toBe(true);
  });

  it('la corrección llega al responsable indicado', () => {
    const cashier = user({ id: 'cajero-1', role: 'cajero' });
    const other = user({ id: 'cajero-2', role: 'cajero' });
    const targeted = { ...cash, notify_user_ids: ['cajero-1'] };
    expect(shouldReceivePush(cashier, 'cash.correction.cashier', targeted, 'admin-1')).toBe(true);
    expect(shouldReceivePush(other, 'cash.correction.cashier', targeted, 'admin-1')).toBe(false);
  });

  it('arma el enlace del aviso', () => {
    expect(kindOf('expense.create')).toBe('expenses');
    expect(pushDeepLink('cash', 'abc')).toContain('/app/cuadres/abc');
    expect(pushDeepLink('cash', 'd1', 'cash.day')).toContain('/app/cierre-dia/d1');
    expect(pushDeepLink('losses', 'b1')).toContain('/app/bajas/b1');
    expect(pushDeepLink('expenses', 'g1')).toContain('/app/gastos');
  });
});
