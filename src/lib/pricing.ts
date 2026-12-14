import { brl, pct } from "./format";
import type { Category, Channel, Material, Product, Settings, Tier } from "./types";

export const unitCost = (m: Material) => (m.yieldQty > 0 ? m.price / m.yieldQty : 0);

export const energyPerHour = (s: Settings) => (s.printerWatts / 1000) * s.energyRate;

export const machineHourCost = (s: Settings) => energyPerHour(s) + s.machineUpkeepPerHour;

export const upkeepFromCalc = (s: Settings) => {
  const c = s.upkeepCalc;
  const dep = c.lifeHours > 0 ? c.printerPrice / c.lifeHours : 0;
  return dep + c.maintenancePerHour + c.overheadPerHour;
};

const NO_FEE: Tier = { upTo: null, pct: 0, fixed: 0 };

/** Faixas ordenadas por limite crescente, "sem limite" por último. */
export function sortedTiers(ch: Channel): Tier[] {
  if (ch.tiers.length === 0) return [NO_FEE];
  return [...ch.tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
}

export function tierIndex(tiers: Tier[], price: number): number {
  for (let i = 0; i < tiers.length; i++) {
    const up = tiers[i].upTo;
    if (up == null || price < up) return i;
  }
  return tiers.length - 1;
}

export function tierRangeLabel(tiers: Tier[], i: number): string {
  const lower = i > 0 ? (tiers[i - 1].upTo ?? 0) : 0;
  const up = tiers[i].upTo;
  if (up == null) return lower > 0 ? `a partir de ${brl(lower)}` : "qualquer preço";
  return `${brl(lower)} a ${brl(up - 0.01)}`;
}

export const tierFeeLabel = (t: Tier) =>
  t.pct === 0 && t.fixed === 0 ? "sem taxas" : `${pct(t.pct)} + ${brl(t.fixed)}`;

export interface PriceEval {
  price: number;
  tierIdx: number;
  tier: Tier;
  commission: number;
  fixedFee: number;
  net: number;
  profit: number;
  margin: number;
}

/** O que sobra vendendo a `price`, dado o custo (já com reserva de falhas). */
export function evaluatePrice(price: number, cost: number, tiers: Tier[]): PriceEval {
  const tierIdx = tierIndex(tiers, price);
  const tier = tiers[tierIdx];
  const commission = price * tier.pct;
  const fixedFee = tier.fixed;
  const net = price - commission - fixedFee;
  const profit = net - cost;
  return { price, tierIdx, tier, commission, fixedFee, net, profit, margin: price > 0 ? profit / price : 0 };
}

/**
 * Markup divisor por faixas (sem referência circular):
 *   preço = (custo + taxa fixa) / (1 − comissão − margem)
 * Testa as faixas em ordem e fica com a primeira em que o preço cabe.
 * Se o candidato cair abaixo do início da faixa, usa o início dela
 * (a margem real fica um pouco acima da meta).
 */
export function solvePrice(cost: number, tiers: Tier[], margin: number): number | null {
  let lower = 0;
  for (const t of tiers) {
    const den = 1 - t.pct - margin;
    if (den > 0) {
      const p = Math.max((cost + t.fixed) / den, lower);
      if (t.upTo == null || p < t.upTo) return p;
    }
    lower = t.upTo ?? lower;
  }
  return null;
}

/** Arredonda para cima até o próximo final ",90". */
export function roundUp90(p: number): number {
  let r = Math.floor(p) + 0.9;
  if (r < p - 1e-9) r += 1;
  return Math.round(r * 100) / 100;
}

export interface MaterialLine {
  materialId: string;
  name: string;
  unit: string;
  category: Category | null;
  qty: number;
  cost: number;
  missing: boolean;
}

export interface ProductCalc {
  qty: number;
  channel: Channel;
  tiers: Tier[];
  filamentName: string | null;
  filamentGrams: number;
  filament: number;
  printHours: number;
  machine: number;
  laborHours: number;
  labor: number;
  lines: MaterialLine[];
  supplies: number;
  packaging: number;
  extra: number;
  base: number;
  failureRate: number;
  failureCost: number;
  costWithFailure: number;
  margin: number;
  listPrice: number | null;
  discount: number;
  final: PriceEval | null;
  perUnit: number | null;
  suggested: PriceEval | null;
  incomplete: boolean;
}

export function computeProduct(p: Product, s: Settings, materials: Material[]): ProductCalc {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const qty = Math.max(1, p.quantity || 1);
  const channel = s.channels.find((c) => c.id === p.channelId) ?? s.channels[0] ?? { id: "", name: "—", tiers: [] };
  const tiers = sortedTiers(channel);

  const fil = p.filamentId ? byId.get(p.filamentId) : undefined;
  const filamentGrams = p.gramsPerUnit * qty;
  const filament = fil ? unitCost(fil) * filamentGrams : 0;

  const printHours = p.printHoursPerUnit * qty;
  const machine = machineHourCost(s) * printHours;

  const laborHours = p.sandHours + p.finishHours;
  const labor = laborHours * s.laborRate;

  const lines: MaterialLine[] = p.materials.map((u) => {
    const m = byId.get(u.materialId);
    return {
      materialId: u.materialId,
      name: m?.name ?? "(material removido)",
      unit: m?.unit ?? "",
      category: m?.category ?? null,
      qty: u.qty,
      cost: m ? unitCost(m) * u.qty : 0,
      missing: !m,
    };
  });
  const packaging = lines.filter((l) => l.category === "embalagem").reduce((a, l) => a + l.cost, 0);
  const supplies = lines.filter((l) => l.category !== "embalagem").reduce((a, l) => a + l.cost, 0);
  const extra = p.extraCost;

  const base = filament + machine + labor + supplies + packaging + extra;
  const failureRate = p.failureRate ?? s.failureRate;
  const failureCost = base * failureRate;
  const costWithFailure = base + failureCost;
  const margin = p.margin ?? s.margin;

  const listPrice = solvePrice(costWithFailure, tiers, margin);
  const discount = p.discount;
  let final: PriceEval | null = null;
  let suggested: PriceEval | null = null;
  if (listPrice != null) {
    final = evaluatePrice(listPrice * (1 - discount), costWithFailure, tiers);
    suggested = evaluatePrice(roundUp90(final.price), costWithFailure, tiers);
  }

  return {
    qty,
    channel,
    tiers,
    filamentName: fil?.name ?? null,
    filamentGrams,
    filament,
    printHours,
    machine,
    laborHours,
    labor,
    lines,
    supplies,
    packaging,
    extra,
    base,
    failureRate,
    failureCost,
    costWithFailure,
    margin,
    listPrice,
    discount,
    final,
    perUnit: final ? final.price / qty : null,
    suggested,
    incomplete: p.gramsPerUnit <= 0 || p.printHoursPerUnit <= 0,
  };
}
