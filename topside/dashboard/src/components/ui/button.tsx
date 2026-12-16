import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  // Rounded but not pill shaped. At least 48 px tall: fingers on the boat are wet and the deck moves.
  "group/button inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] border font-semibold whitespace-nowrap transition-colors outline-none select-none disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        // Cyan: the main action on a screen (Begin preflight, Start dive).
        default: "border-signal bg-signal text-on-signal hover:bg-cyan-300 hover:border-cyan-300 active:bg-cyan-500",
        secondary: "border-white/20 bg-white/[0.04] text-ink hover:bg-white/[0.08] active:bg-white/[0.12]",
        outline: "border-white/20 bg-transparent text-ink hover:bg-white/[0.06] active:bg-white/[0.12]",
        ghost: "border-transparent bg-transparent text-ink-2 hover:text-ink hover:bg-white/5",
        destructive: "border-status-critical bg-status-critical text-on-critical",
        link: "border-transparent text-signal underline-offset-4 hover:underline",
      },
      size: {
        default: "h-12 gap-2 px-4 text-base",
        sm: "h-12 gap-2 px-3 text-sm",
        xs: "h-12 gap-1.5 px-3 text-sm",
        lg: "h-12 gap-2 px-5 text-base",
        icon: "size-12",
        "icon-xs": "size-12",
        "icon-sm": "size-12",
        "icon-lg": "size-14",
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
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
