// WCAG 2.1 AA contrast gate for the design tokens in app/globals.css. Run in CI: npm run check:contrast
import fs from "node:fs";

const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const block = (sel) => {
  const m = new RegExp(`${sel}\\s*{([^}]*)}`, "m").exec(css);
  const out = {};
  for (const [, k, v] of (m?.[1] ?? "").matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[k] = v;
  return out;
};
const light = block(":root");
const dark = { ...light, ...block("\\.dark") };

const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [foreground, background, minimum ratio, description]  (4.5 text, 3 for non-text UI: borders, rings)
const pairs = [
  ["foreground", "background", 4.5], ["card-foreground", "card", 4.5], ["popover-foreground", "popover", 4.5],
  ["primary-foreground", "primary", 4.5], ["secondary-foreground", "secondary", 4.5], ["muted-foreground", "background", 4.5],
  ["muted-foreground", "muted", 4.5], ["muted-foreground", "card", 4.5], ["accent-foreground", "accent", 4.5], ["primary", "background", 4.5],
  ["input", "background", 3], ["input", "card", 3], ["ring", "background", 3],
  ["sidebar-foreground", "sidebar", 4.5], ["sidebar-muted", "sidebar", 4.5], ["sidebar-primary", "sidebar", 4.5],
  ["sidebar-primary-foreground", "sidebar-primary", 4.5], ["sidebar-accent-foreground", "sidebar-accent", 4.5],
  ["success-soft-foreground", "success-soft", 4.5], ["warning-soft-foreground", "warning-soft", 4.5], ["info-soft-foreground", "info-soft", 4.5],
  ["danger-soft-foreground", "danger-soft", 4.5], ["gold-soft-foreground", "gold-soft", 4.5], ["gold-foreground", "gold", 4.5],
];
let failed = 0;
for (const [name, theme] of [["light", light], ["dark", dark]]) {
  for (const [fg, bg, min] of pairs) {
    if (!theme[fg] || !theme[bg]) continue;
    const r = ratio(theme[fg], theme[bg]);
    if (r < min) { failed++; console.error(`FAIL [${name}] ${fg} ${theme[fg]} on ${bg} ${theme[bg]} = ${r.toFixed(2)} (< ${min})`); }
  }
  // destructive buttons carry white text
  const d = ratio("#ffffff", theme.destructive);
  if (d < 4.5) { failed++; console.error(`FAIL [${name}] white on destructive ${theme.destructive} = ${d.toFixed(2)}`); }
}
if (failed) process.exit(1);
console.log(`contrast OK (${pairs.length * 2 + 2} checks, light + dark)`);
