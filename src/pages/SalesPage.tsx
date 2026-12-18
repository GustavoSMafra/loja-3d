import { useMemo, useState } from "react";
import { NumField, SelectField, TextField } from "../components/Fields";
import { brl } from "../lib/format";
import { computeProduct, evaluatePrice } from "../lib/pricing";
import { SALE_STAGES, type AppData, type Sale, type SaleStage } from "../lib/types";

interface Props {
  data: AppData;
  onSave: (s: Sale) => void;
  onDelete: (s: Sale) => void;
}

const today = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD no fuso local
const dateLabel = (d: string) => (d ? d.split("-").reverse().join("/") : "");
const isLate = (s: Sale) => s.stage !== "concluido" && s.dueDate !== "" && s.dueDate < today();

interface Finance {
  gross: number;
  cost: number;
  fees: number;
  profit: number;
  /** false = venda sem produto cadastrado: o custo é desconhecido. */
  known: boolean;
}

/** Bruto, custo (do produto, com reserva de falhas), taxas do canal e lucro de uma venda. */
export function saleFinance(sale: Sale, data: AppData): Finance {
  const p = data.products.find((x) => x.id === sale.productId);
  if (!p) return { gross: sale.total, cost: 0, fees: 0, profit: sale.total, known: false };
  const c = computeProduct(p, data.settings, data.materials);
  const qty = Math.max(1, sale.quantity);
  const unit = evaluatePrice(sale.total / qty, c.costWithFailure, c.tiers);
  return {
    gross: sale.total,
    cost: c.costWithFailure * qty,
    fees: (unit.commission + unit.fixedFee) * qty,
    profit: unit.profit * qty,
    known: true,
  };
}

type Period = "month" | "open" | "all";
const PERIODS: { id: Period; label: string }[] = [
  { id: "month", label: "Este mês" },
  { id: "open", label: "Em aberto" },
  { id: "all", label: "Tudo" },
];

