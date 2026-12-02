/**
 * @fileoverview PDF report generator for sales data.
 * @author Juan Pablo Castaño <juanpablo.castano@dikt.com.co>
 * @copyright 2026 Dicta.
 */

import PDFDocument from 'pdfkit';

export function pdfMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const pesos = Math.abs(Math.round(cents / 100));
  return `${sign}$ ${pesos.toLocaleString('es-CO')}`;
}

function documentBuffer(draw: (doc: PDFKit.PDFDocument) => void | Promise<void>, options?: PDFKit.PDFDocumentOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'letter', ...options });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    Promise.resolve()
      .then(() => draw(doc))
      .then(() => doc.end())
      .catch(reject);
  });
}

function paintRow(doc: PDFKit.PDFDocument, cells: string[], widths: number[], y: number, header: boolean, emphasis = false, emphasisColumn?: number): number {
  const height = 20;
  const x0 = doc.page.margins.left;
  if (y + height > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
    y = doc.page.margins.top;
  }
  let x = x0;
  cells.forEach((cell, index) => {
    const width = widths[index] ?? 80;
    const marked = emphasis || index === emphasisColumn;
    if (header && !marked) doc.save().rect(x, y, width, height).fill('#e7f0df').restore();
    if (marked) doc.save().rect(x, y, width, height).fill('#1f6b3a').restore();
    doc.fillColor(marked ? '#ffffff' : '#1c1c1c').font(header || marked ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    doc.text(cell, x + 4, y + 6, { width: width - 8, lineBreak: false, ellipsis: true });
    x += width;
  });
  return y + height;
}

function table(doc: PDFKit.PDFDocument, headers: string[], rows: string[][], emphasisRow?: number, emphasisColumn?: number) {
  const usable = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const first = Math.min(170, usable * 0.28);
  const rest = headers.length > 1 ? (usable - first) / (headers.length - 1) : usable;
  const widths = headers.map((_, index) => (index === 0 ? first : rest));
  let y = doc.y + 8;
  y = paintRow(doc, headers, widths, y, true, false, emphasisColumn);
  rows.forEach((row, index) => {
    y = paintRow(doc, row, widths, y, false, index === emphasisRow, emphasisColumn);
  });
  doc.y = y + 12;
  doc.x = doc.page.margins.left;
}

export interface SalesPdf {
  date: string;
  shift: string;
  columns: Array<{ name: string; sales: number; cash: number; card: number; transfer: number; expenses: number; difference: number; closings?: number }>;
  totals: { sales: number; cash: number; card: number; transfer: number; expenses: number; difference: number };
  closings: Array<{
    branch_name: string;
    cashier_name: string;
    shift: string;
    sales: number;
    cash: number;
    card: number;
    transfer: number;
    expenses: number;
    difference: number;
    reported_transfer?: number;
    declared?: number;
    calculated_difference?: number | null;
    system_cash?: number;
    system_card?: number;
    system_transfer?: number;
    rejected?: number;
    cashier_rejected?: number;
    discount?: number | null;
  }>;
}

const SALES_GREEN = '#1f6b3a';
const SALES_RED = '#b42318';
const SALES_INK = '#1c1c1c';
const SALES_MUTED = '#5c6560';

type SalesCell = { text: string; badge?: boolean; color?: string; bold?: boolean };

function pageWidth(doc: PDFKit.PDFDocument): number {
  return doc.page.width - doc.page.margins.left - doc.page.margins.right;
}

function ensureRoom(doc: PDFKit.PDFDocument, needed: number) {
  if (doc.y + needed <= doc.page.height - doc.page.margins.bottom) return;
  doc.addPage();
}

function paintBadge(doc: PDFKit.PDFDocument, text: string, right: number, y: number, rowHeight: number) {
  doc.font('Helvetica-Bold').fontSize(8);
  const width = doc.widthOfString(text) + 12;
  const height = 13;
  const x = right - width;
  const top = y + (rowHeight - height) / 2;
  doc.save().roundedRect(x, top, width, height, 3).fill(SALES_GREEN).restore();
  doc.fillColor('#ffffff').text(text, x, top + 2.5, { width, align: 'center', lineBreak: false });
}

function salesGrid(doc: PDFKit.PDFDocument, headers: string[], rows: SalesCell[][], aligns: Array<'left' | 'right'>) {
  const usable = pageWidth(doc);
  const first = Math.min(130, usable * 0.24);
  const rest = headers.length > 1 ? (usable - first) / (headers.length - 1) : usable;
  const widths = headers.map((_, index) => (index === 0 ? first : rest));
  const height = 20;
  const paint = (cells: SalesCell[], header: boolean, stripe: boolean) => {
    ensureRoom(doc, height);
    const y = doc.y;
    if (header) doc.save().rect(doc.page.margins.left, y, usable, height).fill('#f4f7f1').restore();
    else if (stripe) doc.save().rect(doc.page.margins.left, y, usable, height).fill('#f7faf6').restore();
    let x = doc.page.margins.left;
    cells.forEach((cell, index) => {
      const width = widths[index] ?? 80;
      const align = aligns[index] ?? 'left';
      if (cell.badge) {
        paintBadge(doc, cell.text, x + width - 4, y, height);
      } else {
        doc.fillColor(cell.color || SALES_INK).font(header || cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
        doc.text(cell.text, x + 4, y + 6, { width: width - 8, align, lineBreak: false, ellipsis: true });
      }
      x += width;
    });
    doc.y = y + height;
    doc.x = doc.page.margins.left;
  };
  paint(headers.map((text) => ({ text, bold: true })), true, false);
  rows.forEach((row, index) => paint(row, false, index % 2 === 1));
  doc.moveDown(0.7);
  doc.fillColor(SALES_INK);
}

function differenceCell(cents: number): SalesCell {
  return {
    text: pdfMoney(cents),
    color: cents < 0 ? SALES_RED : cents > 0 ? SALES_GREEN : SALES_INK,
    bold: true,
  };
}

function systemCell(cents: number): SalesCell {
  return { text: pdfMoney(cents), badge: true, bold: true };
}

function plainCell(text: string, bold = false): SalesCell {
  return { text, bold };
}

function moneyCell(cents: number): SalesCell {
  return { text: pdfMoney(cents) };
}

function longDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year || 0, (month || 1) - 1, day || 1)));
}

