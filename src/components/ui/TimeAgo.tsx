import { useEffect, useState } from "react";
import { timeAgo } from "../../lib/format";

export function TimeAgo({ ts }: { ts: number }) {
    const [, tick] = useState(0);
    useEffect(() => {
        const id = window.setInterval(() => tick((n) => n + 1), 30_000);
        return () => window.clearInterval(id);
    }, []);
    return <>{timeAgo(ts)}</>;
}