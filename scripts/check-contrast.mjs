// Contrast check for every tone x accent x theme, read straight from src/index.css.
// Hard checks (exit 1): text >= 4.5:1, accents / status colours >= 3:1 on --background, --card and --default.
// Advisory (printed, never fails): control borders and file-category colours.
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

const failures = [];
const advisories = [];
let checks = 0;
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
            for (const cat of ["video", "image", "audio", "document", "archive", "code", "system", "executable", "database", "font", "game", "diskimage", "other"]) {
                const c = hsl(get(`--cat-${cat}`));
                const b = get("--background");
                if (c && isHex(b) && ratio(c, b) < 3 && accent === ACCENTS[0]) advisories.push(`${label}: --cat-${cat} on --background = ${ratio(c, b).toFixed(2)} (needs 3)`);
            }
        }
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