function millionsLabel(cents: number): string {
  const millions = cents / 100 / 1_000_000;
  const digits = millions >= 10 ? 0 : 2;
  const text = millions.toFixed(digits).replace(/\.?0+$/, '');
  return `${text} M`;
}

function drawColumnChart(doc: PDFKit.PDFDocument, x: number, y: number, width: number, height: number, columns: SalesPdf['columns']) {
  const maxCents = Math.max(...columns.map((column) => column.sales), 1);
  const maxMillions = maxCents / 100 / 1_000_000;
  const step = maxMillions <= 2 ? 0.5 : maxMillions <= 5 ? 1 : maxMillions <= 12 ? 5 : 10;
  const axisMax = Math.max(step, Math.ceil(maxMillions / step) * step);
  const axisPad = 28;
  const plotLeft = x + axisPad;
  const plotWidth = width - axisPad - 4;
  const plotTop = y + 22;
  const plotBottom = y + height - 22;
  const plotHeight = plotBottom - plotTop;
  doc.fillColor(SALES_INK).font('Helvetica-Bold').fontSize(12).text('Venta sistema por sede', x, y, { width, lineBreak: false });
  for (let tick = 0; tick <= 2; tick += 1) {
    const value = (axisMax / 2) * tick;
    const lineY = plotBottom - (value / axisMax) * plotHeight;
    doc.save().moveTo(plotLeft, lineY).lineTo(plotLeft + plotWidth, lineY).strokeColor('#e4e4e4').lineWidth(0.6).stroke().restore();
    doc.fillColor(SALES_MUTED).font('Helvetica').fontSize(7).text(`${value} M`, x, lineY - 4, { width: axisPad - 4, align: 'right', lineBreak: false });
  }
  const slot = plotWidth / Math.max(columns.length, 1);
  const barWidth = Math.min(46, slot * 0.55);
  columns.forEach((column, index) => {
    const ratio = (column.sales / 100 / 1_000_000) / axisMax;
    const barHeight = Math.max(2, ratio * plotHeight);
    const barX = plotLeft + index * slot + (slot - barWidth) / 2;
    const barY = plotBottom - barHeight;
    doc.save().rect(barX, barY, barWidth, barHeight).fill('#2a9a8a').restore();
    doc.fillColor(SALES_INK).font('Helvetica').fontSize(8).text(millionsLabel(column.sales), barX - 8, barY - 12, { width: barWidth + 16, align: 'center', lineBreak: false });
    doc.fillColor(SALES_MUTED).font('Helvetica').fontSize(8).text(column.name, barX - 10, plotBottom + 4, { width: barWidth + 20, align: 'center', lineBreak: false, ellipsis: true });
  });
}

