import { useEffect, useId, useState, type ReactNode } from "react";
import { hoursLabel, inputNum, parseHours, parseNum } from "../lib/format";

type Kind = "number" | "money" | "percent" | "hours";

interface NumFieldProps {
  label?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  kind?: Kind;
  suffix?: string;
  hint?: ReactNode;
  /** Permite apagar o campo (null). Usado para "usar o padrão". */
  allowEmpty?: boolean;
  placeholder?: string;
  compact?: boolean;
}

/** Campo numérico que aceita vírgula (pt-BR) e só confirma valores válidos. */
export function NumField({
  label,
  value,
  onChange,
  kind = "number",
  suffix,
  hint,
  allowEmpty,
  placeholder,
  compact,
}: NumFieldProps) {
  const id = useId();
  const toText = (v: number | null) => (v == null ? "" : inputNum(kind === "percent" ? Math.round(v * 1e6) / 1e4 : v));
  const [text, setText] = useState(toText(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(toText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focused]);

  const handle = (t: string) => {
    setText(t);
    if (t.trim() === "") {
      if (allowEmpty) onChange(null);
      return;
    }
    const n = kind === "hours" ? parseHours(t) : parseNum(t);
    if (n != null && n >= 0) onChange(kind === "percent" ? n / 100 : n);
  };

  const prefix = kind === "money" ? "R$" : null;
  const unit = suffix ?? (kind === "percent" ? "%" : kind === "hours" ? "h" : null);
  const autoHint = kind === "hours" && value != null && value > 0 && !hint ? `= ${hoursLabel(value)}` : null;

  return (
    <div className={compact ? "field compact" : "field"}>
      {label && <label htmlFor={id}>{label}</label>}
      <div className="input">
        {prefix && <span className="affix">{prefix}</span>}
        <input
          id={id}
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.select();
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => handle(e.target.value)}
        />
        {unit && <span className="affix">{unit}</span>}
      </div>
      {(hint || autoHint) && <small>{hint ?? autoHint}</small>}
    </div>
  );
}

interface TextFieldProps {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
}

export function TextField({ label, value, onChange, placeholder, multiline }: TextFieldProps) {
  const id = useId();
  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}</label>}
      {multiline ? (
        <textarea id={id} value={value} placeholder={placeholder} rows={3} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div className="input">
          <input id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        </div>
      )}
    </div>
  );
}

interface SelectFieldProps {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}

export function SelectField({ label, value, onChange, children }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}</label>}
      <div className="input">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {children}
        </select>
      </div>
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <header className="card-head">
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}
