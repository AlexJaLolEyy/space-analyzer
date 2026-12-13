import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Fades loaded content in over 150 ms where the skeleton stood. Mount it when data arrives. */
export function Reveal({ className, ...props }: ComponentProps<"div">) {
    return <div className={cn("animate-in fade-in-0 duration-150 ease-out", className)} {...props} />;
}
