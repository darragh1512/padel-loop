// Shared data and drawing for the three Social directions (exploration only).
if (location.search.includes("live")) document.documentElement.classList.add("live");
// Made-up players at real Dublin venues, the shape the app's games have.

window.GAMES = [
  { no: "0412", day: "TONIGHT", date: "FRI 11 DEC", time: "19:30", venue: "Druid Padel Kimmage", area: "Kimmage", taken: ["AB", "CW", "NK"], max: 4, level: "2.5–3.5", price: "€12", stamp: "LAST SPOT" },
  { no: "0415", day: "TONIGHT", date: "FRI 11 DEC", time: "20:00", venue: "House of Padel", area: "Ballymount", night: "Americano Friday", taken: 11, max: 16, level: "All levels", price: "€15", stamp: "TONIGHT" },
  { no: "0409", day: "TONIGHT", date: "FRI 11 DEC", time: "21:00", venue: "Star Padel", area: "Sandyford", taken: ["SR", "EM", "CD", "TB"], max: 4, level: "3–4", price: "€11", stamp: "FULL" },
  { no: "0421", day: "SAT", date: "SAT 12 DEC", time: "10:00", venue: "Bushy Park Tennis & Padel", area: "Terenure", taken: ["DN"], max: 4, level: "1.5–2.5", price: "€10", stamp: null },
  { no: "0398", day: "WED", date: "WED 9 DEC", time: "19:00", venue: "OB Padel", area: "Clondalkin", taken: ["AB", "CW", "DN", "EM"], max: 4, level: "3–4", price: "€12", stamp: "RESULT IN", past: true },
];

window.TAPE = [
  ["3 games", " tonight"],
  ["Americano Friday", " at House of Padel · 5 spots"],
  ["1 spot left", " at Druid Kimmage 19:30"],
  ["Sat 10:00", " Bushy Park · 3 open"],
];

window.tapeHtml = () => {
  const one = TAPE.map(([b, r]) => `<span><b>${b}</b>${r}</span>`).join("<span>★</span>");
  return `<div class="tape-run">${one}<span>★</span>${one}</div>`;
};

// The court from above, 20 x 10 m. Taken = solid papel disc with initials,
// open = hollow ring. For a social night: a count of 16 dots instead.
window.courtSvg = (g, w = 120, opts = {}) => {
  const h = w / 2;
  const line = opts.line ?? "rgb(243 233 210 / .85)";
  const fill = opts.fill ?? "var(--pista)";
  if (!Array.isArray(g.taken)) {
    // social night: four small courts, filled spots as discs
    let s = `<svg class="court" width="${w}" height="${h}" viewBox="0 0 200 100" aria-hidden="true"><rect width="200" height="100" rx="5" fill="${fill}"/>`;
    s += `<path d="M100 0V100M0 50H200" stroke="${line}" stroke-width="2.4"/>`;
    for (let i = 0; i < g.max; i++) {
      const cx = 18 + (i % 8) * 23.5, cy = i < 8 ? 25 : 75;
      s += i < g.taken
        ? `<circle cx="${cx}" cy="${cy}" r="8" fill="var(--papel)"/>`
        : `<circle cx="${cx}" cy="${cy}" r="6.8" fill="none" stroke="var(--papel)" stroke-width="2.4"/>`;
    }
    return s + "</svg>";
  }
  const pos = [[62, 27], [62, 73], [138, 27], [138, 73]];
  let s = `<svg class="court" width="${w}" height="${h}" viewBox="0 0 200 100" aria-hidden="true"><rect width="200" height="100" rx="5" fill="${fill}"/>`;
  s += `<path d="M30.5 0V100M169.5 0V100M30.5 50H169.5" stroke="${line}" stroke-width="1.6"/><path d="M100 0V100" stroke="${line}" stroke-width="3"/>`;
  pos.forEach(([x, y], i) => {
    const p = g.taken[i];
    s += p
      ? `<circle cx="${x}" cy="${y}" r="15" fill="var(--papel)"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" font-family="Space Mono" font-weight="700" font-size="12.5" fill="var(--tinta)">${p}</text>`
      : `<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="var(--papel)" stroke-width="3" stroke-dasharray="5 3.2"/><path d="M${x - 5} ${y}h10M${x} ${y - 5}v10" stroke="var(--papel)" stroke-width="2.4" stroke-linecap="round"/>`;
  });
  return s + "</svg>";
};

window.spotsText = (g) => {
  const n = Array.isArray(g.taken) ? g.taken.length : g.taken;
  const open = g.max - n;
  return open === 0 ? "Full" : open === 1 ? "1 spot open" : `${open} spots open`;
};

window.barcode = (seed, n = 26) => {
  let x = 0, s = "";
  for (let i = 0; i < n; i++) {
    const w = 1 + ((seed.charCodeAt(i % seed.length) + i * 7) % 3);
    s += `<rect x="${x}" width="${w}" height="100%" fill="currentColor"/>`;
    x += w + 1 + ((i * 5 + seed.length) % 2);
  }
  return `<svg class="bc" viewBox="0 0 ${x} 20" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
};

// Inky, imperfect stamp edges.
window.inkFilter = `<svg width="0" height="0" style="position:absolute"><filter id="ink"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.6"/><feComponentTransfer><feFuncA type="discrete" tableValues="0 1 1 1 1 1 0.85 1"/></feComponentTransfer></filter></svg>`;

// Pinned-up tilt: small, deterministic per ticket number.
window.tilt = (no, max = 1.6) => {
  const v = ((parseInt(no, 10) * 37) % 100) / 100; // 0..1
  return ((v * 2 - 1) * max).toFixed(2);
};
