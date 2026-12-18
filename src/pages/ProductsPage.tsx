import { useMemo, useState } from "react";
import { Thumb } from "../components/Attachments";
import { brl, pct } from "../lib/format";
import { computeProduct } from "../lib/pricing";
import type { AppData } from "../lib/types";

interface Props {
  data: AppData;
  onOpen: (id: string) => void;
  onNew: () => void;
}

export function ProductsPage({ data, onOpen, onNew }: Props) {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    return data.products
      .filter((p) => (!q || p.name.toLocaleLowerCase("pt-BR").includes(q)) && (!channel || p.channelId === channel))
      .map((p) => ({ p, c: computeProduct(p, data.settings, data.materials) }))
      .sort((a, b) => a.p.name.localeCompare(b.p.name, "pt-BR"));
  }, [data, query, channel]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Produtos</h1>
          <p className="muted">
            {data.products.length} {data.products.length === 1 ? "produto cadastrado" : "produtos cadastrados"}
          </p>
        </div>
        <button className="btn primary" onClick={onNew}>
          + Novo produto
        </button>
      </header>

      <div className="toolbar">
        <div className="input search">
          <input placeholder="Buscar produto…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="input">
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">Todos os canais</option>
            {data.settings.channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          {data.products.length === 0 ? (
            <>
              <p>Nenhum produto ainda.</p>
              <button className="btn primary" onClick={onNew}>
                Cadastrar o primeiro produto
              </button>
            </>
          ) : (
            <p>Nenhum produto encontrado.</p>
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table clickable">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Canal</th>
                <th className="num">Custo</th>
                <th className="num">Preço de venda</th>
                <th className="num">Lucro</th>
                <th className="num">Margem</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, c }) => (
                <tr key={p.id} onClick={() => onOpen(p.id)}>
                  <td>
                    <div className="prod-cell">
                      <Thumb file={p.photos[0]} className="small" />
                      <div>
                        <div className="name">{p.name || "Sem nome"}</div>
                        <div className="muted small">
                          {c.qty > 1 ? `${c.qty} peças` : "Peça avulsa"}
                          {p.models.length > 0 && ` · ${p.models.length} modelo(s)`}
                          {c.incomplete && <span className="badge warn">Falta peso/tempo</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="muted">{c.channel.name}</td>
                  <td className="num">{brl(c.costWithFailure)}</td>
                  <td className="num strong">
                    {c.final ? brl(c.final.price) : "—"}
                    {c.qty > 1 && c.perUnit != null && <div className="muted small">{brl(c.perUnit)} / un</div>}
                  </td>
                  <td className={`num ${c.final && c.final.profit < 0 ? "neg" : "pos"}`}>
                    {c.final ? brl(c.final.profit) : "—"}
                  </td>
                  <td className="num">{c.final ? pct(c.final.margin) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
