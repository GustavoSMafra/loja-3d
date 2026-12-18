export type Category = "filamento" | "pintura" | "embalagem" | "outro";

export const CATEGORY_LABELS: Record<Category, string> = {
  filamento: "Filamentos",
  pintura: "Pintura e acabamento",
  embalagem: "Embalagem e envio",
  outro: "Outros",
};

export const CATEGORY_ORDER: Category[] = ["filamento", "pintura", "embalagem", "outro"];

/** Um insumo comprado: custo por unidade = price / yieldQty. */
export interface Material {
  id: string;
  name: string;
  category: Category;
  /** Valor pago na compra (R$). */
  price: number;
  /** Quanto a compra rende, na unidade `unit` (ex.: 1000 g, 100 un, 200 m). */
  yieldQty: number;
  unit: string;
}

export interface MaterialUse {
  materialId: string;
  qty: number;
}

/** Faixa de taxa de um canal. `upTo` = preço limite (exclusivo); null = sem limite. */
export interface Tier {
  upTo: number | null;
  pct: number;
  fixed: number;
}

export interface Channel {
  id: string;
  name: string;
  tiers: Tier[];
}

export interface UpkeepCalc {
  printerPrice: number;
  lifeHours: number;
  maintenancePerHour: number;
  overheadPerHour: number;
}

export interface Settings {
  printerWatts: number;
  energyRate: number;
  /** Depreciação + manutenção + custos fixos por hora de impressão (R$/h). */
  machineUpkeepPerHour: number;
  upkeepCalc: UpkeepCalc;
  laborRate: number;
  failureRate: number;
  margin: number;
  channels: Channel[];
  defaultChannelId: string;
  defaultFilamentId: string | null;
  defaultPackaging: MaterialUse[];
}

/** Arquivo anexado ao produto (foto ou modelo 3D), guardado na pasta de dados do app. */
export interface Attachment {
  id: string;
  /** Nome do arquivo guardado pelo app. */
  stored: string;
  /** Nome original, para exibir. */
  name: string;
  size: number;
}

export interface Product {
  id: string;
  name: string;
  /** Fotos do produto; a primeira é a capa. */
  photos: Attachment[];
  /** Modelos da impressão (.3mf, .stl, .gcode…). */
  models: Attachment[];
  channelId: string;
  /** Peças no anúncio (1 = peça avulsa; >1 = kit ou lote). */
  quantity: number;
  filamentId: string | null;
  /** Filamento por peça, incluindo suportes/brim (g). */
  gramsPerUnit: number;
  /** Tempo de impressão por peça (h). */
  printHoursPerUnit: number;
  /** Lixamento / remoção de suportes — total do pedido (h). */
  sandHours: number;
  /** Pintura, colagem, montagem — total do pedido (h). */
  finishHours: number;
  /** Materiais de pintura, embalagem etc. — total do pedido. */
  materials: MaterialUse[];
  /** Outros custos avulsos do pedido (R$). */
  extraCost: number;
  /** null = usa o padrão das configurações. */
  margin: number | null;
  failureRate: number | null;
  /** Desconto sobre o preço calculado (0–1). */
  discount: number;
  notes: string;
  updatedAt: number;
}

/** Etapas do pedido no quadro de vendas, em ordem. */
export type SaleStage = "fila" | "imprimindo" | "acabamento" | "pintura" | "embalagem" | "enviado" | "concluido";

export const SALE_STAGES: { id: SaleStage; label: string; color: string }[] = [
  { id: "fila", label: "Fila de impressão", color: "#8a8178" },
  { id: "imprimindo", label: "Imprimindo", color: "#3b82a0" },
  { id: "acabamento", label: "Acabamento", color: "#c9a24a" },
  { id: "pintura", label: "Pintura", color: "#a8415a" },
  { id: "embalagem", label: "Embalagem", color: "#7c5cbf" },
  { id: "enviado", label: "Enviado", color: "#2f8f83" },
  { id: "concluido", label: "Concluído", color: "#15803d" },
];

export interface Sale {
  id: string;
  customer: string;
  /** Produto cadastrado (pode ter sido excluído depois; o nome fica guardado). */
  productId: string | null;
  productName: string;
  quantity: number;
  /** Valor total do pedido (R$). */
  total: number;
  stage: SaleStage;
  /** Datas no formato AAAA-MM-DD; vazio = sem prazo. */
  dueDate: string;
  trackingCode: string;
  notes: string;
  createdAt: number;
  /** Quando mudou de etapa pela última vez. */
  stageAt: number;
  /** Posição dentro da raia (menor = mais acima). Vazio = ordem de chegada. */
  order?: number;
}

export interface AppData {
  settings: Settings;
  materials: Material[];
  products: Product[];
  sales: Sale[];
}