function sectionTitle(doc: PDFKit.PDFDocument, title: string, note?: string) {
  doc.fillColor(SALES_INK).font('Helvetica-Bold').fontSize(14).text(title);
  if (note) {
    doc.moveDown(0.2);
    doc.fillColor(SALES_MUTED).font('Helvetica').fontSize(9).text(note);
  }
  doc.moveDown(0.45);
  doc.fillColor(SALES_INK);
}

export function renderSalesPdf(report: SalesPdf): Promise<Buffer> {
  const shift = report.shift === 'Mañana' ? 'Mañana' : report.shift === 'Noche' ? 'Noche' : 'día completo';
  const active = report.columns.filter((column) => (column.closings ?? 0) > 0 || column.sales > 0);
  const closings = report.closings.length;
  return documentBuffer(async (doc) => {
    doc.fillColor(SALES_INK).font('Helvetica-Bold').fontSize(18).text('Carbones y Parrilla');
    doc.moveDown(0.15);
    doc.font('Helvetica').fontSize(12).text(`Ventas del día · ${longDate(report.date)}`);
    doc.moveDown(0.15);
    const sedeLabel = active.length === 1 ? 'sede' : 'sedes';
    const cuadreLabel = closings === 1 ? 'cuadre confirmado' : 'cuadres confirmados';
    doc.fontSize(9).fillColor(SALES_MUTED).text(`${shift} · ${active.length} ${sedeLabel} · ${closings} ${cuadreLabel} por tesorería`);
    doc.moveDown(0.7);
    if (!closings) {
      doc.fillColor(SALES_INK).text('No hay cuadres confirmados para ese filtro.');
      return;
    }
    const top = doc.y;
    doc.fillColor(SALES_MUTED).font('Helvetica').fontSize(9).text('Venta sistema del día', doc.page.margins.left, top, { lineBreak: false });
    doc.fillColor(SALES_GREEN).font('Helvetica-Bold').fontSize(20).text(pdfMoney(report.totals.sales), doc.page.margins.left, top + 14, { lineBreak: false });
    drawColumnChart(doc, doc.page.margins.left, top + 48, pageWidth(doc), 168, active);
    doc.y = top + 224;
    doc.x = doc.page.margins.left;
    doc.save().moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.margins.left + pageWidth(doc), doc.y).strokeColor('#e4e4e4').stroke().restore();
    doc.moveDown(0.7);
    sectionTitle(doc, 'Cuadro contador', 'Una fila por sede. La venta del sistema va marcada.');
    const countedTransfer = new Map<string, number>();
    for (const row of report.closings) {
      countedTransfer.set(row.branch_name, (countedTransfer.get(row.branch_name) ?? 0) + row.transfer);
    }
    salesGrid(
      doc,
      ['Sede', 'Venta sistema', 'Efectivo', 'Datáfono', 'Transferencia', 'Gastos', 'Cuadres'],
      [
        ...active.map((column) => [
          plainCell(column.name, true),
          systemCell(column.sales),
          moneyCell(column.cash),
          moneyCell(column.card),
          moneyCell(countedTransfer.get(column.name) ?? column.transfer),
          moneyCell(column.expenses),
          plainCell(String(column.closings ?? 0)),
        ]),
      ],
      ['left', 'right', 'right', 'right', 'right', 'right', 'right'],
    );

    const days = dayComparisons(report.closings);
    for (const day of days) {
      ensureRoom(doc, 220);
      doc.moveDown(0.4);
      sectionTitle(doc, `${day.name} · venta del día`, `${day.count} cuadres sumados. El formato es el de un cuadre; los valores son el día completo de la sede.`);
      const categories = [
        { name: 'Efectivo', reported: day.reportedCash, system: day.systemCash },
        { name: 'Datáfono', reported: day.reportedCard, system: day.systemCard },
        { name: 'Transferencia', reported: day.reportedTransfer, system: day.systemTransfer },
      ];
      const reported = day.reportedTotal;
      const system = day.systemTotal;
      const categoryDiff = day.totalsDiff;
      salesGrid(
        doc,
        ['Categoría', 'Reporte del cajero', 'Venta del sistema', 'Diferencia'],
        [
          ...categories.map((item) => [
            plainCell(item.name, true),
            plainCell(pdfMoney(item.reported)),
            systemCell(item.system),
            differenceCell(item.reported - item.system),
          ]),
          [
            plainCell('Totales', true),
            moneyCell(reported),
            systemCell(system),
            differenceCell(categoryDiff),
          ],
        ],
        ['left', 'right', 'right', 'right'],
      );
      doc.fillColor(SALES_MUTED).font('Helvetica').fontSize(8).text(`Efectivo del cajero: efectivo ${pdfMoney(day.cash)} + gastos ${pdfMoney(day.expenses)}.`);
      doc.moveDown(0.35);
      sectionTitle(doc, 'Reporte general');
      salesGrid(
        doc,
        ['Concepto', 'Valor'],
        [
          [plainCell('Venta'), moneyCell(day.sales)],
          [plainCell('Reporte cajero'), moneyCell(day.declared)],
          [plainCell('Diferencia venta y reporte cajero'), differenceCell(categoryDiff)],
          [plainCell('Transferencias rechazadas'), { text: pdfMoney(day.rejected ? -day.rejected : 0), color: SALES_RED, bold: true }],
        ],
        ['left', 'right'],
      );
      const outcome = categoryDiff > 0 ? categoryDiff : day.discount > 0 ? -day.discount : categoryDiff;
      doc.fillColor(outcome < 0 ? SALES_RED : SALES_GREEN).font('Helvetica-Bold').fontSize(11).text(
        categoryDiff > 0
          ? `Resultado: sobrante de ${pdfMoney(categoryDiff)}. El reporte del cajero supera la venta.`
          : outcome < 0
            ? `Descuento final: faltante de ${pdfMoney(-outcome)}.`
            : 'Resultado: la venta y el reporte del cajero coinciden.',
      );
      doc.moveDown(0.6);
      doc.fillColor(SALES_INK);
    }
  });
}

