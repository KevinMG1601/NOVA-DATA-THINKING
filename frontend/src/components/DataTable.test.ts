import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DataTable, resolvePagination, type Column } from './DataTable';

interface Item {
  id: string;
  name: string;
  amount: number | null;
}

const columns: Array<Column<Item>> = [
  { key: 'name', header: 'Nombre' },
  { key: 'amount', header: 'Valor', align: 'right', render: (row) => `$ ${row.amount}`, sortValue: (row) => row.amount },
  { key: 'go', header: '', render: () => 'ver' },
];

function render(rows: Item[], props: Partial<Parameters<typeof DataTable<Item>>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(DataTable<Item>, { rows, columns, empty: 'Sin datos', rowKey: (row) => row.id, ...props }),
  );
}

function names(html: string): string[] {
  return [...html.matchAll(/data-label="Nombre">([^<]*)</g)].map((match) => match[1] ?? '');
}

const items: Item[] = [
  { id: '1', name: 'Óscar', amount: 300 },
  { id: '2', name: 'Zoe', amount: 100 },
  { id: '3', name: 'Ana', amount: null },
  { id: '4', name: 'Beto', amount: 200 },
];

describe('DataTable con TanStack Table v9', () => {
  it('muestra el mensaje vacío', () => {
    expect(render([])).toContain('Sin datos');
  });

  it('respeta el orden recibido si no hay orden inicial', () => {
    expect(names(render(items))).toEqual(['Óscar', 'Zoe', 'Ana', 'Beto']);
  });

  it('ordena texto en español sin importar tildes ni mayúsculas', () => {
    expect(names(render(items, { initialSort: { key: 'name' } }))).toEqual(['Ana', 'Beto', 'Óscar', 'Zoe']);
    expect(names(render(items, { initialSort: { key: 'name', desc: true } }))).toEqual(['Zoe', 'Óscar', 'Beto', 'Ana']);
  });

  it('ordena por valor numérico y deja los vacíos al final', () => {
    expect(names(render(items, { initialSort: { key: 'amount' } }))).toEqual(['Zoe', 'Beto', 'Óscar', 'Ana']);
    expect(names(render(items, { initialSort: { key: 'amount', desc: true } }))).toEqual(['Óscar', 'Beto', 'Zoe', 'Ana']);
  });

  it('solo las columnas ordenables llevan botón en el encabezado', () => {
    const html = render(items);
    expect(html.match(/class="th-sort"/g)?.length).toBe(2);
    expect(html).toContain('aria-sort="none"');
  });

  it('marca la columna ordenada con aria-sort', () => {
    expect(render(items, { initialSort: { key: 'name' } })).toContain('aria-sort="ascending"');
    expect(render(items, { initialSort: { key: 'name', desc: true } })).toContain('aria-sort="descending"');
  });

  it('pagina y muestra el resumen del rango', () => {
    const many = Array.from({ length: 30 }, (_, index) => ({ id: String(index), name: `Fila ${index + 1}`, amount: index }));
    const html = render(many, { pageSize: 10 });
    expect(names(html)).toHaveLength(10);
    expect(html).toContain('Mostrando 1–10 de 30');
    expect(html).toContain('Página 1 de 3');
  });

  it('sin paginar muestra todas las filas y no dibuja paginador', () => {
    const many = Array.from({ length: 30 }, (_, index) => ({ id: String(index), name: `Fila ${index + 1}`, amount: index }));
    const html = render(many, { paginate: false });
    expect(names(html)).toHaveLength(30);
    expect(html).not.toContain('Mostrando');
  });

  it('muestra el resumen aunque quepan en una sola página', () => {
    expect(render(items)).toContain('Mostrando 1–4 de 4');
  });
});

describe('resolvePagination', () => {
  it('al bajar la cantidad de filas no deja la página vacía', () => {
    expect(resolvePagination({ pageIndex: 4, pageSize: 10 }, 12)).toMatchObject({ pageIndex: 1, pageSize: 10, pageCount: 2 });
  });

  it('al pedir más filas por página vuelve a una página que existe', () => {
    expect(resolvePagination({ pageIndex: 3, pageSize: 50 }, 40)).toMatchObject({ pageIndex: 0, pageSize: 50, pageCount: 1 });
  });
});
