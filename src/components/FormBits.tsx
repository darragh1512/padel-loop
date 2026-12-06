// Small form pieces in the app's style: a segmented control and a +/- stepper
// row. Used by the social night, league and ladder forms.

import Icon from "@/components/ios/Icon";

export function Seg<T extends string | number>({ label, options, value, onPick, text, width }: { label: string; options: readonly T[]; value: T; onPick: (v: T) => void; text?: (v: T) => string; width?: number }) {
  return (
    <div className="ios-seg" role="group" aria-label={label} style={{ width }}>
      {options.map((o) => (
        <button key={String(o)} type="button" aria-pressed={value === o} onClick={() => onPick(o)}>
          {text ? text(o) : String(o)}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ label, value, min, max, onChange, unit }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; unit?: string }) {
  return (
    <div className="ios-row" style={{ minHeight: 52, padding: "0 16px" }}>
      <div className="ios-bd ios-grow">{label}</div>
      <div className="ios-bd ios-sb" aria-live="polite" style={{ marginRight: 8 }}>
        {value}
        {unit ? ` ${unit}` : ""}
      </div>
      <div className="ios-stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Icon name="minus" size={15} />
        </button>
        <i aria-hidden />
        <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Icon name="plus" size={15} />
        </button>
      </div>
    </div>
  );
}

