import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDraftPayload,
  buildSubmitPayload,
  createDraftSaveManager,
  findBlockingValidation,
  validateStep,
  type DraftState,
  type StepValidationContext,
} from './cashCreateHelpers';

describe('validateStep', () => {
  const baseCtx: StepValidationContext = {
    duplicate: false,
    shift: 'Mañana',
    evidence: ['photo1.jpg'],
    transferItems: [],
    posEvidence: ['pos.jpg'],
  };

  describe('paso 0 - duplicado de jornada', () => {
    it('retorna error si hay duplicado en jornada normal', () => {
      const ctx = { ...baseCtx, duplicate: true };
      expect(validateStep(0, ctx)).toBe('Ya existe un cuadre tuyo para esta sede, fecha y jornada.');
    });

    it('retorna error específico si hay duplicado con Todo el día', () => {
      const ctx = { ...baseCtx, duplicate: true, shift: 'Todo el día' as const };
      expect(validateStep(0, ctx)).toBe('Ya existe un cuadre tuyo ese día. Todo el día solo si no hay mañana ni noche.');
    });

    it('pasa si no hay duplicado', () => {
      expect(validateStep(0, baseCtx)).toBe('');
    });
  });

  describe('paso 1 - evidencia de datáfono', () => {
    it('retorna error si no hay fotos de datáfono', () => {
      const ctx = { ...baseCtx, evidence: [] };
      expect(validateStep(1, ctx)).toBe('Sube al menos una foto del cierre de datáfono.');
    });

    it('pasa si hay al menos una foto', () => {
      expect(validateStep(1, baseCtx)).toBe('');
    });
  });

  describe('paso 2 - transferencias', () => {
    it('retorna error si falta el valor de un comprobante', () => {
      const ctx = { ...baseCtx, transferItems: [{ amount: '' }] };
      expect(validateStep(2, ctx)).toBe('Escribe el valor de cada una de las transferencias.');
    });

    it('pasa si no hay comprobantes', () => {
      expect(validateStep(2, baseCtx)).toBe('');
    });

    it('pasa si cada comprobante tiene valor', () => {
      const ctx = { ...baseCtx, transferItems: [{ amount: '50000' }] };
      expect(validateStep(2, ctx)).toBe('');
    });
  });

  describe('paso 3 - tirilla POS', () => {
    it('retorna error si no hay foto de POS', () => {
      const ctx = { ...baseCtx, posEvidence: [] };
      expect(validateStep(3, ctx)).toBe('Sube la foto de la tirilla de cierre del POS.');
    });

    it('pasa si hay foto de POS', () => {
      expect(validateStep(3, baseCtx)).toBe('');
    });
  });

  it('retorna vacío para pasos 4 y 5 (sin validación bloqueante)', () => {
    expect(validateStep(4, baseCtx)).toBe('');
    expect(validateStep(5, baseCtx)).toBe('');
  });
});

describe('findBlockingValidation', () => {
  it('retorna undefined si todos los pasos pasan', () => {
    const ctx: StepValidationContext = {
      duplicate: false,
      shift: 'Mañana',
      evidence: ['photo.jpg'],
      transferItems: [],
      posEvidence: ['pos.jpg'],
    };
    expect(findBlockingValidation(ctx)).toBeUndefined();
  });

  it('retorna el primer error encontrado', () => {
    const ctx: StepValidationContext = {
      duplicate: true,
      shift: 'Mañana',
      evidence: [],
      transferItems: [{ amount: '50000' }],
      posEvidence: [],
    };
    expect(findBlockingValidation(ctx)).toBe('Ya existe un cuadre tuyo para esta sede, fecha y jornada.');
  });

  it('retorna error del paso 1 si paso 0 pasa', () => {
    const ctx: StepValidationContext = {
      duplicate: false,
      shift: 'Mañana',
      evidence: [],
      transferItems: [],
      posEvidence: ['pos.jpg'],
    };
    expect(findBlockingValidation(ctx)).toBe('Sube al menos una foto del cierre de datáfono.');
  });
});

