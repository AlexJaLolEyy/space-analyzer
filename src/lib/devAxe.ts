/** Dev-only accessibility audit: runs axe-core after UI changes and logs serious or critical findings. */
export async function startAxe() {
    const axe = (await import("axe-core")).default;
    let timer: number | undefined;
    const run = () => {
        axe.run(document, { resultTypes: ["violations"] }).then((res) => {
            const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
            if (bad.length === 0) return;
            console.groupCollapsed(`[axe] ${bad.length} serious or critical issue(s)`);
            for (const v of bad) {
                console.warn(`${v.impact}: ${v.id} — ${v.help}`, v.nodes.map((n) => n.target.join(" ")));
            }
            console.groupEnd();
        });
    };
    const schedule = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(run, 1500);
    };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    schedule();
}
