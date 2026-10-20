import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Category } from '../../shared/summary';
import { normalizeDescription } from '../../shared/text';
import type { AccountFilter, Transaction, TransactionsResponse } from '../../shared/transactions';
import { api } from '../api';
import { downloadCsv, toCsv, type CsvCell } from '../csv';
import { ACCOUNT_LABEL, formatCLP, formatDate } from '../format';
import { monthLabel, today } from '../months';
import { PageTitle } from '../PageTitle';
import { useCategories } from '../useCategories';

const KIND_LABEL: Record<Category['kind'], string> = { expense: 'Gasto', refund: 'Reembolso', income: 'Ingreso' };

const selectClass = 'bg-card rounded-full border border-line-soft px-4 py-2 text-ink';

/** Una fila ya resuelta: lo que se ve en la tabla y lo que va al CSV. */
interface Row {
  t: Transaction;
  category?: Category;
  account: string;
}

interface Column {
  label: string;
  /** Valor para el CSV y para ordenar */
  value: (r: Row) => string | number;
  render?: (r: Row) => React.ReactNode;
  className?: string;
}

const columns: Column[] = [
  { label: 'Fecha', value: (r) => r.t.date, render: (r) => formatDate(r.t.date) },
  { label: 'Descripción', value: (r) => r.t.description },
  {
    label: 'Monto',
    value: (r) => r.t.amount,
    render: (r) => <span className={r.t.amount < 0 ? 'text-ink' : 'text-positive'}>{formatCLP(r.t.amount)}</span>,
    className: 'text-right tabular-nums',
  },
  { label: 'Categoría', value: (r) => (r.t.internal ? '' : (r.category?.name ?? 'Sin categoría')) },
  { label: 'Tipo', value: (r) => (r.category ? KIND_LABEL[r.category.kind] : '') },
  { label: 'Cuenta', value: (r) => r.account },
  { label: 'Cuota', value: (r) => r.t.installment ?? '' },
  { label: 'Interno', value: (r) => (r.t.internal ? 'Sí' : 'No') },
  { label: 'Origen', value: (r) => (r.t.source === 'manual' ? 'Manual' : 'Cartola') },
];

const compare = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es');

