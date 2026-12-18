import { isTauri } from "./store";
import type { Attachment } from "./types";

export const PHOTO_EXTS = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];
export const MODEL_EXTS = ["3mf", "stl", "obj", "step", "stp", "gcode", "bgcode", "amf", "f3d", "scad", "zip"];

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
};

/** Anexos só funcionam no app instalado (precisam da pasta de dados do sistema). */
export const filesSupported = isTauri;

/** Escolhe arquivos e copia para a pasta do app. */
export async function pickAndImport(kind: "photo" | "model"): Promise<Attachment[]> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const { invoke } = await import("@tauri-apps/api/core");
  const picked = await open({
    multiple: true,
    directory: false,
    filters:
      kind === "photo"
        ? [{ name: "Imagens", extensions: PHOTO_EXTS }]
        : [{ name: "Modelos 3D", extensions: MODEL_EXTS }, { name: "Todos os arquivos", extensions: ["*"] }],
  });
  if (!picked) return [];
  const paths = Array.isArray(picked) ? picked : [picked];
  const out = await invoke<{ stored: string; name: string; size: number }[]>("import_files", { paths });
  return out.map((f) => ({ id: crypto.randomUUID(), ...f }));
}

const urlCache = new Map<string, Promise<string>>();

/** URL (blob) para exibir uma foto guardada. */
export function photoUrl(a: Attachment): Promise<string> {
  let p = urlCache.get(a.stored);
  if (!p) {
    p = (async () => {
      const { invoke } = await import("@tauri-apps/api/core");
      const buf = await invoke<ArrayBuffer>("read_stored_file", { stored: a.stored });
      const ext = a.stored.split(".").pop()?.toLowerCase() ?? "";
      return URL.createObjectURL(new Blob([buf], { type: MIME[ext] ?? "application/octet-stream" }));
    })();
    p.catch(() => urlCache.delete(a.stored));
    urlCache.set(a.stored, p);
  }
  return p;
}

export async function deleteStored(stored: string): Promise<void> {
  urlCache.delete(stored);
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("delete_stored_file", { stored });
}

export async function openStored(a: Attachment): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("open_stored_file", { stored: a.stored, name: a.name });
}

export async function saveStoredAs(a: Attachment): Promise<boolean> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const { invoke } = await import("@tauri-apps/api/core");
  const dest = await save({ defaultPath: a.name });
  if (!dest) return false;
  await invoke("export_stored_file", { stored: a.stored, dest });
  return true;
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
