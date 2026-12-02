import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate, currentUser } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { hideCashierDifference } from '../shared/access.js';
import { permissionsFor } from '../shared/permissions.js';
import { AppError } from '../shared/errors.js';
import { calendarDayBogota } from '../shared/dates.js';
import { withWrite } from '../shared/transaction.js';
import { configPayload, demoLogin, me, state, visibleAudit } from './auth/auth.service.js';
import {
  cashCreateSchema,
  cashDraftSchema,
  cashReviewSchema,
  cashConfirmSchema,
  treasurySalesSchema,
  correctionsRequestSchema,
  correctionRespondSchema,
  adminCorrectSchema,
  confirmPendingTransfersSchema,
  overrideStatusSchema,
  revertConfirmedSchema,
  cashCancelSchema,
  evidenceUploadSchema,
  cashPhotoLimitsSchema,
  lossCreateSchema,
  lossReviewSchema,
  lossAuthorizeSchema,
  catalogSaveSchema,
  employeeImportSchema,
  productImportSchema,
} from './validation-schemas.js';
import { authorizePayroll, createLoss, listSerializedLosses, payrollCsv, reviewLoss } from './bajas/baja.service.js';
import { getLossRecord } from './bajas/baja.repository.js';
import { serializeLoss } from './bajas/baja.serializer.js';
import { deleteAppUser, importEmployees, importProducts, listBranches, listEmployees, listProducts, listUsers, saveCatalog } from './catalog/catalog.service.js';
import { cancelCash, confirmCash, createCash, createExpense, deleteCashDraft, deleteSegmentDraft, deleteExpense, deleteTransferEvidence, updateExpense, getSerializedCash, importSales, listSerializedCash, listSerializedExpenses, listSerializedOwnDrafts, overrideCashState, replaceExpenseEvidence, revertConfirmedCash, reviewCash, saveCashDraft, saveTreasurySales, setDevolucionesAffects } from './cuadres/cuadre.service.js';
import { listPendingCorrections } from './cuadres/pending-corrections.js';
import { vpsMetrics } from './system/vps-metrics.js';
import { createBackup } from './system/backup.js';
import { writeAudit } from './audit/audit.service.js';
import { getCashPhotoLimits, saveCashPhotoLimits } from './system/cash-photo-limits.js';
import { adminCorrectCash, confirmPendingTransferReviews, listCashAudit, markCorrectionRead, remindCorrection, requestCorrections, resolveCorrection, respondToCorrection, reviewTransfer } from './cuadres/correction.service.js';
import { cashierReport, deleteSavedReport, expenseReport, listSavedReports, readSavedReport, salesReport, saveCashierPdf, saveEpicoConciliationPdf, saveExpensePdf, saveSalesPdf } from './cuadres/report.service.js';
import { getExpenseRecord } from './cuadres/cuadre.repository.js';
import { serializeExpense } from './cuadres/cuadre.serializer.js';
import { getEvidence, uploadEvidence } from './evidence/evidence.service.js';
import { dashboard as epicoDashboard, ventasDia as epicoVentasDia, ventasFranja as epicoVentasFranja, ventasDeArqueo as epicoArqueo, ventasRango as epicoRango, testIntegration as epicoTest } from './epico/epico.service.js';
import { epicoConciliation } from './epico/epico-conciliation.js';
import { listIntegrations as epicoList, saveIntegration as epicoSave, deleteIntegration as epicoDelete } from './epico/epico.settings.js';
import { getPushPreferences, listNotifications, markAllRead, markRead, removePushToken, savePushPreferences, savePushToken } from './notifications/notification.service.js';
import { notifyPush } from './notifications/push.service.js';

export const publicRouter = Router();
export const apiRouter = Router();

publicRouter.get('/config', async (_req, res) => {
  res.json(await configPayload());
});

publicRouter.post('/demo-login', async (req, res) => {
  res.json(await demoLogin(req.body?.user));
});

apiRouter.use(authenticate);

apiRouter.get('/me', async (req, res) => {
  const payload = await me(currentUser(req));
  res.json({ ...payload, permissions: permissionsFor(currentUser(req)) });
});

apiRouter.get('/state', async (req, res) => {
  res.json(await state(currentUser(req)));
});

apiRouter.get('/cash', async (req, res) => {
  const query: { limit?: number; offset?: number; from?: string; to?: string; status?: string; branch?: string } = {};
  if (req.query.limit) query.limit = Number(req.query.limit);
  if (req.query.offset) query.offset = Number(req.query.offset);
  if (typeof req.query.from === 'string') query.from = req.query.from;
  if (typeof req.query.to === 'string') query.to = req.query.to;
  if (typeof req.query.status === 'string') query.status = req.query.status;
  if (typeof req.query.branch === 'string') query.branch = req.query.branch;
  const rows = await listSerializedCash(prisma, currentUser(req), query);
  res.json(rows.map((row) => hideCashierDifference(currentUser(req), row)));
});

