import { useMemo, useState } from "react";
import { MaterialList } from "../components/MaterialList";
import { NumField, Section, SelectField, TextField } from "../components/Fields";
import { brl, hoursLabel, num, pct } from "../lib/format";
import { computeProduct, evaluatePrice, machineHourCost, tierFeeLabel, tierRangeLabel, unitCost } from "../lib/pricing";
import { Attachments } from "../components/Attachments";
import type { AppData, Attachment, Product } from "../lib/types";

interface Props {
  product: Product;
  data: AppData;
  onChange: (p: Product) => void;
  onBack: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onFilesRemoved: (files: Attachment[]) => void;
  onError: (msg: string) => void;
}

export function ProductEditor({
  product: p,
  data,
  onChange,
  onBack,
  onDuplicate,
  onDelete,
  onFilesRemoved,
  onError,
}: Props) {
  const { settings: s, materials } = data;
  const c = useMemo(() => computeProduct(p, s, materials), [p, s, materials]);
  const [testPrice, setTestPrice] = useState<number | null>(null);
  const set = (patch: Partial<Product>) => onChange({ ...p, ...patch });

  const filaments = materials.filter((m) => m.category === "filamento");
  const fil = filaments.find((m) => m.id === p.filamentId);
  const isKit = c.qty > 1;
  const test = testPrice != null && testPrice > 0 ? evaluatePrice(testPrice, c.costWithFailure, c.tiers) : null;

  return (
    <div className="page">
      <header className="page-head editor-head">
        <button className="btn ghost" onClick={onBack}>
          ← Produtos
        </button>
        <input
          className="title-input"
          value={p.name}
          placeholder="Nome do produto"
          onChange={(e) => set({ name: e.target.value })}
        />
        <div className="actions">
          <button className="btn ghost" onClick={onDuplicate}>
            Duplicar
          </button>
          <button className="btn ghost danger" onClick={onDelete}>
            Excluir
          </button>
        </div>
      </header>

      <div className="editor">
        <div className="editor-form">
          <Section title="Fotos e modelos 3D">
            <Attachments
              photos={p.photos}
              models={p.models}
              onChange={set}
              onRemoved={onFilesRemoved}
              onError={onError}
            />
          </Section>

          <Section title="Venda">
            <div className="grid-3">
              <SelectField label="Canal de venda" value={p.channelId} onChange={(v) => set({ channelId: v })}>
                {s.channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name}
                  </option>
                ))}
              </SelectField>
              <NumField
                label="Peças no anúncio"
                value={p.quantity}
                onChange={(v) => set({ quantity: Math.max(1, Math.round(v ?? 1)) })}
                suffix="un"
                hint={isKit ? "Kit / lote" : "1 = peça avulsa"}
              />
              <NumField
                label="Desconto"
                kind="percent"
                value={p.discount}
                onChange={(v) => set({ discount: Math.min(v ?? 0, 0.99) })}
                hint="Ex.: desconto de lote ou Pix"
              />
              <NumField
                label="Margem de lucro"
                kind="percent"
                value={p.margin}
                allowEmpty
                placeholder={num(s.margin * 100)}
                onChange={(v) => set({ margin: v })}
                hint={p.margin == null ? "Usando o padrão" : "Personalizada"}
              />
              <NumField
                label="Reserva para falhas"
                kind="percent"
                value={p.failureRate}
                allowEmpty
                placeholder={num(s.failureRate * 100)}
                onChange={(v) => set({ failureRate: v })}
                hint={p.failureRate == null ? "Usando o padrão" : "Personalizada"}
              />
            </div>
          </Section>

          <Section title={isKit ? "Impressão (por peça)" : "Impressão"}>
            <div className="grid-3">
              <SelectField
                label="Filamento"
                value={p.filamentId ?? ""}
                onChange={(v) => set({ filamentId: v || null })}
              >
                <option value="">— nenhum —</option>
                {filaments.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </SelectField>
              <NumField
                label="Peso de filamento"
                value={p.gramsPerUnit}
                onChange={(v) => set({ gramsPerUnit: v ?? 0 })}
                suffix="g"
                hint="Peça + suportes + brim (do fatiador)"
              />
              <NumField
                label="Tempo de impressão"
                kind="hours"
                value={p.printHoursPerUnit}
                onChange={(v) => set({ printHoursPerUnit: v ?? 0 })}
                hint={p.printHoursPerUnit > 0 ? undefined : 'Aceita "1,5" ou "1:30"'}
              />
            </div>
            <p className="muted small">
              {fil ? `${fil.name}: ${brl(unitCost(fil) * 1000)}/kg` : "Sem filamento selecionado"} · Hora-máquina:{" "}
              {brl(machineHourCost(s))}/h
            </p>
          </Section>

          <Section title={isKit ? "Mão de obra (total do kit)" : "Mão de obra"}>
            <div className="grid-3">
              <NumField
                label="Lixamento / suportes"
                kind="hours"
                value={p.sandHours}
                onChange={(v) => set({ sandHours: v ?? 0 })}
              />
              <NumField
                label="Pintura / acabamento"
                kind="hours"
                value={p.finishHours}
                onChange={(v) => set({ finishHours: v ?? 0 })}
              />
              <div className="field readonly">
                <label>Valor da hora</label>
                <div className="value">{brl(s.laborRate)}/h</div>
                <small>Altere em Configurações</small>
              </div>
            </div>
          </Section>

          <Section title={isKit ? "Materiais e embalagem (total do kit)" : "Materiais e embalagem"}>
            <MaterialList uses={p.materials} materials={materials} onChange={(uses) => set({ materials: uses })} />
            <div className="grid-3 mt">
              <NumField
                label="Outros custos"
                kind="money"
                value={p.extraCost}
                onChange={(v) => set({ extraCost: v ?? 0 })}
                hint="Valor avulso (cola, ímã, argola…)"
              />
            </div>
          </Section>

          <Section title="Observações">
            <TextField value={p.notes} onChange={(v) => set({ notes: v })} multiline placeholder="Anotações livres…" />
          </Section>
        </div>

        <aside className="editor-result">
          <div className="card result">
            {c.final ? (
              <>
                <div className="result-label">Preço de venda</div>
                <div className="result-price">{brl(c.final.price)}</div>
                {isKit && c.perUnit != null && <div className="muted">{brl(c.perUnit)} por peça</div>}
                {c.discount > 0 && c.listPrice != null && (
                  <div className="muted small">
                    Tabela {brl(c.listPrice)} − {pct(c.discount)} de desconto
                  </div>
                )}

                <div className="result-kpis">
                  <div>
                    <span>Lucro</span>
                    <strong className={c.final.profit < 0 ? "neg" : "pos"}>{brl(c.final.profit)}</strong>
                  </div>
                  <div>
                    <span>Margem</span>
                    <strong>{pct(c.final.margin)}</strong>
                  </div>
                  <div>
                    <span>Você recebe</span>
                    <strong>{brl(c.final.net)}</strong>
                  </div>
                </div>

                {c.suggested && Math.abs(c.suggested.price - c.final.price) > 0.005 && (
                  <div className="suggest">
                    Arredondado: <strong>{brl(c.suggested.price)}</strong> → lucro {brl(c.suggested.profit)} (
                    {pct(c.suggested.margin)})
                    {c.suggested.tierIdx !== c.final.tierIdx && <div className="warn-text">Muda de faixa de taxa!</div>}
                  </div>
                )}
              </>
            ) : (
              <div className="warn-box">
                Não foi possível calcular: a margem + comissão do canal passam de 100%. Reduza a margem.
              </div>
            )}
            {c.incomplete && <div className="warn-box">Preencha o peso e o tempo de impressão.</div>}
          </div>

          <div className="card">
            <h3>Composição do custo</h3>
            <dl className="breakdown">
              <Line
                label="Filamento"
                detail={`${num(c.filamentGrams, 1)} g`}
                value={c.filament}
              />
              <Line label="Máquina (energia + desgaste)" detail={hoursLabel(c.printHours)} value={c.machine} />
              <Line label="Mão de obra" detail={hoursLabel(c.laborHours)} value={c.labor} />
              {c.supplies > 0 && <Line label="Materiais de acabamento" value={c.supplies} />}
              <Line label="Embalagem e envio" value={c.packaging} />
              {c.extra > 0 && <Line label="Outros custos" value={c.extra} />}
              <Line label="Custo base" value={c.base} total />
              <Line label={`Reserva p/ falhas (${pct(c.failureRate)})`} value={c.failureCost} />
              <Line label="Custo total" value={c.costWithFailure} total />
              {c.final && (
                <>
                  <Line label={`Comissão ${c.channel.name} (${pct(c.final.tier.pct)})`} value={c.final.commission} />
                  <Line label="Taxa fixa" value={c.final.fixedFee} />
                </>
              )}
            </dl>
            {c.final && c.tiers.length > 1 && (
              <p className="muted small">
                Faixa: {tierRangeLabel(c.tiers, c.final.tierIdx)} · {tierFeeLabel(c.final.tier)}
              </p>
            )}
          </div>

          <div className="card">
            <h3>Testar outro preço</h3>
            <NumField kind="money" value={testPrice} allowEmpty placeholder="Ex.: 99,90" onChange={setTestPrice} />
            {test && (
              <dl className="breakdown">
                <Line label="Taxas do canal" value={test.commission + test.fixedFee} />
                <Line label="Você recebe" value={test.net} />
                <Line label="Lucro" value={test.profit} total negative={test.profit < 0} />
                <div className="line">
                  <dt>Margem</dt>
                  <dd>{pct(test.margin)}</dd>
                </div>
              </dl>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Line({
  label,
  detail,
  value,
  total,
  negative,
}: {
  label: string;
  detail?: string;
  value: number;
  total?: boolean;
  negative?: boolean;
}) {
  return (
    <div className={total ? "line total" : "line"}>
      <dt>
        {label}
        {detail && <span className="muted"> · {detail}</span>}
      </dt>
      <dd className={negative ? "neg" : undefined}>{brl(value)}</dd>
    </div>
  );
}
