import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"
import { Loader2 } from "lucide-react"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-body font-medium whitespace-nowrap transition-[background-color,filter,color,scale] duration-100 ease-[var(--ease-out)] outline-none active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:brightness-110 active:brightness-95",
        danger: "bg-danger-fill text-on-danger hover:brightness-110 active:brightness-95",
        destructive:
          "border bg-transparent text-danger hover:bg-danger/10",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "border bg-secondary text-secondary-foreground hover:bg-surface-3",
        ghost:
          "text-text-muted hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 px-3 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-meta has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-2 rounded-md px-3 text-meta has-[>svg]:px-2",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  pending = false,
  icon,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Shows a spinner in the icon slot, keeps the label, sets aria-busy and disables the button. */
    pending?: boolean
    /** Leading icon; replaced by a spinner while pending. */
    icon?: React.ReactNode
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {pending ? <Loader2 className="animate-spin spin-always" aria-hidden /> : icon}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