function dayComparisons(closings: SalesPdf['closings']) {
  const order: string[] = [];
  const groups = new Map<string, SalesPdf['closings']>();
  for (const row of closings) {
    const list = groups.get(row.branch_name) ?? [];
    if (!list.length) order.push(row.branch_name);
    list.push(row);
    groups.set(row.branch_name, list);
  }
  return order.map((name) => {
    const rows = groups.get(name) ?? [];
    const parts = rows.map(closingView);
    return {
      name,
      count: rows.length,
      cash: parts.reduce((sum, row) => sum + row.cash, 0),
      expenses: parts.reduce((sum, row) => sum + row.expenses, 0),
      reportedCash: parts.reduce((sum, row) => sum + row.reportedCash, 0),
      reportedCard: parts.reduce((sum, row) => sum + row.reportedCard, 0),
      reportedTransfer: parts.reduce((sum, row) => sum + row.reportedTransfer, 0),
      systemCash: parts.reduce((sum, row) => sum + row.systemCash, 0),
      systemCard: parts.reduce((sum, row) => sum + row.systemCard, 0),
      systemTransfer: parts.reduce((sum, row) => sum + row.systemTransfer, 0),
      reportedTotal: parts.reduce((sum, row) => sum + row.reportedTotal, 0),
      systemTotal: parts.reduce((sum, row) => sum + row.systemTotal, 0),
      totalsDiff: parts.reduce((sum, row) => sum + row.totalsDiff, 0),
      sales: parts.reduce((sum, row) => sum + row.sales, 0),
      declared: parts.reduce((sum, row) => sum + row.declared, 0),
      rejected: parts.reduce((sum, row) => sum + row.rejected, 0),
      discount: parts.reduce((sum, row) => sum + row.discount, 0),
    };
  });
}

