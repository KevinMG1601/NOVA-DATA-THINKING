import type { Expense } from '@/types';
import { formatCOP } from '@/utils/money';
import { EvidenceGallery } from '@/components/EvidenceGallery';

interface LinkedExpensesProps {
  expenses: Expense[];
  historicalCents?: number;
  onEdit?: (expense: Expense) => void;
  onDelete?: (expense: Expense) => void;
  /** Si se pasa, cada gasto muestra una casilla para adjuntarlo (o no) a este arqueo. */
  selectedIds?: Set<string>;
  onToggle?: (expense: Expense) => void;
  /** Motivo por el que este gasto no se puede marcar. */
  note?: (expense: Expense) => string | undefined;
}

export function LinkedExpenses({ expenses, historicalCents = 0, onEdit, onDelete, selectedIds, onToggle, note }: LinkedExpensesProps) {
  if (!expenses.length) {
    return (
      <p className="help">
        {historicalCents > 0
          ? 'Importe histórico de gastos, registrado antes del módulo de comprobantes.'
          : 'No hay gastos registrados para este día.'}
      </p>
    );
  }
  return (
    <div className="stack expense-photos">
      {expenses.map((expense) => (
        <div className="expense-card" key={expense.id}>
          <div className="expense-card-head">
            <div style={onToggle ? { display: 'flex', gap: 8, alignItems: 'flex-start' } : undefined}>
              {onToggle ? (
                <input
                  type="checkbox"
                  checked={selectedIds ? selectedIds.has(expense.id) : true}
                  onChange={() => onToggle(expense)}
                  aria-label={`Adjuntar ${expense.reason} a este arqueo`}
                  style={{ marginTop: 4 }}
                />
              ) : null}
              <div>
                <strong>{expense.reason}</strong>
                <p>{formatCOP(expense.amount_cents)} · {expense.merchant}</p>
                <small>{expense.date} · {expense.shift}</small>
                {note?.(expense) ? <p className="help">{note(expense)}</p> : null}
              </div>
            </div>
            {onEdit || onDelete ? (
              <div className="expense-card-actions">
                {onEdit ? <button type="button" className="btn btn-ghost" onClick={() => onEdit(expense)}>Editar</button> : null}
                {onDelete ? (
                  <button type="button" className="transfer-remove" aria-label="Eliminar gasto" onClick={() => onDelete(expense)}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                      <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" />
                    </svg>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          {expense.evidence
            ? <EvidenceGallery items={[{ id: expense.evidence, label: `Foto · ${expense.reason}`, at: expense.created_at }]} />
            : <p className="help">Este gasto no tiene foto.</p>}
        </div>
      ))}
    </div>
  );
}
