import { useEffect, useState } from "react";
import { filesSupported, openStored, photoUrl, pickAndImport, saveStoredAs, sizeLabel } from "../lib/files";
import { IconNoImage } from "./Icons";
import type { Attachment } from "../lib/types";

export function Thumb({ file, className }: { file: Attachment | undefined; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!file || !filesSupported) return;
    let live = true;
    photoUrl(file).then((u) => live && setUrl(u), () => {});
    return () => {
      live = false;
    };
  }, [file?.stored]);
  return (
    <div className={`thumb ${className ?? ""}`}>{url ? <img src={url} alt="" /> : <span className="muted"><IconNoImage /></span>}</div>
  );
}

interface Props {
  photos: Attachment[];
  models: Attachment[];
  onChange: (patch: { photos?: Attachment[]; models?: Attachment[] }) => void;
  /** Chamado com os arquivos removidos, para apagar do disco se ninguém mais usa. */
  onRemoved: (files: Attachment[]) => void;
  onError: (msg: string) => void;
}

export function Attachments({ photos, models, onChange, onRemoved, onError }: Props) {
  const [preview, setPreview] = useState<Attachment | null>(null);

  if (!filesSupported) {
    return (
      <p className="muted small">Fotos e modelos 3D só podem ser anexados no aplicativo instalado (não no navegador).</p>
    );
  }

  const add = async (kind: "photo" | "model") => {
    try {
      const added = await pickAndImport(kind);
      if (!added.length) return;
      onChange(kind === "photo" ? { photos: [...photos, ...added] } : { models: [...models, ...added] });
    } catch (e) {
      onError(`Erro ao adicionar arquivo: ${e}`);
    }
  };

  const removePhoto = (a: Attachment) => {
    onChange({ photos: photos.filter((x) => x.id !== a.id) });
    onRemoved([a]);
  };
  const removeModel = (a: Attachment) => {
    onChange({ models: models.filter((x) => x.id !== a.id) });
    onRemoved([a]);
  };
  const makeCover = (a: Attachment) => onChange({ photos: [a, ...photos.filter((x) => x.id !== a.id)] });

  const run = (fn: () => Promise<unknown>) => fn().catch((e) => onError(String(e)));

  return (
    <div className="attachments">
      <div className="att-block">
        <div className="att-head">
          <strong>Fotos</strong>
          <button className="btn small" onClick={() => add("photo")}>
            + Adicionar fotos
          </button>
        </div>
        {photos.length === 0 ? (
          <p className="muted small">Nenhuma foto. A primeira será a capa do produto.</p>
        ) : (
          <div className="photo-grid">
            {photos.map((a, i) => (
              <div key={a.id} className="photo-item">
                <button className="photo-btn" onClick={() => setPreview(a)} title={a.name}>
                  <Thumb file={a} />
                </button>
                {i === 0 && <span className="badge cover">Capa</span>}
                <div className="photo-actions">
                  {i > 0 && (
                    <button className="link" onClick={() => makeCover(a)}>
                      Definir capa
                    </button>
                  )}
                  <button className="link danger" onClick={() => removePhoto(a)}>
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="att-block">
        <div className="att-head">
          <strong>Modelos da impressão</strong>
          <button className="btn small" onClick={() => add("model")}>
            + Adicionar modelo
          </button>
        </div>
        {models.length === 0 ? (
          <p className="muted small">Nenhum arquivo. Aceita .3mf, .stl, .obj, .step, .gcode e outros.</p>
        ) : (
          <ul className="file-list">
            {models.map((a) => (
              <li key={a.id}>
                <div className="file-name">
                  <span className="name">{a.name}</span>
                  <span className="muted small">{sizeLabel(a.size)}</span>
                </div>
                <div className="file-actions">
                  <button className="link" onClick={() => run(() => openStored(a))}>
                    Abrir
                  </button>
                  <button className="link" onClick={() => run(() => saveStoredAs(a))}>
                    Salvar cópia
                  </button>
                  <button className="link danger" onClick={() => removeModel(a)}>
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {preview && <Lightbox file={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function Lightbox({ file, onClose }: { file: Attachment; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    photoUrl(file).then(setUrl, () => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, onClose]);
  return (
    <div className="lightbox" onClick={onClose}>
      {url && <img src={url} alt={file.name} />}
    </div>
  );
}
