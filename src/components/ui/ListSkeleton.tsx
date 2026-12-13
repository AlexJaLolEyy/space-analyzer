import { Skeleton } from "@/components/ui/skeleton";

/** 20 rows of 28 px, each with icon, name and size cells, like a loaded list. */
export function ListSkeleton({ rows = 20, bare = false }: { rows?: number; bare?: boolean }) {
    return (
        <div className={bare ? undefined : "surface-card overflow-hidden"} aria-busy="true">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="h-7 grid grid-cols-[1.25rem_minmax(0,1fr)_5rem] items-center gap-3 px-3">
                    <Skeleton className="size-4 rounded-sm" />
                    <Skeleton className="h-3" style={{ width: `${40 + ((i * 17) % 40)}%` }} />
                    <Skeleton className="h-3 justify-self-end w-14" />
                </div>
            ))}
        </div>
    );
}
