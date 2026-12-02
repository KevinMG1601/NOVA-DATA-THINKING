import { useMemo, useState } from 'react';
import type { Employee } from '@/types';
import { formatCOP } from '@/utils/money';

interface ResponsiblePickerProps {
  branch: string;
  employees: Employee[];
  value: string[];
  extraNames: string[];
  onChange: (ids: string[]) => void;
  onExtraNames: (names: string[]) => void;
  totalCents?: number;
}

export function ResponsiblePicker({
  branch,
  employees,
  value,
  extraNames,
  onChange,
  onExtraNames,
  totalCents = 0,
}: ResponsiblePickerProps) {
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const people = useMemo(
    () => employees.filter((employee) => employee.branch === branch && employee.active !== false),
    [employees, branch],
  );
  const visible = people.filter((person) => {
    const haystack = `${person.name} ${person.job} ${person.zone} ${person.document}`;
    const needle = query.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
    if (!needle) return true;
    return haystack.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().includes(needle);
  });
  const company = value.includes('empresa');
  const count = company ? 1 : value.filter((id) => id !== 'empresa').length + extraNames.length;
  const share = count > 0 && totalCents > 0 ? Math.floor(totalCents / count) : 0;

  function toggle(id: string, checked: boolean) {
    if (id === 'empresa') {
      onChange(checked ? ['empresa'] : []);
      if (checked) onExtraNames([]);
      return;
    }
    const withoutCompany = value.filter((item) => item !== 'empresa');
    onChange(checked ? [...withoutCompany, id] : withoutCompany.filter((item) => item !== id));
  }

  function addNamed() {
    const name = draft.trim();
    if (!name) return;
    if (company) onChange([]);
    if (extraNames.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setDraft('');
      return;
    }
    if (count >= 20) return;
    onExtraNames([...extraNames, name]);
    setDraft('');
  }

  return (
    <div className="stack">
      <p className="lead">Puedes marcar varios. Si el valor se descuenta, se parte en partes iguales.</p>
      <label className="check-row">
        <input type="checkbox" checked={company} onChange={(event) => toggle('empresa', event.target.checked)} />
        <span>Asume la empresa (no se combina con personas)</span>
      </label>
      <label className="field">
        Buscar por nombre o cédula
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Escribe para buscar…" disabled={company} />
      </label>
      <div className={`check-list${company ? ' disabled' : ''}`}>
        {visible.length ? visible.map((person) => (
          <label className="check-row" key={person.id}>
            <input
              type="checkbox"
              checked={value.includes(person.id)}
              disabled={company}
              onChange={(event) => toggle(person.id, event.target.checked)}
            />
            <span>
              <b>{person.name}</b>
              <small>{[person.job, person.document].filter(Boolean).join(' · ')}</small>
            </span>
          </label>
        )) : <p className="help">No hay responsables de esta sede que coincidan.</p>}
      </div>
      <label className="field">
        Persona que no está creada
        <span className="add-inline">
          <input
            value={draft}
            disabled={company}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Nombre y apellido"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addNamed();
              }
            }}
          />
          <button type="button" className="btn btn-secondary" disabled={company} onClick={addNamed}>Agregar</button>
        </span>
      </label>
      {extraNames.length ? (
        <div className="chips">
          {extraNames.map((name) => (
            <span className="chip" key={`new-${name}`}>
              {name}
              <button type="button" className="btn btn-ghost" onClick={() => onExtraNames(extraNames.filter((item) => item !== name))}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      <p className="help">
        {company
          ? 'La empresa asume el valor completo.'
          : count === 0
            ? 'Selecciona una o más personas. El descuento se divide entre todas.'
            : totalCents > 0
              ? `${count} responsable${count === 1 ? '' : 's'} · a cada uno le toca ${formatCOP(share)}${totalCents % count ? ' (los pesos que sobran se reparte al primero)' : ''}.`
              : `${count} responsable${count === 1 ? '' : 's'}. Si el valor es 100.000 y son 2, a cada uno le toca 50.000.`}
      </p>
    </div>
  );
}