describe('buildDraftPayload', () => {
  it('construye payload sin campos de admin cuando asAdmin=false', () => {
    const payload = buildDraftPayload({
      draftId: 'draft-123',
      branch: 'norte',
      date: '2026-09-25',
      shift: 'Mañana',
      cashier: 'user-456',
      creationReason: 'prueba',
      card: '15000',
      transfer: '5000',
      notes: 'notas',
      denoms: { '50000': 2, '20000': 1 },
      evidence: ['card1.jpg', 'card2.jpg'],
      transfers: ['t1.jpg'],
      posEvidence: ['pos.jpg'],
      asAdmin: false,
    });

    expect(payload.id).toBe('draft-123');
    expect(payload.cashier).toBeUndefined();
    expect(payload.creation_reason).toBeUndefined();
    expect(payload.evidence).toBe('card1.jpg');
    expect(payload.card_evidence).toEqual(['card2.jpg']);
    expect(payload.transfer_evidence).toEqual(['t1.jpg']);
    expect(payload.notes_evidence).toEqual([]);
    expect(payload.pos_evidence).toBe('pos.jpg');
  });

  it('incluye campos de admin cuando asAdmin=true', () => {
    const payload = buildDraftPayload({
      draftId: '',
      branch: 'sur',
      date: '2026-09-25',
      shift: 'Noche',
      cashier: 'cajero-789',
      creationReason: 'ausencia',
      card: '0',
      transfer: '0',
      notes: '',
      denoms: {},
      evidence: [],
      transfers: [],
      posEvidence: [],
      asAdmin: true,
    });

    expect(payload.id).toBeUndefined();
    expect(payload.cashier).toBe('cajero-789');
    expect(payload.creation_reason).toBe('ausencia');
  });
});