apiRouter.get('/cash/drafts', async (req, res) => {
  res.json(await listSerializedOwnDrafts(prisma, currentUser(req)));
});

apiRouter.get('/cash/pending-corrections', async (req, res) => {
  res.json(await listPendingCorrections(prisma, currentUser(req)));
});

apiRouter.get('/expenses', async (req, res) => {
  res.json(await listSerializedExpenses(prisma, currentUser(req)));
});

apiRouter.get('/losses', async (req, res) => {
  res.json(await listSerializedLosses(prisma, currentUser(req)));
});

apiRouter.get('/products', async (req, res) => {
  res.json(await listProducts(prisma, currentUser(req)));
});

apiRouter.get('/users', async (req, res) => {
  res.json(await listUsers(prisma, currentUser(req)));
});

apiRouter.get('/employees', async (req, res) => {
  res.json(await listEmployees(prisma, currentUser(req)));
});

apiRouter.get('/branches', async (req, res) => {
  res.json(await listBranches(prisma, currentUser(req)));
});

apiRouter.get('/notifications', async (req, res) => {
  res.json(await listNotifications(prisma, currentUser(req)));
});

apiRouter.get('/audit', authorize('gerencia', 'ingeniera', 'tesoreria'), async (req, res) => {
  res.json(await visibleAudit(currentUser(req)));
});

const EPICO_ROLES = ['gerencia', 'tesoreria', 'administrador', 'superadmin', 'ingeniera'] as const;

// Dashboard: ventas del día (hoy por defecto) de todas las sedes configuradas.
apiRouter.get('/epico/dashboard', authorize(...EPICO_ROLES), async (req, res) => {
  const fecha = typeof req.query.date === 'string' && req.query.date ? req.query.date : calendarDayBogota();
  res.json(await epicoDashboard(prisma, fecha));
});

apiRouter.get('/epico/range', authorize(...EPICO_ROLES), async (req, res) => {
  const from = String(req.query.from ?? '');
  const to = String(req.query.to ?? '');
  res.json(await epicoRango(prisma, from, to));
});

apiRouter.get('/epico/conciliation', authorize('gerencia', 'tesoreria', 'superadmin'), async (req, res) => {
  res.json(await epicoConciliation(prisma, currentUser(req), req.query));
});

// Ventas de una sede en un día (YYYY-MM-DD). ?detalle=1 incluye cada venta.
apiRouter.get('/epico/sales', authorize(...EPICO_ROLES), async (req, res) => {
  const branch = String(req.query.branch ?? '');
  if (!branch) throw new AppError('Falta el parámetro branch.', 400, 'BAD_REQUEST');
  const detalle = req.query.detalle === '1' || req.query.detalle === 'true';
  const fecha = typeof req.query.date === 'string' && req.query.date ? req.query.date : calendarDayBogota();
  res.json(await epicoVentasDia(prisma, branch, fecha, detalle));
});

// Conciliación de cuadre: ventas reales de una sede entre dos instantes ISO.
// Ej: /epico/reconcile?branch=norte&from=2026-11-23T10:00:00&to=2026-11-23T17:00:00
apiRouter.get('/epico/reconcile', authorize(...EPICO_ROLES), async (req, res) => {
  const branch = String(req.query.branch ?? '');
  const from = String(req.query.from ?? '');
  const to = String(req.query.to ?? '');
  if (!branch || !from || !to) throw new AppError('Faltan parámetros: branch, from, to.', 400, 'BAD_REQUEST');
  res.json(await epicoVentasFranja(prisma, branch, from, to));
});

// Venta real de un arqueo: calcula la ventana (reglas + horas de la sede) y trae de Epico.
// Params: branch, date, allDay(0/1), sequence, declaredClose, prevClose, sendTime, detalle.
apiRouter.get('/epico/arqueo-sales', authorize(...EPICO_ROLES), async (req, res) => {
  const q = req.query;
  const branch = String(q.branch ?? '');
  const date = String(q.date ?? '');
  if (!branch || !date) throw new AppError('Faltan parámetros: branch, date.', 400, 'BAD_REQUEST');
  res.json(await epicoArqueo(prisma, {
    branchId: branch,
    date,
    allDay: q.allDay === '1' || q.allDay === 'true',
    sequence: Number(q.sequence ?? 1) || 1,
    declaredClose: typeof q.declaredClose === 'string' ? q.declaredClose : null,
    prevClose: typeof q.prevClose === 'string' ? q.prevClose : null,
    sendTime: typeof q.sendTime === 'string' ? q.sendTime : null,
    incluirDetalle: q.detalle === '1' || q.detalle === 'true',
  }));
});

