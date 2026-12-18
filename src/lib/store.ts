import { defaultSettings, seedData } from "./seed";
import type { AppData, Material, Product, Sale, Settings } from "./types";

type Table = "kv" | "materials" | "products" | "sales";
type Row = { id: string; data: string };

interface Backend {
  all(t: Table): Promise<Row[]>;
  put(t: Table, id: string, data: string): Promise<void>;
  del(t: Table, id: string): Promise<void>;
  clear(t: Table): Promise<void>;
}

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Banco SQLite do app (fica na pasta de dados do usuário). */
async function sqlBackend(): Promise<Backend> {
  const { default: Database } = await import("@tauri-apps/plugin-sql");
  const db = await Database.load("sqlite:loja3d.db");
  return {
    all: (t) => db.select<Row[]>(`SELECT id, data FROM ${t}`),
    put: async (t, id, data) => {
      await db.execute(
        `INSERT INTO ${t} (id, data) VALUES ($1, $2) ON CONFLICT(id) DO UPDATE SET data = excluded.data`,
        [id, data],
      );
    },
    del: async (t, id) => {
      await db.execute(`DELETE FROM ${t} WHERE id = $1`, [id]);
    },
    clear: async (t) => {
      await db.execute(`DELETE FROM ${t}`);
    },
  };
}

/** Usado só ao rodar a interface no navegador (desenvolvimento). */
function localBackend(): Backend {
  const key = (t: Table) => `loja3d:${t}`;
  const read = (t: Table): Record<string, string> => JSON.parse(localStorage.getItem(key(t)) ?? "{}");
  const write = (t: Table, v: Record<string, string>) => localStorage.setItem(key(t), JSON.stringify(v));
  return {
    all: async (t) => Object.entries(read(t)).map(([id, data]) => ({ id, data })),
    put: async (t, id, data) => write(t, { ...read(t), [id]: data }),
    del: async (t, id) => {
      const v = read(t);
      delete v[id];
      write(t, v);
    },
    clear: async (t) => write(t, {}),
  };
}

let backend: Backend;
let queue: Promise<void> = Promise.resolve();
let onError: (msg: string) => void = (m) => console.error(m);

export function setSaveErrorHandler(fn: (msg: string) => void) {
  onError = fn;
}

/** Gravações em fila, na ordem em que acontecem. */
function enqueue(fn: () => Promise<void>): Promise<void> {
  queue = queue.then(fn).catch((e) => onError(`Erro ao salvar: ${e}`));
  return queue;
}

async function writeAll(d: AppData) {
  await backend.clear("materials");
  await backend.clear("products");
  await backend.clear("sales");
  for (const m of d.materials) await backend.put("materials", m.id, JSON.stringify(m));
  for (const p of d.products) await backend.put("products", p.id, JSON.stringify(p));
  for (const v of d.sales) await backend.put("sales", v.id, JSON.stringify(v));
  await backend.put("kv", "settings", JSON.stringify(d.settings));
}

/** Produtos salvos antes dos anexos não têm photos/models. */
export function normalizeProduct(p: Product): Product {
  return { ...p, photos: p.photos ?? [], models: p.models ?? [] };
}

let loading: Promise<AppData> | null = null;

export function loadAll(): Promise<AppData> {
  loading ??= (async () => {
    backend = isTauri ? await sqlBackend() : localBackend();
    const kv = await backend.all("kv");
    const settingsRow = kv.find((r) => r.id === "settings");
    if (!settingsRow) {
      const seed = seedData();
      await writeAll(seed);
      return seed;
    }
    const settings: Settings = { ...defaultSettings(), ...JSON.parse(settingsRow.data) };
    const materials: Material[] = (await backend.all("materials")).map((r) => JSON.parse(r.data));
    const products: Product[] = (await backend.all("products")).map((r) => normalizeProduct(JSON.parse(r.data)));
    const sales: Sale[] = (await backend.all("sales")).map((r) => JSON.parse(r.data));
    return { settings, materials, products, sales };
  })();
  return loading;
}

export const saveSettings = (s: Settings) => enqueue(() => backend.put("kv", "settings", JSON.stringify(s)));
export const saveMaterial = (m: Material) => enqueue(() => backend.put("materials", m.id, JSON.stringify(m)));
export const deleteMaterial = (id: string) => enqueue(() => backend.del("materials", id));
export const saveProduct = (p: Product) => enqueue(() => backend.put("products", p.id, JSON.stringify(p)));
export const deleteProduct = (id: string) => enqueue(() => backend.del("products", id));
export const saveSale = (v: Sale) => enqueue(() => backend.put("sales", v.id, JSON.stringify(v)));
export const deleteSale = (id: string) => enqueue(() => backend.del("sales", id));
export const replaceAll = (d: AppData) => enqueue(() => writeAll(d));
