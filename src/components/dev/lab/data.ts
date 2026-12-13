/** Seeded folder tree shared by every lab sample. Sizes are bytes. */
export interface LabNode {
    name: string;
    size: number;
    children?: LabNode[];
    modified: string;
}

const GB = 1024 ** 3;
const MB = 1024 ** 2;

export const LAB_TREE: LabNode = {
    name: "C:\\Users\\alex",
    size: 0,
    modified: "2026-12-12",
    children: [
        {
            name: "Videos",
            size: 0,
            modified: "2026-12-10",
            children: [
                { name: "holiday-2025.mp4", size: 18.4 * GB, modified: "2026-01-04" },
                { name: "screen-captures", size: 9.2 * GB, modified: "2026-11-30", children: [
                    { name: "demo-take-1.mkv", size: 4.8 * GB, modified: "2026-11-30" },
                    { name: "demo-take-2.mkv", size: 3.1 * GB, modified: "2026-11-30" },
                    { name: "notes.txt", size: 2 * MB, modified: "2026-11-29" },
                ] },
                { name: "wedding.mov", size: 6.1 * GB, modified: "2025-08-19" },
            ],
        },
        {
            name: "Games",
            size: 0,
            modified: "2026-12-01",
            children: [
                { name: "Baldurs Gate 3", size: 122 * GB, modified: "2026-10-02" },
                { name: "Factorio", size: 4.4 * GB, modified: "2026-11-18" },
                { name: "Hades II", size: 14.6 * GB, modified: "2026-09-21" },
            ],
        },
        {
            name: "Documents",
            size: 0,
            modified: "2026-12-11",
            children: [
                { name: "taxes-2025.pdf", size: 38 * MB, modified: "2026-03-11" },
                { name: "thesis.docx", size: 12 * MB, modified: "2026-12-11" },
                { name: "scans", size: 1.7 * GB, modified: "2026-06-02" },
            ],
        },
        {
            name: "Pictures",
            size: 0,
            modified: "2026-12-05",
            children: [
                { name: "RAW", size: 21 * GB, modified: "2026-08-30" },
                { name: "exports", size: 6.3 * GB, modified: "2026-09-01" },
            ],
        },
        { name: "node_modules", size: 3.9 * GB, modified: "2026-12-12" },
        { name: "pagefile.sys", size: 8 * GB, modified: "2026-12-12" },
    ],
};

export function totalSize(n: LabNode): number {
    return n.children ? n.children.reduce((s, c) => s + totalSize(c), 0) : n.size;
}

export function formatBytes(b: number): string {
    if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(1)} GB`;
    if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(0)} MB`;
    return `${(b / 1024).toFixed(0)} KB`;
}