// --- Configuración de credenciales Epico (solo admin del sistema) ---
apiRouter.get('/epico/integrations', authorize('superadmin'), async (req, res) => {
  res.json(await epicoList(prisma, currentUser(req)));
});

apiRouter.put('/epico/integrations/:branchId', authorize('superadmin'), async (req, res) => {
  const branchId = String(req.params.branchId);
  res.json(await withWrite((db) => epicoSave(db, currentUser(req), { ...req.body, branchId })));
});

apiRouter.delete('/epico/integrations/:branchId', authorize('superadmin'), async (req, res) => {
  res.json(await withWrite((db) => epicoDelete(db, currentUser(req), String(req.params.branchId))));
});

apiRouter.post('/epico/integrations/:branchId/test', authorize('superadmin'), async (req, res) => {
  res.json(await epicoTest(prisma, String(req.params.branchId), calendarDayBogota()));
});

apiRouter.get('/cash/:id', async (req, res) => {
  const item = await getSerializedCash(prisma, currentUser(req), String(req.params.id));
  res.json(hideCashierDifference(currentUser(req), item));
});

apiRouter.get('/expenses/:id', async (req, res) => {
  res.json(serializeExpense(await getExpenseRecord(prisma, currentUser(req), String(req.params.id))));
});

apiRouter.get('/losses/:id', async (req, res) => {
  res.json(serializeLoss(await getLossRecord(prisma, currentUser(req), String(req.params.id))));
});

apiRouter.post('/evidence', validate({ body: evidenceUploadSchema }), async (req, res) => {
  res.json(await withWrite((db) => uploadEvidence(db, currentUser(req), req.body)));
});

