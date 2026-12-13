// Contrast check for every tone x accent x theme, read straight from src/index.css.
// Hard checks (exit 1): text >= 4.5:1, accents / status colours >= 3:1 on --background, --card and --default.
// Data colours (--data-*): >= 3:1 on --background and pairwise OKLab distance >= 0.08 under normal vision,
// protanopia and deuteranopia (Machado 2009, severity 1). Advisory only: control borders.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const css = readFileSync(fileURLToPath(new URL("../src/index.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const rules = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].split(";").pop().trim();
    if (!/^(:root|(\.[\w-]+)+)$/.test(sel)) continue;
    const decls = {};
    for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) decls[d[1]] = d[2].trim();
    const classes = sel === ":root" ? [] : sel.split(".").filter(Boolean);
    rules.push({ classes, decls, spec: classes.length, order: rules.length });
}

const TONES = ["warm", "cool", "neutral", "stone"];
const ACCENTS = [...css.matchAll(/^\.accent-([\w-]+)\s*\{/gm)].map((m) => m[1]);

function resolve(tone, accent, dark) {
    const active = new Set([tone && `tone-${tone}`, `accent-${accent}`, dark && "dark"].filter(Boolean));
    const vars = {};
    const hits = rules
        .filter((r) => r.classes.every((c) => active.has(c)))
        .sort((a, b) => a.spec - b.spec || a.order - b.order);
    for (const r of hits) Object.assign(vars, r.decls);
    const get = (name, depth = 0) => {
        let v = vars[name];
        if (v === undefined || depth > 8) return undefined;
        const ref = v.match(/^var\((--[\w-]+)\)$/);
        return ref ? get(ref[1], depth + 1) : v;
    };
    return get;
}

const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function lum(hex) {
    const n = parseInt(hex.slice(1), 16);
    return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
function ratio(a, b) {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
}
const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const hsl = (v) => {
    const m = v?.match(/^hsl\((\d+) (\d+)% (\d+)%\)$/);
    if (!m) return undefined;
    const [h, s, l] = [+m[1], +m[2] / 100, +m[3] / 100];
    const f = (n) => {
        const k = (n + h / 30) % 12;
        const a = s * Math.min(l, 1 - l);
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
};

// ── OKLCH / OKLab helpers for the data colours ──
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function oklchToLinear(L, C, h) {
    const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
}
function linearToOklab([r, g, b]) {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
}
const toHexLin = (rgb) => "#" + rgb.map((x) => Math.round(255 * fromLinear(Math.min(1, Math.max(0, x)))).toString(16).padStart(2, "0")).join("");
const MACHADO = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};
const sim = (rgb, mx) => mx.map((row) => row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
function parseOklch(v) {
    const m = v?.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
    return m ? [+m[1], +m[2], +m[3]] : undefined;
}

const failures = [];
const advisories = [];
let checks = 0;
const SLOTS = ["video", "image", "audio", "archive", "document", "code", "system", "other"];
const SURFACES = ["--background", "--card", "--default"];

for (const dark of [false, true]) {
    for (const tone of TONES) {
        if (dark && tone === "stone") continue; // Stone is light only
        for (const accent of ACCENTS) {
            const get = resolve(tone, accent, dark);
            const label = `${tone}/${dark ? "dark" : "light"}/${accent}`;
            const check = (list, fg, bg, min, sink) => {
                const f = fg.startsWith("#") ? fg : get(fg);
                const b = get(bg);
                if (!isHex(f) || !isHex(b)) {
                    failures.push(`${label}: ${fg} on ${bg} is not a hex token (${f} / ${b})`);
                    return;
                }
                checks++;
                const r = ratio(f, b);
                if (r < min) list.push(`${label}: ${fg} on ${bg} = ${r.toFixed(2)} (needs ${min})`);
            };
            for (const bg of SURFACES) {
                for (const fg of ["--foreground", "--muted-foreground", "--faint", "--brand-text"]) check(failures, fg, bg, 4.5);
                for (const fg of ["--brand", "--success", "--warning", "--danger", "--info"]) check(failures, fg, bg, 3);
                check(advisories, "--border-strong", bg, 3);
            }
            check(failures, "--brand-fg", "--brand", 4.5);
            check(failures, "--on-danger", "--danger", 4.5);
            for (const slot of SLOTS) {
                const lch = parseOklch(get(`--data-${slot}`));
                const bg = get("--background");
                if (!lch || !isHex(bg)) { failures.push(`${label}: --data-${slot} is not an oklch() token`); continue; }
                checks++;
                const r = ratio(toHexLin(oklchToLinear(...lch)), bg);
                if (r < 3) failures.push(`${label}: --data-${slot} on --background = ${r.toFixed(2)} (needs 3)`);
            }
        }
    }
}

// Separation of the 7 coloured slots; slots do not vary by tone or accent, so one pass per theme.
const MIN_DE = 0.08;
for (const dark of [false, true]) {
    const get = resolve("warm", ACCENTS[0], dark);
    const cols = SLOTS.slice(0, 7).map((n) => {
        const lch = parseOklch(get(`--data-${n}`));
        const lin = lch && oklchToLinear(...lch);
        if (!lin || lin.some((x) => x < -0.002 || x > 1.002)) failures.push(`${dark ? "dark" : "light"}: --data-${n} is missing or outside sRGB`);
        return { n, lin: (lin ?? [0, 0, 0]).map((x) => Math.min(1, Math.max(0, x))) };
    });
    for (const [mode, mx] of [["normal", null], ...Object.entries(MACHADO)]) {
        let worst = Infinity, pair = "";
        for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
            const f = (c) => linearToOklab(mx ? sim(c.lin, mx) : c.lin);
            const d = dist(f(cols[i]), f(cols[j]));
            checks++;
            if (d < worst) { worst = d; pair = `${cols[i].n}/${cols[j].n}`; }
            if (d < MIN_DE) failures.push(`${dark ? "dark" : "light"}/${mode}: --data-${cols[i].n} vs --data-${cols[j].n} dE ${d.toFixed(3)} (needs ${MIN_DE})`);
        }
        console.log(`Data colours ${dark ? "dark" : "light"}/${mode}: min dE ${worst.toFixed(3)} (${pair})`);
    }
}

console.log(`Contrast: ${checks} checks across ${TONES.length} tones x ${ACCENTS.length} accents x 2 themes.`);
if (advisories.length) {
    const uniq = [...new Set(advisories)];
    const groups = new Map();
    for (const a of uniq) {
        const m = a.match(/^(\S+): (--[\w-]+) on (--[\w-]+) = ([\d.]+)/);
        const key = `${m[2]} on ${m[3]}`;
        const g = groups.get(key) ?? { n: 0, min: Infinity, worst: "" };
        g.n++;
        if (+m[4] < g.min) Object.assign(g, { min: +m[4], worst: m[1] });
        groups.set(key, g);
    }
    console.log("\nAdvisory (does not fail), grouped:");
    for (const [k, g] of groups) console.log(`  ${k}: ${g.n} combinations under 3:1, worst ${g.min.toFixed(2)} (${g.worst})`);
}
if (failures.length) {
    const uniq = [...new Set(failures)];
    console.error(`\nFAIL: ${uniq.length}`);
    for (const f of uniq) console.error("  " + f);
    process.exit(1);
}
console.log("\nOK: all hard checks pass.");
