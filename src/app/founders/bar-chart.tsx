"use client";

// A small bar chart in the app's design: court blue bars with rounded tops,
// a recessive baseline, and the value shown on hover, tap or keyboard focus.
// Optionally each bar has a "part" (e.g. games filled out of games created),
// drawn solid inside a pale bar of the same blue. A table of the same numbers
// sits under every chart for screen readers and anyone who prefers numbers.

import { useId, useState } from "react";

export type Bar = { label: string; short: string; value: number; part?: number; note?: string };

export default function BarChart({
  bars,
  title,
  valueText,
  partName,
  wholeName,
  height = 140,
}: {
  bars: Bar[];
  title: string;
  valueText: (b: Bar) => string;
  partName?: string; // legend for the solid part, when bars have parts
  wholeName?: string; // legend for the pale whole
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const W = 340;
  const H = height;
  const top = 22; // room for the value label
  const bottom = 20; // room for the axis labels
  const max = Math.max(1, ...bars.map((b) => b.value));
  const slot = W / Math.max(1, bars.length);
  const bw = Math.max(3, Math.min(28, slot - 2)); // 2px surface gap between bars
  const y = (v: number) => H - bottom - ((H - top - bottom) * v) / max;
  const labelEvery = Math.ceil(bars.length / 7);
  const shown = hover != null ? bars[hover] : null;
  const hasParts = bars.some((b) => b.part != null);

  // A bar with only its top corners rounded (4px), sitting on the baseline.
  const path = (x: number, v: number) => {
    const h = H - bottom - y(v);
    if (h <= 0) return "";
    const r = Math.min(4, h, bw / 2);
    const yt = y(v);
    return `M${x},${H - bottom}V${yt + r}Q${x},${yt} ${x + r},${yt}H${x + bw - r}Q${x + bw},${yt} ${x + bw},${yt + r}V${H - bottom}Z`;
  };

  return (
    <figure className="ios-chart" aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="ios-sr">{title}</figcaption>
      {hasParts && (
        <div className="ios-chart-legend ios-fn ios-sec" aria-hidden>
          <span><i className="ios-chart-key" data-part /> {partName}</span>
          <span><i className="ios-chart-key" /> {wholeName}</span>
        </div>
      )}
      <div className="ios-chart-tip ios-fn" aria-live="polite">
        {shown ? (
          <>
            <span className="ios-sb">{shown.label}</span> {valueText(shown)}
          </>
        ) : (
          <span className="ios-sec">Tap a bar for its number</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="ios-chart-svg" role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H - bottom + 0.5} y2={H - bottom + 0.5} className="ios-chart-base" />
        {bars.map((b, i) => {
          const x = i * slot + (slot - bw) / 2;
          return (
            <g key={b.label} data-on={hover === i}>
              {hasParts ? (
                <>
                  <path d={path(x, b.value)} className="ios-chart-whole" />
                  <path d={path(x, b.part ?? 0)} className="ios-chart-bar" />
                </>
              ) : (
                <path d={path(x, b.value)} className="ios-chart-bar" />
              )}
              {i % labelEvery === 0 && (
                <text x={x + bw / 2} y={H - 5} textAnchor="middle" className="ios-chart-axis">
                  {b.short}
                </text>
              )}
              {/* The hit area is the whole column, bigger than the bar. */}
              <rect
                x={i * slot}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                tabIndex={0}
                aria-label={`${b.label}: ${valueText(b)}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onClick={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
            </g>
          );
        })}
      </svg>
      <details className="ios-chart-table">
        <summary className="ios-fn ios-acc">Show as a table</summary>
        <table className="ios-fn">
          <tbody>
            {bars.map((b) => (
              <tr key={b.label}>
                <th scope="row">{b.label}</th>
                <td>{valueText(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
