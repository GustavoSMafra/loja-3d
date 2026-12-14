const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const brl = (n: number) => brlFmt.format(Number.isFinite(n) ? n : 0);

export const pct = (n: number, digits = 1) =>
  `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: digits })}%`;

export const num = (n: number, digits = 2) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: digits });

/** Número para exibir dentro de um campo editável (sem separador de milhar). */
export const inputNum = (n: number) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: 4, useGrouping: false });

/** Aceita "1.234,56", "1234.56", "12,5", "R$ 10", "15%". Retorna null se inválido. */
export function parseNum(raw: string): number | null {
  let t = raw.trim().replace(/\s/g, "").replace(/^R\$/i, "").replace(/%$/, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Aceita horas decimais ("1,5") ou "h:mm" ("1:30"). */
export function parseHours(raw: string): number | null {
  const m = raw.trim().match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) + Number(m[2]) / 60;
  return parseNum(raw);
}

export function hoursLabel(h: number): string {
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  if (hh === 0) return `${mm} min`;
  return mm === 0 ? `${hh}h` : `${hh}h ${mm}min`;
}