describe('buildSubmitPayload', () => {
  const ALLOWED_CREATE_KEYS = new Set([
    'branch',
    'date',
    'shift',
    'cashier',
    'opening',
    'cash',
    'card',
    'transfer',
    'denominations',
    'notes',
    'notes_evidence',
    'evidence',
    'card_evidence',
    'transfer_evidence',
    'transfer_items',
    'pos_evidence',
    'creation_reason',
    'draft_id',
    'id',
    'tramo',
    'time_label',
    'devoluciones',
  ]);

  it('construye payload de envío completo', () => {
    const payload = buildSubmitPayload({
      branch: 'norte',
      date: '2026-09-25',
      shift: 'Mañana',
      cashCOP: 120000,
      card: '50000',
      transfer: '30000',
      notes: 'cuadre normal',
      evidence: ['card1.jpg', 'card2.jpg', 'card3.jpg'],
      transfers: ['t1.jpg', 't2.jpg'],
      posEvidence: ['pos.jpg'],
      denoms: { '50000': 2, '20000': 1 },
      cashier: 'user-123',
      creationReason: '',
      asAdmin: false,
      draftId: 'draft-abc',
    });

    expect(payload.branch).toBe('norte');
    expect(payload.cash).toBe(120000);
    expect(payload.evidence).toBe('card1.jpg');
    expect(payload.card_evidence).toEqual(['card2.jpg', 'card3.jpg']);
    expect(payload.transfer_evidence).toEqual(['t1.jpg', 't2.jpg']);
    expect(payload.cashier).toBeUndefined();
    expect(payload.draft_id).toBe('draft-abc');
  });

  it('incluye cashier y creation_reason solo si asAdmin=true', () => {
    const payload = buildSubmitPayload({
      branch: 'sur',
      date: '2026-09-25',
      shift: 'Noche',
      cashCOP: 80000,
      card: '0',
      transfer: '0',
      notes: '',
      evidence: ['card.jpg'],
      transfers: [],
      posEvidence: ['pos.jpg'],
      denoms: { '50000': 1, '10000': 3 },
      cashier: 'otro-cajero',
      creationReason: 'reemplazo',
      asAdmin: true,
      draftId: '',
    });

    expect(payload.cashier).toBe('otro-cajero');
    expect(payload.creation_reason).toBe('reemplazo');
    expect(payload.draft_id).toBeUndefined();
  });

  it('sin fotos deja la evidencia principal vacía y no inventa un cajero', () => {
    const payload = buildSubmitPayload({
      branch: 'norte',
      date: '2026-09-25',
      shift: 'Mañana',
      cashCOP: 0,
      card: '0',
      transfer: '0',
      notes: '',
      evidence: [],
      transfers: [],
      posEvidence: [''],
      denoms: {},
      cashier: 'user-123',
      creationReason: 'no aplica',
      asAdmin: false,
      draftId: '',
    });
    expect(payload.evidence).toBe('');
    expect(payload.pos_evidence).toBe('');
    expect(payload.card_evidence).toEqual([]);
    expect(payload.cashier).toBeUndefined();
    expect(payload.creation_reason).toBeUndefined();
  });

  it('siempre manda transfer_items (el schema strict rechaza campos desconocidos y exige conocerlos)', () => {
    const withItems = buildSubmitPayload({
      branch: 'norte',
      date: '2026-09-25',
      shift: 'Todo el día',
      cashCOP: 0,
      card: '150000',
      transfer: '80000',
      notes: '',
      evidence: ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
      transfers: ['cccccccccccccccccccccccccccccccc'],
      transferItems: [{ id: 'cccccccccccccccccccccccccccccccc', amount: '80000', label: null }],
      posEvidence: ['bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'],
      denoms: { '50000': 2 },
      cashier: 'cajero',
      creationReason: '',
      asAdmin: false,
      draftId: 'draft1',
    });
    const wire = JSON.parse(JSON.stringify(withItems)) as Record<string, unknown>;
    expect(wire.transfer_items).toEqual([
      { id: 'cccccccccccccccccccccccccccccccc', amount: '80000', label: null },
    ]);
    expect(Object.keys(wire).every((key) => ALLOWED_CREATE_KEYS.has(key))).toBe(true);

    const emptyTransfers = buildSubmitPayload({
      branch: 'norte',
      date: '2026-09-25',
      shift: 'Mañana',
      cashCOP: 0,
      card: '0',
      transfer: '0',
      notes: '',
      evidence: ['card.jpg'],
      transfers: [],
      posEvidence: ['pos.jpg'],
      denoms: { '50000': 0 },
      cashier: 'cajero',
      creationReason: '',
      asAdmin: false,
      draftId: '',
    });
    expect(emptyTransfers.transfer_items).toEqual([]);
  });

  const arqueoBase = {
    branch: 'norte',
    date: '2026-11-23',
    shift: 'Mañana',
    cashCOP: 0,
    card: '0',
    transfer: '0',
    notes: '',
    evidence: ['card.jpg'],
    transfers: [],
    posEvidence: ['pos.jpg'],
    denoms: {},
    cashier: 'cajero',
    creationReason: '',
    asAdmin: false,
    draftId: '',
  };

  it('el primer arqueo lleva el tramo y la hora en que termina', () => {
    const payload = buildSubmitPayload({ ...arqueoBase, tramo: 'arqueo', timeLabel: '14:30' });
    expect(payload.tramo).toBe('arqueo');
    expect(payload.time_label).toBe('14:30');
  });

  it('el cierre con un arqueo previo lleva el tramo y no lleva hora', () => {
    const payload = buildSubmitPayload({ ...arqueoBase, tramo: 'cierre' });
    const wire = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
    expect(wire.tramo).toBe('cierre');
    expect('time_label' in wire).toBe(false);
  });

  it('sin tramo no manda hora aunque la tenga', () => {
    const payload = buildSubmitPayload({ ...arqueoBase, timeLabel: '14:30' });
    expect(payload.tramo).toBeUndefined();
    expect(payload.time_label).toBeUndefined();
  });
});

