// CSV para abrir en Excel en español: separador `;`, UTF-8 con BOM y saltos de línea CRLF.

export type CsvCell = string | number | null | undefined;

const SEPARATOR = ';';
const BOM = '﻿';

/**
 * Una celda del CSV. Los textos que empiezan con `=`, `+`, `-` o `@` llevan un `'` delante para que la
 * planilla no los ejecute como fórmula; los números se dejan tal cual (un monto negativo es un número).
 */
function cell(value: CsvCell): string {
  if (value == null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  return BOM + [header, ...rows].map((row) => row.map(cell).join(SEPARATOR)).join('\r\n') + '\r\n';
}

/** Descarga `content` como archivo CSV. */
export function downloadCsv(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // Safari necesita que el link siga vivo un momento después del clic
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
