import { brl, num } from "../lib/format";
import { unitCost } from "../lib/pricing";
import { CATEGORY_LABELS, CATEGORY_ORDER, type Material, type MaterialUse } from "../lib/types";
import { NumField } from "./Fields";

interface Props {
  uses: MaterialUse[];
  materials: Material[];
  onChange: (uses: MaterialUse[]) => void;
  /** Esconde filamentos da lista (o filamento principal tem campo próprio). */
  excludeFilament?: boolean;
}

/** Lista editável de materiais usados (material + quantidade + custo). */
export function MaterialList({ uses, materials, onChange, excludeFilament = true }: Props) {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const options = materials.filter((m) => !excludeFilament || m.category !== "filamento");

  const set = (i: number, patch: Partial<MaterialUse>) => onChange(uses.map((u, j) => (j === i ? { ...u, ...patch } : u)));
  const remove = (i: number) => onChange(uses.filter((_, j) => j !== i));
  const add = () => {
    const used = new Set(uses.map((u) => u.materialId));
    const next = options.find((m) => !used.has(m.id)) ?? options[0];
    if (next) onChange([...uses, { materialId: next.id, qty: 1 }]);
  };

  return (
    <div className="mat-list">
      {uses.length > 0 && (
        <div className="mat-row mat-head">
          <span>Material</span>
          <span>Quantidade</span>
          <span className="num">Custo</span>
          <span />
        </div>
      )}
      {uses.map((u, i) => {
        const m = byId.get(u.materialId);
        return (
          <div className="mat-row" key={i}>
            <div className="input">
              <select value={u.materialId} onChange={(e) => set(i, { materialId: e.target.value })}>
                {!m && <option value={u.materialId}>(material removido)</option>}
                {CATEGORY_ORDER.map((cat) => {
                  const group = options.filter((o) => o.category === cat);
                  if (group.length === 0) return null;
                  return (
                    <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                      {group.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>
            <NumField compact value={u.qty} onChange={(v) => set(i, { qty: v ?? 0 })} suffix={m?.unit} />
            <span className="num muted" title={m ? `${brl(unitCost(m))} por ${m.unit}` : undefined}>
              {m ? brl(unitCost(m) * u.qty) : "—"}
            </span>
            <button className="icon-btn" title="Remover" onClick={() => remove(i)}>
              ✕
            </button>
          </div>
        );
      })}
      {options.length === 0 ? (
        <p className="muted small">Cadastre materiais na aba Materiais para usar aqui.</p>
      ) : (
        <button className="btn ghost small" onClick={add}>
          + Adicionar material
        </button>
      )}
      {uses.length > 0 && (
        <p className="muted small">
          Total: {brl(uses.reduce((a, u) => a + (byId.has(u.materialId) ? unitCost(byId.get(u.materialId)!) * u.qty : 0), 0))}
          {" · "}
          {num(uses.length, 0)} {uses.length === 1 ? "item" : "itens"}
        </p>
      )}
    </div>
  );
}
