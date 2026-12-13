import { LIST_COLUMN_DEFAULTS, type ListColumnKey } from "../../stores/settingsStore";

/** Order of the resizable columns, left to right, between Name and the actions column. */
export const LIST_COLUMN_ORDER: ListColumnKey[] = ["size", "share", "items", "change", "modified", "type"];

const ACTIONS_WIDTH = 32;
const NAME_MIN = 160;

/** One grid template for the header and every row: Name, then the saved column widths, then Actions. */
export function listGridTemplate(widths: Record<ListColumnKey, number>): string {
    const cols = LIST_COLUMN_ORDER.map((k) => `${widths[k] ?? LIST_COLUMN_DEFAULTS[k]}px`);
    return `minmax(${NAME_MIN}px,1fr) ${cols.join(" ")} ${ACTIONS_WIDTH}px`;
}

/** Column count for aria-colcount: Name, the resizable columns, Actions. */
export const LIST_COLUMN_COUNT = LIST_COLUMN_ORDER.length + 2;