describe('createDraftSaveManager - debounce con cancelación de generaciones', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ejecuta save después del debounce', async () => {
    const states: DraftState[] = [];
    const manager = createDraftSaveManager(800, (s) => states.push(s));

    const saveFn = vi.fn().mockResolvedValue({ id: 'new-id' });
    const onSuccess = vi.fn();
    const onError = vi.fn();

    manager.schedule(saveFn, onSuccess, onError);

    expect(saveFn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(800);
    expect(saveFn).toHaveBeenCalledTimes(1);

    await vi.runAllTimersAsync();
    expect(onSuccess).toHaveBeenCalledWith('new-id', expect.any(Number));
    expect(states).toContain('saving');
    expect(states).toContain('saved');
  });

  it('cancela saves anteriores si se llama schedule de nuevo (ediciones rápidas)', async () => {
    const states: DraftState[] = [];
    const manager = createDraftSaveManager(800, (s) => states.push(s));

    const saveFn1 = vi.fn().mockResolvedValue({ id: 'id-1' });
    const saveFn2 = vi.fn().mockResolvedValue({ id: 'id-2' });
    const saveFn3 = vi.fn().mockResolvedValue({ id: 'id-3' });
    const onSuccess = vi.fn();
    const onError = vi.fn();

    manager.schedule(saveFn1, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(200);

    manager.schedule(saveFn2, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(200);

    manager.schedule(saveFn3, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(800);

    await vi.runAllTimersAsync();

    expect(saveFn1).not.toHaveBeenCalled();
    expect(saveFn2).not.toHaveBeenCalled();
    expect(saveFn3).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith('id-3', expect.any(Number));
  });

  it('ignora callbacks de generaciones stale después de cancel()', async () => {
    const states: DraftState[] = [];
    const manager = createDraftSaveManager(800, (s) => states.push(s));

    let resolveFirst: (v: { id: string }) => void = () => {};
    const slowSave = new Promise<{ id: string }>((r) => { resolveFirst = r; });
    const onSuccess = vi.fn();
    const onError = vi.fn();

    manager.schedule(() => slowSave, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(800);

    expect(states).toContain('saving');

    manager.cancel();
    resolveFirst({ id: 'stale-id' });
    await vi.runAllTimersAsync();

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(states).not.toContain('saved');
  });

  it('no cambia estado a saved/error si generación cambió durante la llamada', async () => {
    const states: DraftState[] = [];
    const manager = createDraftSaveManager(800, (s) => states.push(s));

    let resolveFirst: (v: { id: string }) => void = () => {};
    const slowSave = new Promise<{ id: string }>((r) => { resolveFirst = r; });
    const fastSave = vi.fn().mockResolvedValue({ id: 'fast-id' });
    const onSuccess = vi.fn();
    const onError = vi.fn();

    manager.schedule(() => slowSave, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(800);

    manager.schedule(fastSave, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(800);

    resolveFirst({ id: 'slow-id' });
    await vi.runAllTimersAsync();

    const savedCount = states.filter((s) => s === 'saved').length;
    expect(savedCount).toBe(1);
    expect(onSuccess).toHaveBeenCalledWith('fast-id', expect.any(Number));
  });

  it('settled espera el guardado que ya iba en camino después de cancel()', async () => {
    const manager = createDraftSaveManager(800, () => {});
    let resolveFirst: (v: { id: string }) => void = () => {};
    const slowSave = new Promise<{ id: string }>((r) => { resolveFirst = r; });
    const seen: string[] = [];

    manager.schedule(() => slowSave, (id) => { seen.push(id); }, () => {});
    await vi.advanceTimersByTimeAsync(800);
    manager.cancel();
    const pending = manager.settled();
    let finished = false;
    void pending.then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    resolveFirst({ id: 'late-id' });
    await pending;
    expect(finished).toBe(true);
    expect(seen).toEqual(['late-id']);
  });

  it('reporta error si save falla', async () => {
    const states: DraftState[] = [];
    const manager = createDraftSaveManager(800, (s) => states.push(s));

    const failingSave = vi.fn().mockRejectedValue(new Error('network'));
    const onSuccess = vi.fn();
    const onError = vi.fn();

    manager.schedule(failingSave, onSuccess, onError);
    await vi.advanceTimersByTimeAsync(800);
    await vi.runAllTimersAsync();

    expect(states).toContain('error');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
