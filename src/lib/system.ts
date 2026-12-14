import { isTauri } from "./store";
import type { AppData } from "./types";

export async function confirmDialog(message: string): Promise<boolean> {
  if (isTauri) {
    const { ask } = await import("@tauri-apps/plugin-dialog");
    return ask(message, { title: "Confirmar", kind: "warning", okLabel: "Sim", cancelLabel: "Cancelar" });
  }
  return window.confirm(message);
}

const FILTERS = [{ name: "Backup Loja 3D", extensions: ["json"] }];

export async function exportBackup(d: AppData): Promise<boolean> {
  const text = JSON.stringify({ app: "loja-3d", version: 1, exportedAt: new Date().toISOString(), ...d }, null, 2);
  const name = `loja3d-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await save({ defaultPath: name, filters: FILTERS });
    if (!path) return false;
    await invoke("write_text_file", { path, contents: text });
    return true;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return true;
}

function parseBackup(text: string): AppData {
  const o = JSON.parse(text);
  if (!o || typeof o.settings !== "object" || !Array.isArray(o.materials) || !Array.isArray(o.products)) {
    throw new Error("Este arquivo não é um backup válido da Loja 3D.");
  }
  return { settings: o.settings, materials: o.materials, products: o.products };
}

export async function pickBackup(): Promise<AppData | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await open({ multiple: false, directory: false, filters: FILTERS });
    if (!path) return null;
    return parseBackup(await invoke<string>("read_text_file", { path }));
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try {
        resolve(parseBackup(await f.text()));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}