function closingView(row: SalesPdf['closings'][number]) {
  const reportedTransfer = row.transfer;
  const reportedCash = row.cash + row.expenses;
  const reportedCard = row.card;
  const systemCash = row.system_cash ?? 0;
  const systemCard = row.system_card ?? 0;
  const systemTransfer = row.system_transfer ?? 0;
  const reportedTotal = reportedCash + reportedCard + reportedTransfer;
  const systemTotal = systemCash + systemCard + systemTransfer;
  const totalsDiff = systemTotal ? reportedTotal - systemTotal : (row.calculated_difference ?? row.difference ?? 0);
  const cashierRejected = row.cashier_rejected ?? 0;
  const generalDiscount = Math.max(0, -totalsDiff) + cashierRejected;
  return {
    cash: row.cash,
    expenses: row.expenses,
    reportedCash,
    reportedCard,
    reportedTransfer,
    systemCash,
    systemCard,
    systemTransfer,
    reportedTotal,
    systemTotal,
    totalsDiff,
    sales: row.sales,
    declared: row.declared ?? 0,
    rejected: row.rejected ?? 0,
    discount: row.discount || generalDiscount,
  };
}

export interface ExpensePdfItem {
  branch_name: string;
  amount_cents: number;
  reason: string;
  merchant: string;
  shift: string;
  cashier_name: string;
  cash_shift: string;
  image?: Buffer | null;
}

export interface ExpensePdf {
  date: string;
  count: number;
  total_cents: number;
  branches: Array<{ name: string; count: number; total_cents: number }>;
  expenses: ExpensePdfItem[];
}

export function renderExpensePdf(report: ExpensePdf): Promise<Buffer> {
  return documentBuffer((doc) => {
    doc.font('Helvetica-Bold').fontSize(16).text('Carbones y Parrilla');
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(12).text(`Gastos de todas las sedes — ${report.date}`);
    doc.moveDown(0.3);
    doc.text(`${report.count} gastos · Total general ${pdfMoney(report.total_cents)}`);
    doc.moveDown(0.6);
    if (!report.expenses.length) {
      doc.text('No hay gastos en cuadres confirmados ese día.');
      return;
    }
    table(
      doc,
      ['Sede', 'Gastos', 'Total'],
      report.branches.map((branch) => [branch.name, String(branch.count), pdfMoney(branch.total_cents)]),
    );
    report.expenses.forEach((expense, index) => {
      doc.addPage();
      doc.font('Helvetica-Bold').fontSize(14).text(`${expense.branch_name}  ${pdfMoney(expense.amount_cents)}`);
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(12).text(expense.reason);
      doc.moveDown(0.2);
      doc.fontSize(10).text(`${expense.merchant || 'Sin proveedor'} · ${expense.shift} · ${expense.cashier_name}`);
      doc.text(`Cuadre ${expense.cash_shift || 'sin jornada'} · Revisado y confirmado por tesorería`);
      doc.moveDown(0.4);
      if (expense.image) {
        try {
          doc.image(expense.image, { fit: [540, 620], align: 'center' });
        } catch {
          doc.text('La foto no se pudo incluir en el PDF.');
        }
      } else {
        doc.text('Sin foto.');
      }
      doc.moveDown(0.6);
      doc.fontSize(9).text(`Gastos ${report.date} · Página ${index + 2} de ${report.expenses.length + 1}`);
    });
  });
}

export interface CashierPdf {
  from: string;
  to: string;
  closings: number;
  discount_cents: number;
  company_cents: number;
  corrections: number;
  requests: number;
  cashiers: Array<{
    name: string;
    closings: number;
    discount_cents: number;
    company_cents: number;
    corrections: number;
    rows: Array<{ date: string; branch_name: string; shift: string; sales: number; discount_cents: number; company_cents: number; corrections: number; requests: string[] }>;
  }>;
}

export function renderCashierPdf(report: CashierPdf): Promise<Buffer> {
  return documentBuffer((doc) => {
    doc.font('Helvetica-Bold').fontSize(16).text('Carbones y Parrilla');
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(12).text(`Descuadre de cajeros · ${report.from} a ${report.to}`);
    doc.moveDown(0.4);
    doc.fontSize(10).text(`Cuadres confirmados: ${report.closings}`);
    doc.text(`Descontado a cajeros: ${pdfMoney(report.discount_cents)}`);
    doc.text(`Asume la empresa: ${pdfMoney(report.company_cents)}`);
    doc.text(`Correcciones: ${report.corrections} · Solicitudes: ${report.requests}`);
    if (!report.cashiers.length) {
      doc.moveDown(0.6);
      doc.text('No hay cuadres confirmados en ese rango.');
      return;
    }
    for (const cashier of report.cashiers) {
      doc.moveDown(0.8);
      doc.font('Helvetica-Bold').fontSize(12).text(cashier.name);
      doc.font('Helvetica').fontSize(9).text(`${cashier.closings} cuadres · descuento ${pdfMoney(cashier.discount_cents)} · empresa ${pdfMoney(cashier.company_cents)} · ${cashier.corrections} correcciones`);
      table(
        doc,
        ['Fecha', 'Sede', 'Jornada', 'Venta', 'Descuento', 'Empresa', 'Correcciones'],
        cashier.rows.map((row) => [
          row.date,
          row.branch_name,
          row.shift,
          pdfMoney(row.sales),
          pdfMoney(row.discount_cents),
          pdfMoney(row.company_cents),
          row.requests.length ? `${row.corrections} · ${row.requests.join(', ')}` : String(row.corrections),
        ]),
      );
    }
  }, { layout: 'landscape' });
}

