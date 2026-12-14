import { useState } from "react";
import { MaterialList } from "../components/MaterialList";
import { NumField, Section, SelectField } from "../components/Fields";
import { brl } from "../lib/format";
import { energyPerHour, machineHourCost, sortedTiers, upkeepFromCalc } from "../lib/pricing";
import type { AppData, Channel, Settings, Tier } from "../lib/types";

interface Props {
  data: AppData;
  onChange: (s: Settings) => void;
  onExport: () => void;
  onImport: () => void;
  onRemoveChannel: (ch: Channel) => void;
}

export function SettingsPage({ data, onChange, onExport, onImport, onRemoveChannel }: Props) {
  const s = data.settings;
  const set = (patch: Partial<Settings>) => onChange({ ...s, ...patch });
  const [showCalc, setShowCalc] = useState(false);
  const calcValue = upkeepFromCalc(s);

  const setChannel = (id: string, patch: Partial<Channel>) =>
    set({ channels: s.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const setTier = (ch: Channel, i: number, patch: Partial<Tier>) =>
    setChannel(ch.id, { tiers: ch.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Configurações</h1>
          <p className="muted">Valores usados no cálculo de todos os produtos.</p>
        </div>
      </header>

      <Section title="Energia e hora-máquina">
        <div className="grid-3">
          <NumField
            label="Potência média da impressora"
            value={s.printerWatts}
            suffix="W"
            onChange={(v) => set({ printerWatts: v ?? 0 })}
            hint="Use a média medida na tomada (100–160 W), não a potência máxima da fonte"
          />
          <NumField
            label="Tarifa de energia"
            kind="money"
            suffix="/kWh"
            value={s.energyRate}
            onChange={(v) => set({ energyRate: v ?? 0 })}
            hint="Total da conta de luz ÷ kWh consumidos"
          />
          <NumField
            label="Depreciação + manutenção"
            kind="money"
            suffix="/h"
            value={s.machineUpkeepPerHour}
            onChange={(v) => set({ machineUpkeepPerHour: v ?? 0 })}
            hint={
              <button className="link" onClick={() => setShowCalc(!showCalc)}>
                {showCalc ? "Fechar calculadora" : "Calcular este valor"}
              </button>
            }
          />
        </div>

        {showCalc && (
          <div className="subcard">
            <div className="grid-4">
              <NumField
                label="Preço da impressora"
                kind="money"
                value={s.upkeepCalc.printerPrice}
                onChange={(v) => set({ upkeepCalc: { ...s.upkeepCalc, printerPrice: v ?? 0 } })}
              />
              <NumField
                label="Vida útil"
                suffix="h"
                value={s.upkeepCalc.lifeHours}
                onChange={(v) => set({ upkeepCalc: { ...s.upkeepCalc, lifeHours: v ?? 0 } })}
              />
              <NumField
                label="Manutenção (bicos, PEI…)"
                kind="money"
                suffix="/h"
                value={s.upkeepCalc.maintenancePerHour}
                onChange={(v) => set({ upkeepCalc: { ...s.upkeepCalc, maintenancePerHour: v ?? 0 } })}
              />
              <NumField
                label="Custos fixos do ateliê"
                kind="money"
                suffix="/h"
                value={s.upkeepCalc.overheadPerHour}
                onChange={(v) => set({ upkeepCalc: { ...s.upkeepCalc, overheadPerHour: v ?? 0 } })}
              />
            </div>
            <div className="row-between">
              <span>
                Resultado: <strong>{brl(calcValue)}/h</strong>
              </span>
              <button className="btn primary small" onClick={() => set({ machineUpkeepPerHour: Math.round(calcValue * 100) / 100 })}>
                Usar este valor
              </button>
            </div>
          </div>
        )}

        <div className="summary-row">
          <span>Energia: {brl(energyPerHour(s))}/h</span>
          <span>+ Desgaste: {brl(s.machineUpkeepPerHour)}/h</span>
          <strong>= Hora-máquina: {brl(machineHourCost(s))}/h</strong>
        </div>
      </Section>

      <Section title="Mão de obra e padrões">
        <div className="grid-3">
          <NumField
            label="Valor da hora de trabalho manual"
            kind="money"
            suffix="/h"
            value={s.laborRate}
            onChange={(v) => set({ laborRate: v ?? 0 })}
            hint="Ex.: salário desejado ÷ horas trabalhadas no mês"
          />
          <NumField
            label="Margem de lucro padrão"
            kind="percent"
            value={s.margin}
            onChange={(v) => set({ margin: Math.min(v ?? 0, 0.95) })}
          />
          <NumField
            label="Reserva para falhas padrão"
            kind="percent"
            value={s.failureRate}
            onChange={(v) => set({ failureRate: v ?? 0 })}
            hint="Peças perdidas por descolamento, entupimento…"
          />
        </div>
      </Section>

      <Section
        title="Canais de venda e taxas"
        aside={
          <button
            className="btn ghost small"
            onClick={() =>
              set({
                channels: [
                  ...s.channels,
                  { id: crypto.randomUUID(), name: "Novo canal", tiers: [{ upTo: null, pct: 0, fixed: 0 }] },
                ],
              })
            }
          >
            + Novo canal
          </button>
        }
      >
        <p className="muted small">
          Cada faixa vale para preços <em>abaixo</em> do limite. Deixe o limite vazio na última faixa (“sem limite”).
        </p>
        {s.channels.map((ch) => (
          <div className="subcard" key={ch.id}>
            <div className="row-between">
              <div className="input channel-name">
                <input value={ch.name} onChange={(e) => setChannel(ch.id, { name: e.target.value })} />
              </div>
              <button className="btn ghost small danger" onClick={() => onRemoveChannel(ch)} disabled={s.channels.length <= 1}>
                Excluir canal
              </button>
            </div>
            <div className="tier-row tier-head">
              <span>Preço abaixo de</span>
              <span>Comissão</span>
              <span>Taxa fixa</span>
              <span />
            </div>
            {ch.tiers.map((t, i) => (
              <div className="tier-row" key={i}>
                <NumField compact kind="money" value={t.upTo} allowEmpty placeholder="sem limite" onChange={(v) => setTier(ch, i, { upTo: v })} />
                <NumField compact kind="percent" value={t.pct} onChange={(v) => setTier(ch, i, { pct: v ?? 0 })} />
                <NumField compact kind="money" value={t.fixed} onChange={(v) => setTier(ch, i, { fixed: v ?? 0 })} />
                <button
                  className="icon-btn"
                  title="Remover faixa"
                  disabled={ch.tiers.length <= 1}
                  onClick={() => setChannel(ch.id, { tiers: ch.tiers.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </div>
            ))}
            <div className="row-between">
              <button
                className="btn ghost small"
                onClick={() => setChannel(ch.id, { tiers: [...ch.tiers, { upTo: null, pct: 0, fixed: 0 }] })}
              >
                + Faixa
              </button>
              <button className="btn ghost small" onClick={() => setChannel(ch.id, { tiers: sortedTiers(ch) })}>
                Ordenar faixas
              </button>
            </div>
          </div>
        ))}
      </Section>

      <Section title="Padrões para novos produtos">
        <div className="grid-3">
          <SelectField label="Canal" value={s.defaultChannelId} onChange={(v) => set({ defaultChannelId: v })}>
            {s.channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Filamento"
            value={s.defaultFilamentId ?? ""}
            onChange={(v) => set({ defaultFilamentId: v || null })}
          >
            <option value="">— nenhum —</option>
            {data.materials
              .filter((m) => m.category === "filamento")
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </SelectField>
        </div>
        <h4>Embalagem padrão</h4>
        <MaterialList
          uses={s.defaultPackaging}
          materials={data.materials}
          onChange={(uses) => set({ defaultPackaging: uses })}
        />
      </Section>

      <Section title="Backup">
        <p className="muted small">
          Os dados ficam salvos automaticamente neste computador. Faça um backup de vez em quando (por exemplo, num
          pen-drive ou no Google Drive) e use-o para passar os dados para outro computador.
        </p>
        <div className="row">
          <button className="btn primary" onClick={onExport}>
            Exportar backup
          </button>
          <button className="btn ghost" onClick={onImport}>
            Restaurar backup…
          </button>
        </div>
      </Section>
    </div>
  );
}
