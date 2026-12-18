import type { AppData, Material, MaterialUse, Settings } from "./types";

/** Valores padrão de um ateliê pequeno (ajustáveis em Configurações). */
export function defaultSettings(): Settings {
  return {
    printerWatts: 100,
    energyRate: 0.85,
    machineUpkeepPerHour: 1,
    upkeepCalc: { printerPrice: 2500, lifeHours: 3000, maintenancePerHour: 1.5, overheadPerHour: 1.04 },
    laborRate: 5,
    failureRate: 0.05,
    margin: 0.4,
    channels: [
      {
        id: "shopee",
        name: "Shopee",
        tiers: [
          { upTo: 80, pct: 0.2, fixed: 4.5 },
          { upTo: 100, pct: 0.14, fixed: 16 },
          { upTo: 200, pct: 0.14, fixed: 20 },
          { upTo: null, pct: 0.14, fixed: 26 },
        ],
      },
      { id: "direta", name: "Venda direta (Pix / presencial)", tiers: [{ upTo: null, pct: 0, fixed: 0 }] },
    ],
    defaultChannelId: "shopee",
    defaultFilamentId: "pla",
    defaultPackaging: SHIPPING_PACK,
  };
}

const SHIPPING_PACK: MaterialUse[] = [
  { materialId: "caixa", qty: 1 },
  { materialId: "bolha", qty: 0.5 },
  { materialId: "pardo", qty: 0.5 },
  { materialId: "fita", qty: 0.8 },
  { materialId: "etiqueta", qty: 1 },
  { materialId: "etiquetadora", qty: 1 },
];

const MATERIALS: Material[] = [
  { id: "pla", name: "Filamento PLA (carretel 1 kg)", category: "filamento", price: 110, yieldQty: 1000, unit: "g" },
  { id: "caixa", name: "Caixa de papelão 16x11x6 (kit 100)", category: "embalagem", price: 20, yieldQty: 100, unit: "un" },
  { id: "bolha", name: "Plástico bolha 43cm x 100m", category: "embalagem", price: 20, yieldQty: 100, unit: "m" },
  { id: "pardo", name: "Papel pardo semi kraft (4 rolos, 200m)", category: "embalagem", price: 20, yieldQty: 200, unit: "m" },
  { id: "fita", name: "Fita adesiva transparente 200m", category: "embalagem", price: 20, yieldQty: 200, unit: "m" },
  { id: "sacola", name: "Sacola kraft com alça (kit 30)", category: "embalagem", price: 20, yieldQty: 30, unit: "un" },
  { id: "etiqueta", name: "Etiquetas térmicas adesivas (100 un)", category: "embalagem", price: 15, yieldQty: 100, unit: "un" },
  { id: "etiquetadora", name: "Impressora térmica de etiquetas (amortização)", category: "embalagem", price: 350, yieldQty: 1000, unit: "envios" },
];

/** Dados do primeiro uso: configurações padrão e materiais de exemplo, sem produtos. */
export function seedData(): AppData {
  return { settings: defaultSettings(), materials: MATERIALS.map((m) => ({ ...m })), products: [], sales: [] };
}
