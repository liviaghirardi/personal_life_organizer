export const CSV_TYPE = 'text/csv;charset=utf-8'

/** Um texto numa célula, sem deixar a planilha rodá-lo como fórmula. */
export function csvText(text: string): string {
  // Um texto começando assim (vindo de um extrato, por exemplo) rodaria como fórmula.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** Junta as células já prontas, com `;` e a marca que faz o Excel ler os acentos. */
export function csvFile(rows: string[][]): string {
  return `\uFEFF${rows.map((r) => r.join(';')).join('\r\n')}\r\n`
}