export interface EpicoConciliationPdfRow {
  date: string;
  sede: string;
  cash_sales_cents: number;
  epico_sales_cents: number | null;
  diff_cents: number | null;
  cash_status: 'ok' | 'sin_cuadres' | 'sin_confirmados';
  epico_ok: boolean;
  epico_error?: string;
  categories_incomplete: boolean;
  categories: {
    efectivo: { cash_cents: number; epico_cents: number; diff_cents: number };
    datafono: { cash_cents: number; epico_cents: number; diff_cents: number };
    transferencia: { cash_cents: number; epico_cents: number; diff_cents: number };
  };
}

export interface EpicoConciliationPdf {
  from: string;
  to: string;
  generated_at: string;
  generated_by: string;
  rows: EpicoConciliationPdfRow[];
  totals: {
    cash_sales_cents: number;
    epico_sales_cents: number;
    diff_cents: number;
    days_without_confirmed: number;
    epico_errors: number;
  };
}

function cashStatusLabel(status: EpicoConciliationPdfRow['cash_status']): string {
  if (status === 'sin_confirmados') return 'Sin confirmados';
  if (status === 'sin_cuadres') return 'Sin cuadres';
  return '';
}

export function renderEpicoConciliationPdf(report: EpicoConciliationPdf): Promise<Buffer> {
  return documentBuffer((doc) => {
    doc.font('Helvetica-Bold').fontSize(16).text('NOVA · Conciliación Epico');
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(11).text(`Período ${report.from} a ${report.to}`);
    doc.fontSize(9).fillColor('#555555').text(`Generado ${report.generated_at} · ${report.generated_by}`);
    doc.fillColor('#000000');
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Venta sistema (confirmados): ${pdfMoney(report.totals.cash_sales_cents)}`);
    doc.text(`Venta Epico: ${pdfMoney(report.totals.epico_sales_cents)}`);
    doc.text(`Diferencia (sistema − Epico): ${pdfMoney(report.totals.diff_cents)}`);
    doc.text(`Días/sede sin confirmados: ${report.totals.days_without_confirmed}`);
    if (report.totals.epico_errors) doc.text(`Filas con error Epico: ${report.totals.epico_errors}`);
    doc.moveDown(0.4);
    doc.fontSize(8).fillColor('#555555').text('Solo cuadres confirmados. Anuladas y notas crédito de Epico no entran. Diff categoría = sistema − Epico.');
    doc.fillColor('#000000');
    doc.moveDown(0.4);

    table(
      doc,
      ['Fecha', 'Sede', 'Sistema', 'Epico', 'Diff', 'Efec.', 'Datáf.', 'Transf.', 'Aviso'],
      report.rows.map((row) => {
        const notice = [
          cashStatusLabel(row.cash_status),
          row.epico_ok ? '' : (row.epico_error || 'Epico falló'),
          row.categories_incomplete ? 'Sin desglose' : '',
        ].filter(Boolean).join(' · ');
        return [
          row.date,
          row.sede,
          pdfMoney(row.cash_sales_cents),
          row.epico_sales_cents == null ? '—' : pdfMoney(row.epico_sales_cents),
          row.diff_cents == null ? '—' : pdfMoney(row.diff_cents),
          pdfMoney(row.categories.efectivo.diff_cents),
          pdfMoney(row.categories.datafono.diff_cents),
          pdfMoney(row.categories.transferencia.diff_cents),
          notice || 'OK',
        ];
      }),
    );
  }, { layout: 'landscape', margin: 28 });
}