apiRouter.patch('/expenses/:id', async (req, res) => {
  res.json(await withWrite((db) => updateExpense(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.delete('/expenses/:id', async (req, res) => {
  res.json(await withWrite((db) => deleteExpense(db, currentUser(req), String(req.params.id))));
});

apiRouter.post('/expenses/:id/evidence', async (req, res) => {
  res.json(await withWrite((db) => replaceExpenseEvidence(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.post('/expenses', async (req, res) => {
  const item = await withWrite((db) => createExpense(db, currentUser(req), req.body));
  notifyPush('expense.create', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash', validate({ body: cashCreateSchema }), async (req, res) => {
  const item = await withWrite((db) => createCash(db, currentUser(req), req.body));
  notifyPush('cash.create', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash/drafts', validate({ body: cashDraftSchema }), async (req, res) => {
  res.json(await withWrite((db) => saveCashDraft(db, currentUser(req), req.body)));
});

apiRouter.delete('/cash/:id/transfers/:evidenceId', async (req, res) => {
  res.json(await withWrite((db) => deleteTransferEvidence(db, currentUser(req), String(req.params.id), String(req.params.evidenceId))));
});

apiRouter.delete('/cash/:id', async (req, res) => {
  res.json(await withWrite((db) => deleteCashDraft(db, currentUser(req), String(req.params.id))));
});

apiRouter.delete('/cash/:id/segment-draft', async (req, res) => {
  res.json(await withWrite((db) => deleteSegmentDraft(db, currentUser(req), String(req.params.id))));
});

apiRouter.post('/cash/import-sales', async (req, res) => {
  res.json(await withWrite((db) => importSales(db, currentUser(req), req.body)));
});

apiRouter.post('/cash/:id/review', validate({ body: cashReviewSchema }), async (req, res) => {
  const item = await withWrite((db) => reviewCash(db, currentUser(req), String(req.params.id), req.body));
  notifyPush('cash.review', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash/:id/confirm', validate({ body: cashConfirmSchema }), async (req, res) => {
  const item = await withWrite((db) => confirmCash(db, currentUser(req), String(req.params.id), req.body));
  notifyPush('cash.confirm', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash/:id/treasury-sales', validate({ body: treasurySalesSchema }), async (req, res) => {
  res.json(await withWrite((db) => saveTreasurySales(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.post('/cash/:id/devoluciones', async (req, res) => {
  res.json(await withWrite((db) => setDevolucionesAffects(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.post('/cash/:id/corrections', validate({ body: correctionsRequestSchema }), async (req, res) => {
  const result = await withWrite((db) => requestCorrections(db, currentUser(req), String(req.params.id), req.body));
  for (const request of result.requests) {
    notifyPush(
      request.assignee_type === 'admin' ? 'cash.correction.admin' : 'cash.correction.cashier',
      { ...result.cash, notify_user_ids: [request.assignee_id] },
      currentUser(req),
    );
  }
  res.json(result);
});

apiRouter.post('/cash/:id/corrections/:requestId/read', async (req, res) => {
  res.json(await withWrite((db) => markCorrectionRead(db, currentUser(req), String(req.params.id), String(req.params.requestId))));
});

apiRouter.post('/cash/:id/corrections/:requestId/remind', async (req, res) => {
  const request = await withWrite((db) => remindCorrection(db, currentUser(req), String(req.params.id), String(req.params.requestId)));
  notifyPush(
    request.assignee_type === 'admin' ? 'cash.correction.admin' : 'cash.correction.cashier',
    { id: request.cash_id, notify_user_ids: [request.assignee_id] },
    currentUser(req),
  );
  res.json(request);
});

apiRouter.post('/cash/:id/corrections/:requestId/resolve', async (req, res) => {
  const request = await withWrite((db) => resolveCorrection(db, currentUser(req), String(req.params.id), String(req.params.requestId)));
  notifyPush('cash.correction.resolved', { id: request.cash_id, notify_user_ids: [request.assignee_id] }, currentUser(req));
  res.json(request);
});

apiRouter.post('/cash/:id/corrections/respond', validate({ body: correctionRespondSchema }), async (req, res) => {
  const item = await withWrite((db) => respondToCorrection(db, currentUser(req), String(req.params.id), req.body));
  notifyPush('cash.correction.responded', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash/:id/admin-correct', validate({ body: adminCorrectSchema }), async (req, res) => {
  const item = await withWrite((db) => adminCorrectCash(db, currentUser(req), String(req.params.id), req.body));
  notifyPush('cash.admin_corrected', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash/:id/transfers/confirm-pending', validate({ body: confirmPendingTransfersSchema }), async (req, res) => {
  const item = await withWrite((db) => confirmPendingTransferReviews(db, currentUser(req), String(req.params.id), req.body));
  res.json(item);
});

apiRouter.post('/cash/:id/transfers/:evidenceId/review', async (req, res) => {
  const item = await withWrite((db) => reviewTransfer(db, currentUser(req), String(req.params.id), String(req.params.evidenceId), req.body));
  if (req.body?.status === 'Requiere aclaración') notifyPush('cash.transfer.clarification', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/cash/:id/override-status', validate({ body: overrideStatusSchema }), async (req, res) => {
  res.json(await withWrite((db) => overrideCashState(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.post('/cash/:id/cancel', validate({ body: cashCancelSchema }), async (req, res) => {
  res.json(await withWrite((db) => cancelCash(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.post('/cash/:id/revert-confirmation', validate({ body: revertConfirmedSchema }), async (req, res) => {
  res.json(await withWrite((db) => revertConfirmedCash(db, currentUser(req), String(req.params.id), req.body)));
});

apiRouter.get('/system/vps', async (req, res) => {
  res.json(await vpsMetrics(currentUser(req)));
});

apiRouter.post('/system/backup', async (req, res, next) => {
  const user = currentUser(req);
  const backup = await createBackup(user);
  try {
    await withWrite((db) => writeAudit(db, user, 'system.backup.download', { id: backup.filename, size_bytes: backup.sizeBytes }));
  } catch (error) {
    await backup.discard();
    throw error;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.download(backup.path, backup.filename, (error) => {
    void backup.discard();
    if (error && !res.headersSent) next(error);
  });
});

apiRouter.get('/settings/cash-photo-limits', async (req, res) => {
  res.json(await getCashPhotoLimits(prisma, currentUser(req)));
});

apiRouter.patch('/settings/cash-photo-limits', validate({ body: cashPhotoLimitsSchema }), async (req, res) => {
  res.json(await withWrite((db) => saveCashPhotoLimits(db, currentUser(req), req.body)));
});

apiRouter.get('/cash/:id/audit', async (req, res) => {
  res.json(await listCashAudit(prisma, currentUser(req), String(req.params.id)));
});

apiRouter.get('/reports/sales', async (req, res) => {
  res.json(await salesReport(prisma, currentUser(req), req.query));
});

apiRouter.get('/reports/expenses', async (req, res) => {
  res.json(await expenseReport(prisma, currentUser(req), req.query));
});

apiRouter.get('/reports/cashiers', async (req, res) => {
  res.json(await cashierReport(prisma, currentUser(req), req.query));
});

apiRouter.post('/reports/sales/pdf', async (req, res) => {
  res.json(await saveSalesPdf(prisma, currentUser(req), req.body));
});

apiRouter.post('/reports/expenses/pdf', async (req, res) => {
  res.json(await saveExpensePdf(prisma, currentUser(req), req.body));
});

apiRouter.post('/reports/cashiers/pdf', async (req, res) => {
  res.json(await saveCashierPdf(prisma, currentUser(req), req.body));
});

apiRouter.post('/reports/epico-conciliation/pdf', async (req, res) => {
  res.json(await saveEpicoConciliationPdf(prisma, currentUser(req), req.body));
});

apiRouter.get('/reports/files', async (req, res) => {
  res.json(await listSavedReports(prisma, currentUser(req), req.query.kind));
});

apiRouter.delete('/reports/files/:id', async (req, res) => {
  res.json(await deleteSavedReport(prisma, currentUser(req), String(req.params.id)));
});

apiRouter.get('/reports/files/:id', async (req, res) => {
  const file = await readSavedReport(prisma, currentUser(req), String(req.params.id));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.data);
});

apiRouter.post('/losses', validate({ body: lossCreateSchema }), async (req, res) => {
  const item = await withWrite((db) => createLoss(db, currentUser(req), req.body));
  notifyPush('loss.create', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/losses/:id/review', validate({ body: lossReviewSchema }), async (req, res) => {
  const item = await withWrite((db) => reviewLoss(db, currentUser(req), String(req.params.id), req.body));
  notifyPush('loss.review', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/losses/:id/authorize', validate({ body: lossAuthorizeSchema }), async (req, res) => {
  const item = await withWrite((db) => authorizePayroll(db, currentUser(req), String(req.params.id), req.body));
  notifyPush('loss.authorize', item, currentUser(req));
  res.json(item);
});

apiRouter.post('/catalog/employees/import', validate({ body: employeeImportSchema }), async (req, res) => {
  res.json(await withWrite((db) => importEmployees(db, currentUser(req), req.body)));
});

apiRouter.post('/catalog/products/import', validate({ body: productImportSchema }), async (req, res) => {
  res.json(await withWrite((db) => importProducts(db, currentUser(req), req.body)));
});

apiRouter.delete('/catalog/users/:id', authorize('superadmin'), async (req, res) => {
  res.json(await withWrite((db) => deleteAppUser(db, currentUser(req), String(req.params.id))));
});

apiRouter.post('/catalog/:kind', validate({ body: catalogSaveSchema }), async (req, res) => {
  res.json(await withWrite((db) => saveCatalog(db, currentUser(req), String(req.params.kind), req.body)));
});

apiRouter.post('/notifications/push-token', async (req, res) => {
  res.json(await savePushToken(prisma, currentUser(req), req.body, String(req.headers['user-agent'] ?? '')));
});

apiRouter.post('/notifications/push-token/remove', async (req, res) => {
  res.json(await removePushToken(prisma, currentUser(req), req.body));
});

apiRouter.get('/notifications/preferences', async (req, res) => {
  res.json(await getPushPreferences(prisma, currentUser(req)));
});

apiRouter.post('/notifications/preferences', async (req, res) => {
  res.json(await savePushPreferences(prisma, currentUser(req), req.body));
});

apiRouter.post('/notifications/read-all', async (req, res) => {
  res.json(await withWrite((db) => markAllRead(db, currentUser(req))));
});

apiRouter.post('/notifications/:id/read', async (req, res) => {
  res.json(await withWrite((db) => markRead(db, currentUser(req), Number(req.params.id))));
});

apiRouter.get('/payroll.csv', authorize('ingeniera'), async (req, res) => {
  const user = currentUser(req);
  const body = await payrollCsv(prisma, user, {
    branch: typeof req.query.branch === 'string' ? req.query.branch : '',
    from: typeof req.query.from === 'string' ? req.query.from : '',
    to: typeof req.query.to === 'string' ? req.query.to : '',
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="novedades-nomina.csv"');
  res.send(body);
});

apiRouter.get('/evidence/:id', async (req, res) => {
  const file = await getEvidence(
    prisma,
    currentUser(req),
    String(req.params.id),
    typeof req.query.size === 'string' ? req.query.size : undefined,
    typeof req.query.cash === 'string' ? req.query.cash : undefined,
  );
  res.setHeader('Content-Type', file.mime);
  res.setHeader('Content-Disposition', file.disposition);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.send(file.data);
});

apiRouter.use((_req, _res, next) => {
  next(new AppError('Ruta no encontrada.', 404, 'NOT_FOUND'));
});

