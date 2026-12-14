import { NumField, Section } from "../components/Fields";
import { brl } from "../lib/format";
import { unitCost } from "../lib/pricing";
import { CATEGORY_LABELS, CATEGORY_ORDER, type AppData, type Category, type Material } from "../lib/types";

interface Props {
  data: AppData;
  onSave: (m: Material) => void;
  onDelete: (m: Material) => void;
}

const DEFAULT_UNIT: Record<Category, string> = { filamento: "g", pintura: "usos", embalagem: "un", outro: "un" };

const HELP: Record<Category, string> = {
  filamento: "Preço do carretel e quantos gramas ele tem (1 kg = 1000 g).",
  pintura: "Ex.: um primer de R$ 40 que dá para ~20 peças → rende 20 usos.",
  embalagem: "Ex.: kit de 100 caixas por R$ 20 → rende 100 un. Rolos podem ser em metros.",
  outro: "Qualquer outro insumo que entra nas peças.",
};

export function MaterialsPage({ data, onSave, onDelete }: Props) {
  const add = (category: Category) =>
    onSave({ id: crypto.randomUUID(), name: "", category, price: 0, yieldQty: category === "filamento" ? 1000 : 1, unit: DEFAULT_UNIT[category] });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Materiais</h1>
          <p className="muted">Preço de compra e rendimento. O custo por uso é calculado automaticamente.</p>
        </div>
      </header>

      {CATEGORY_ORDER.map((cat) => {
        const items = data.materials.filter((m) => m.category === cat);
        return (
          <Section
            key={cat}
            title={CATEGORY_LABELS[cat]}
            aside={
              <button className="btn ghost small" onClick={() => add(cat)}>
                + Adicionar
              </button>
            }
          >
            <p className="muted small">{HELP[cat]}</p>
            {items.length > 0 && (
              <div className="mat-table">
                <div className="mt-row mt-head">
                  <span>Nome</span>
                  <span>Preço pago</span>
                  <span>Rende</span>
                  <span>Unidade</span>
                  <span className="num">Custo por unidade</span>
                  <span />
                </div>
                {items.map((m) => (
                  <div className="mt-row" key={m.id}>
                    <div className="input">
                      <input
                        value={m.name}
                        placeholder="Nome do material"
                        autoFocus={m.name === ""}
                        onChange={(e) => onSave({ ...m, name: e.target.value })}
                      />
                    </div>
                    <NumField compact kind="money" value={m.price} onChange={(v) => onSave({ ...m, price: v ?? 0 })} />
                    <NumField compact value={m.yieldQty} onChange={(v) => onSave({ ...m, yieldQty: v ?? 0 })} />
                    <div className="input">
                      <input value={m.unit} onChange={(e) => onSave({ ...m, unit: e.target.value })} />
                    </div>
                    <span className="num">
                      {cat === "filamento" ? `${brl(unitCost(m) * 1000)}/kg` : `${brl(unitCost(m))}/${m.unit || "un"}`}
                    </span>
                    <button className="icon-btn" title="Excluir" onClick={() => onDelete(m)}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        );
      })}
    </div>
  );
}