export function SalesPage({ data, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState<Sale | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [query, setQuery] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ stage: SaleStage; beforeId: string | null } | null>(null);
  const [byDue, setByDue] = useState(() => localStorage.getItem("loja3d:salesByDue") === "1");
  const toggleByDue = () =>
    setByDue((v) => {
      localStorage.setItem("loja3d:salesByDue", v ? "0" : "1");
      return !v;
    });

  /** Itens de uma raia na ordem exibida. */
  const laneItems = (list: Sale[], stage: SaleStage) =>
    list
      .filter((s) => s.stage === stage)
      .sort((a, b) => {
        if (byDue && a.dueDate !== b.dueDate) {
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return a.dueDate < b.dueDate ? -1 : 1;
        }
        return (a.order ?? a.stageAt) - (b.order ?? b.stageAt);
      });

  const sales = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    return data.sales.filter(
      (s) => !q || `${s.customer} ${s.productName} ${s.trackingCode}`.toLocaleLowerCase("pt-BR").includes(q),
    );
  }, [data.sales, query]);

  const [period, setPeriod] = useState<Period>("month");
  const money = useMemo(() => {
    const month = today().slice(0, 7);
    const list = data.sales.filter((v) =>
      period === "all"
        ? true
        : period === "open"
          ? v.stage !== "concluido"
          : new Date(v.createdAt).toLocaleDateString("sv-SE").startsWith(month),
    );
    const t = { gross: 0, cost: 0, fees: 0, profit: 0, count: list.length, unknown: 0 };
    for (const v of list) {
      const f = saleFinance(v, data);
      t.gross += f.gross;
      t.cost += f.cost;
      t.fees += f.fees;
      t.profit += f.profit;
      if (!f.known) t.unknown++;
    }
    return t;
  }, [data, period]);

  const kpis = useMemo(() => {
    const month = today().slice(0, 7);
    const open = data.sales.filter((s) => s.stage !== "concluido");
    const done = data.sales.filter((s) => s.stage === "concluido" && new Date(s.stageAt).toLocaleDateString("sv-SE").startsWith(month));
    return {
      open: open.length,
      openValue: open.reduce((a, s) => a + s.total, 0),
      late: open.filter(isLate).length,
      doneMonth: done.reduce((a, s) => a + s.total, 0),
    };
  }, [data.sales]);

  const blank = (): Sale => ({
    id: crypto.randomUUID(),
    customer: "",
    productId: null,
    productName: "",
    quantity: 1,
    total: 0,
    stage: "fila",
    dueDate: "",
    trackingCode: "",
    notes: "",
    createdAt: Date.now(),
    stageAt: Date.now(),
    order: Date.now(),
  });

  /** Move para a raia (no fim) ou, com beforeId, para a posição antes daquele cartão. */
  const move = (s: Sale, stage: SaleStage, beforeId: string | null = null) => {
    const changed = s.stage !== stage;
    if (!beforeId || byDue) {
      if (changed) onSave({ ...s, stage, stageAt: Date.now(), order: Date.now() });
      else if (!byDue && !beforeId) {
        // soltou na própria raia, fora de um cartão: vai para o fim
        const items = laneItems(data.sales, stage);
        if (items[items.length - 1]?.id !== s.id) onSave({ ...s, order: Date.now() });
      }
      return;
    }
    if (beforeId === s.id) return;
    const ids = laneItems(data.sales, stage).map((x) => x.id).filter((id) => id !== s.id);
    const at = ids.indexOf(beforeId);
    ids.splice(at < 0 ? ids.length : at, 0, s.id);
    ids.forEach((id, i) => {
      const cur = data.sales.find((x) => x.id === id)!;
      if (id === s.id) onSave({ ...cur, stage, order: i, stageAt: changed ? Date.now() : cur.stageAt });
      else if (cur.order !== i) onSave({ ...cur, order: i });
    });
  };
  const step = (s: Sale, dir: -1 | 1) => {
    const i = SALE_STAGES.findIndex((x) => x.id === s.stage) + dir;
    if (i >= 0 && i < SALE_STAGES.length) move(s, SALE_STAGES[i].id);
  };

  return (
    <div className="page wide">
      <header className="page-head">
        <div>
          <h1>Dashboard de vendas</h1>
          <p className="muted">Acompanhe cada pedido da impressão até a entrega. Arraste os cartões entre as colunas.</p>
        </div>
        <div className="actions">
        <button
          className={`btn${byDue ? " primary" : ""}`}
          onClick={toggleByDue}
          title="Mantém, em cada raia, os pedidos com entrega mais próxima no topo"
        >
          {byDue ? "✓ Ordenado por prazo" : "Ordenar por prazo"}
        </button>
        <button
          className="btn primary"
          onClick={() => {
            setEditing(blank());
            setIsNew(true);
          }}
        >
          + Nova venda
        </button>
        </div>
      </header>

      <div className="kpi-row">
        <div className="card kpi">
          <span>Pedidos em aberto</span>
          <strong>{kpis.open}</strong>
        </div>
        <div className="card kpi">
          <span>Valor em aberto</span>
          <strong>{brl(kpis.openValue)}</strong>
        </div>
        <div className="card kpi">
          <span>Atrasados</span>
          <strong className={kpis.late ? "neg" : undefined}>{kpis.late}</strong>
        </div>
        <div className="card kpi">
          <span>Concluído no mês</span>
          <strong className="pos">{brl(kpis.doneMonth)}</strong>
        </div>
      </div>

      <div className="money-head">
        <h3>Resultado das vendas</h3>
        <div className="seg">
          {PERIODS.map((p) => (
            <button key={p.id} className={period === p.id ? "on" : ""} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="kpi-row">
        <div className="card kpi">
          <span>Valor bruto</span>
          <strong>{brl(money.gross)}</strong>
          <small className="muted">{money.count} venda(s)</small>
        </div>
        <div className="card kpi">
          <span>Valor de custo</span>
          <strong>{brl(money.cost)}</strong>
          <small className="muted">Material, máquina, mão de obra e falhas</small>
        </div>
        <div className="card kpi">
          <span>Taxas do canal</span>
          <strong>{brl(money.fees)}</strong>
        </div>
        <div className="card kpi">
          <span>Lucro</span>
          <strong className={money.profit < 0 ? "neg" : "pos"}>{brl(money.profit)}</strong>
          <small className="muted">
            {money.gross > 0 ? `Margem ${((money.profit / money.gross) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}
          </small>
        </div>
      </div>
      {money.unknown > 0 && (
        <p className="muted small">
          {money.unknown} venda(s) sem produto cadastrado entram só no valor bruto e no lucro como se não tivessem custo.
        </p>
      )}

      <div className="toolbar">
        <div className="input search">
          <input placeholder="Buscar cliente, produto ou rastreio…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div className="board">
        {SALE_STAGES.map((st, idx) => {
          const items = laneItems(sales, st.id);
          return (
            <section
              key={st.id}
              style={{ "--lane": st.color } as React.CSSProperties}
              className={`lane${drop?.stage === st.id && drop.beforeId === null ? " over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDrop({ stage: st.id, beforeId: null });
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const s = data.sales.find((x) => x.id === dragId);
                if (s) move(s, st.id, drop?.stage === st.id ? drop.beforeId : null);
                setDragId(null);
                setDrop(null);
              }}
            >
              <header className="lane-head">
                <span>{st.label}</span>
                <span className="count">{items.length}</span>
              </header>
              <div className="lane-body">
                {items.map((s, i) => (
                  <article
                    key={s.id}
                    className={`sale-card${isLate(s) ? " late" : ""}${dragId === s.id ? " dragging" : ""}${
                      drop?.stage === st.id && drop.beforeId === s.id ? " drop-before" : ""
                    }`}
                    draggable
                    onDragStart={() => setDragId(s.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setDrop(null);
                    }}
                    onDragOver={(e) => {
                      if (!dragId || byDue) return; // com ordenação por prazo, deixa a raia tratar
                      e.preventDefault();
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      const before = e.clientY < r.top + r.height / 2;
                      const beforeId = before ? s.id : (items[i + 1]?.id ?? null);
                      setDrop((d) => (d?.stage === st.id && d.beforeId === beforeId ? d : { stage: st.id, beforeId }));
                    }}
                    onClick={() => {
                      setEditing(s);
                      setIsNew(false);
                    }}
                  >
                    <div className="sale-customer">{s.customer || "Sem cliente"}</div>
                    <div className="sale-product">
                      {s.quantity}× {s.productName || "Produto não informado"}
                    </div>
                    <div className="sale-meta">
                      <strong>{brl(s.total)}</strong>
                      {s.dueDate && <span className={isLate(s) ? "neg" : "muted"}>Prazo {dateLabel(s.dueDate)}</span>}
                    </div>
                    {s.trackingCode && <div className="muted small">Rastreio: {s.trackingCode}</div>}
                    <div className="sale-steps" onClick={(e) => e.stopPropagation()}>
                      <button className="link" disabled={idx === 0} onClick={() => step(s, -1)} title="Etapa anterior">
                        ←
                      </button>
                      <button className="link" disabled={idx === SALE_STAGES.length - 1} onClick={() => step(s, 1)} title="Próxima etapa">
                        →
                      </button>
                    </div>
                  </article>
                ))}
                {items.length === 0 && <div className="lane-empty muted small">Vazio</div>}
              </div>
            </section>
          );
        })}
      </div>

      {editing && (
        <SaleDialog
          sale={editing}
          isNew={isNew}
          data={data}
          onClose={() => setEditing(null)}
          onSave={(s) => {
            onSave(s);
            setEditing(null);
          }}
          onDelete={(s) => {
            onDelete(s);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function SaleDialog({
  sale,
  isNew,
  data,
  onClose,
  onSave,
  onDelete,
}: {
  sale: Sale;
  isNew: boolean;
  data: AppData;
  onClose: () => void;
  onSave: (s: Sale) => void;
  onDelete: (s: Sale) => void;
}) {
  const [s, setS] = useState(sale);
  const set = (patch: Partial<Sale>) => setS((x) => ({ ...x, ...patch }));

  const priceFor = (productId: string | null, qty: number) => {
    const p = data.products.find((x) => x.id === productId);
    if (!p) return null;
    const c = computeProduct(p, data.settings, data.materials);
    return c.final ? Math.round(c.final.price * qty * 100) / 100 : null;
  };

  const pickProduct = (id: string) => {
    const p = data.products.find((x) => x.id === id);
    const price = priceFor(id || null, s.quantity);
    set({ productId: id || null, productName: p ? p.name : s.productName, ...(price != null ? { total: price } : {}) });
  };

  const setQty = (v: number | null) => {
    const q = Math.max(1, Math.round(v ?? 1));
    // só recalcula o valor se ele ainda era o calculado pelo produto
    const wasAuto = s.productId && priceFor(s.productId, s.quantity) === s.total;
    const price = wasAuto ? priceFor(s.productId, q) : null;
    set({ quantity: q, ...(price != null ? { total: price } : {}) });
  };

  const valid = s.customer.trim() !== "" && (s.productId != null || s.productName.trim() !== "");

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal card" onClick={(e) => e.stopPropagation()}>
        <h3>{isNew ? "Nova venda" : "Editar venda"}</h3>
        <div className="grid-2">
          <TextField label="Cliente" value={s.customer} onChange={(v) => set({ customer: v })} placeholder="Nome do cliente" />
          <SelectField label="Etapa" value={s.stage} onChange={(v) => set({ stage: v as SaleStage, stageAt: v === s.stage ? s.stageAt : Date.now() })}>
            {SALE_STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Produto cadastrado" value={s.productId ?? ""} onChange={pickProduct}>
            <option value="">— outro / avulso —</option>
            {[...data.products]
              .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || "Sem nome"}
                </option>
              ))}
          </SelectField>
          <TextField
            label="Nome no pedido"
            value={s.productName}
            onChange={(v) => set({ productName: v })}
            placeholder="Ex.: Chaveiro personalizado"
          />
          <NumField label="Quantidade" value={s.quantity} onChange={setQty} suffix="un" />
          <NumField
            label="Valor total"
            kind="money"
            value={s.total}
            onChange={(v) => set({ total: v ?? 0 })}
            hint={s.productId ? "Calculado pelo produto; pode editar" : undefined}
          />
          <div className="field">
            <label>Prazo de entrega</label>
            <div className="input">
              <input type="date" value={s.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
            </div>
          </div>
          <TextField label="Código de rastreio" value={s.trackingCode} onChange={(v) => set({ trackingCode: v })} />
        </div>
        <FinanceLine sale={s} data={data} />
        <TextField label="Observações" value={s.notes} onChange={(v) => set({ notes: v })} multiline placeholder="Cor, personalização, endereço…" />

        <div className="modal-actions">
          {!isNew && (
            <button className="btn ghost danger" onClick={() => onDelete(s)}>
              Excluir
            </button>
          )}
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={!valid} onClick={() => onSave(s)} title={valid ? "" : "Informe cliente e produto"}>
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

function FinanceLine({ sale, data }: { sale: Sale; data: AppData }) {
  const f = saleFinance(sale, data);
  if (!f.known) return <p className="muted small">Escolha um produto cadastrado para ver custo e lucro.</p>;
  return (
    <p className="finance-line">
      <span>Bruto <strong>{brl(f.gross)}</strong></span>
      <span>Custo <strong>{brl(f.cost)}</strong></span>
      <span>Taxas <strong>{brl(f.fees)}</strong></span>
      <span>Lucro <strong className={f.profit < 0 ? "neg" : "pos"}>{brl(f.profit)}</strong></span>
    </p>
  );
}
