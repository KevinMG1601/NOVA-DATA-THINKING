import { CurrencyInput } from '@/components/CurrencyInput';

export interface CategoryRow {
  name: string;
  amount: string;
}

interface SalesFieldsProps {
  mode: 'total' | 'categories';
  onMode: (mode: 'total' | 'categories') => void;
  total: string;
  onTotal: (value: string) => void;
  categories: CategoryRow[];
  onCategories: (rows: CategoryRow[]) => void;
  lockMode?: boolean;
}

export function SalesFields({ mode, onMode, total, onTotal, categories, onCategories, lockMode }: SalesFieldsProps) {
  return (
    <div className="stack">
      {lockMode ? null : (
        <div className="radio-row">
          <label>
            <input type="radio" checked={mode === 'total'} onChange={() => onMode('total')} />
            Venta total
          </label>
          <label>
            <input type="radio" checked={mode === 'categories'} onChange={() => onMode('categories')} />
            Venta por categorías
          </label>
        </div>
      )}
      {mode === 'total' ? (
        <CurrencyInput label="Ventas totales (COP)" required value={total} onChange={(event) => onTotal(event.target.value)} />
      ) : (
        <div className="stack">
          {categories.map((row, index) => (
            <div className="form-grid" key={index}>
              <label className="field">
                Categoría
                <input value={row.name} maxLength={100} onChange={(event) => {
                  const next = [...categories];
              const current = next[index];
              if (!current) return;
              next[index] = { ...current, name: event.target.value };
              onCategories(next);
                }} />
              </label>
              <CurrencyInput label="Valor (COP)" value={row.amount} onChange={(event) => {
                const next = [...categories];
                const current = next[index];
                if (!current) return;
                next[index] = { ...current, amount: event.target.value };
                onCategories(next);
              }} />
              <button type="button" className="btn btn-ghost" onClick={() => onCategories(categories.filter((_, itemIndex) => itemIndex !== index))}>Quitar</button>
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={() => onCategories([...categories, { name: '', amount: '' }])}>+ Agregar categoría</button>
        </div>
      )}
    </div>
  );
}