/** Todos los movimientos en una tabla tipo planilla, con filtros, orden y descarga en CSV. */
export function DataPage() {
  const [result, setResult] = useState<{ data?: Transaction[]; error?: string }>({});
  const { categories, byId } = useCategories();
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [account, setAccount] = useState<AccountFilter | ''>('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<{ column: number; desc: boolean }>({ column: 0, desc: true });

  useEffect(() => {
    api<TransactionsResponse>('/api/transactions')
      .then((r) => setResult({ data: r.transactions }))
      .catch((e: Error) => setResult({ error: e.message }));
  }, []);

  const all = result.data;
  const months = useMemo(() => [...new Set(all?.map((t) => t.date.slice(0, 7)))].sort().reverse(), [all]);

  const rows = useMemo(() => {
    const q = normalizeDescription(search);
    const filtered = (all ?? [])
      .filter((t) => !q || normalizeDescription(t.description).includes(q))
      .filter((t) => (!from || t.date.slice(0, 7) >= from) && (!to || t.date.slice(0, 7) <= to))
      .filter((t) => !account || (account === 'manual' ? t.source === 'manual' : t.account === account))
      .filter((t) =>
        !category ? true : category === 'none' ? t.categoryId == null && !t.internal : t.categoryId === Number(category),
      )
      .map((t): Row => ({ t, category: byId(t.categoryId), account: t.account ? ACCOUNT_LABEL[t.account] : 'Manual' }));
    const { value } = columns[sort.column];
    // Empate: el más nuevo primero, como en Gastos
    return filtered.sort((a, b) => (sort.desc ? -1 : 1) * compare(value(a), value(b)) || b.t.id - a.t.id);
    // `byId` cambia en cada render, pero solo depende de `categories`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, categories, search, from, to, account, category, sort]);

  // Como en Gastos, los movimientos internos no cuentan en los totales
  const totals = useMemo(() => {
    const sum = { spent: 0, received: 0, internalCount: 0 };
    for (const { t } of rows) {
      if (t.internal) sum.internalCount++;
      else if (t.amount < 0) sum.spent += t.amount;
      else sum.received += t.amount;
    }
    return sum;
  }, [rows]);

  function toggleSort(column: number) {
    setSort((s) => (s.column === column ? { column, desc: !s.desc } : { column, desc: column === 0 || column === 2 }));
  }

  function exportCsv() {
    const cells: CsvCell[][] = rows.map((r) => columns.map((c) => c.value(r)));
    downloadCsv(`movimientos-${today()}.csv`, toCsv(columns.map((c) => c.label), cells));
  }

  return (
    <section className="max-w-6xl">
      <PageTitle>Datos</PageTitle>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <label className="flex flex-1 min-w-48 items-center gap-2 bg-card rounded-full border border-line-soft px-4 py-2">
          <Search size={16} className="text-accent" />
          <input
            type="search"
            placeholder="Buscar descripción"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent text-base text-ink placeholder:text-ink-faint focus:outline-none"
          />
        </label>
        <select aria-label="Desde" value={from} onChange={(e) => setFrom(e.target.value)} className={selectClass}>
          <option value="">Desde el inicio</option>
          {months.map((m) => (
            <option key={m} value={m}>
              Desde {monthLabel(m)}
            </option>
          ))}
        </select>
        <select aria-label="Hasta" value={to} onChange={(e) => setTo(e.target.value)} className={selectClass}>
          <option value="">Hasta hoy</option>
          {months.map((m) => (
            <option key={m} value={m}>
              Hasta {monthLabel(m)}
            </option>
          ))}
        </select>
        <select aria-label="Cuenta" value={account} onChange={(e) => setAccount(e.target.value as AccountFilter | '')} className={selectClass}>
          <option value="">Todas las cuentas</option>
          <option value="cuenta_vista">Cuenta vista</option>
          <option value="tarjeta_credito">Tarjeta de crédito</option>
          <option value="manual">Manuales</option>
        </select>
        <select aria-label="Filtrar por categoría" value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
          <option value="">Todas las categorías</option>
          <option value="none">Sin categoría</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className="text-sm text-ink-muted">
          {all ? (
            <>
              {rows.length.toLocaleString('es-CL')} movimientos · cargos {formatCLP(totals.spent)} · abonos{' '}
              {formatCLP(totals.received)}
              {totals.internalCount > 0 && ` (sin ${totals.internalCount} internos)`}
            </>
          ) : (
            !result.error && 'Cargando…'
          )}
        </p>
        <button
          onClick={exportCsv}
          disabled={!rows.length}
          className="flex items-center gap-2 px-4 py-2.5 bg-accent text-on-accent rounded-full text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50"
        >
          <Download size={16} /> Descargar CSV
        </button>
      </div>

      {result.error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-4 py-3">{result.error}</p>}

      {all && (
        <div className="bg-card rounded-2xl border border-line-soft shadow-sm overflow-auto max-h-[70vh]">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="sticky top-0 bg-card shadow-[0_1px_0_var(--color-line)]">
              <tr>
                {columns.map((c, i) => (
                  <th key={c.label} className={`p-0 font-medium text-ink-muted ${c.className ?? 'text-left'}`}>
                    <button onClick={() => toggleSort(i)} className="inline-flex items-center gap-1 px-3 py-2.5 hover:text-accent">
                      {c.label}
                      {sort.column === i && (sort.desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-3 py-8 text-center text-ink-muted">
                    {all.length ? 'No hay movimientos con estos filtros.' : 'Todavía no hay movimientos. Importa una cartola para empezar.'}
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.t.id} className={`hover:bg-card-hover ${r.t.internal ? 'text-ink-muted' : 'text-ink'}`}>
                  {columns.map((c) => (
                    <td key={c.label} className={`px-3 py-2 ${c.className ?? ''}`}>
                      {c.render ? c.render(r) : c.value(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
