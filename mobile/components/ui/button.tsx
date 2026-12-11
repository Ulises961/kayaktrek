import { cva, type VariantProps } from "class-variance-authority"
import * as React from "react"
import { Pressable, type PressableProps } from "react-native"

import { cn } from "../../lib/cn"
import { Text } from "./text"

// `gap-2` lives on the base so an icon beside a label is spaced by the button itself.
// Without it every icon+label call site wrapped its own <Row>, which put the spacing
// decision in ~10 screens instead of here.
const buttonVariants = cva("flex-row items-center justify-center gap-2 rounded-md", {
  variants: {
    variant: {
      default: "bg-primary active:opacity-90",
      secondary: "bg-secondary active:opacity-90",
      // The call to action — bringing something into existence (a trip, a log, a
      // checklist item), never a save-existing-thing or a dialog confirm. Mirrors
      // web's `ctaButtonClass` (frontend/components/common/button-roles.ts); one role,
      // one colour, no exceptions.
      cta: "bg-cta active:opacity-90",
      // Live / under way — starting something that happens in real time (share position,
      // close the day). Mirrors web's `liveButtonClass`; ink on foam, since white is 3.3:1.
      live: "bg-foam active:opacity-90",
      // The confirm of a destructive step. Every labelled destructive trigger (delete,
      // remove, block, abort) is `destructive-outline` instead: web's is an outline that
      // fills red on hover, and a phone has no hover, so the red sits in the border and
      // label at rest and the fill tints on press.
      destructive: "bg-destructive active:opacity-90",
      "destructive-outline": "border border-destructive bg-background active:bg-destructive/10",
      // `bg-background`, not transparent — this mirrors web's outline
      // (`border bg-background shadow-xs`). Transparent made the button take whatever
      // it sat on, which on a white card left only the border to say it was a control.
      outline: "border border-border bg-background active:bg-muted",
      ghost: "bg-transparent active:bg-muted",
      // Mirrors web's `link` role: a text action that still wants a button's hit area
      // and disabled handling. Its absence is why link-styled actions were hand-rolled
      // as `<Text onPress>` with no touch target and no disabled state.
      link: "bg-transparent active:opacity-70",
    },
    size: {
      // 44px is both platforms' minimum tap target, so the scale starts a step above
      // web's h-9 default rather than matching it pixel for pixel.
      default: "h-11 px-4",
      sm: "h-9 px-3",
      lg: "h-12 px-6",
      // Square, for a button whose whole content is one icon. `sm`-with-an-icon used
      // to stand in for these and rendered a rectangle.
      icon: "h-11 w-11 px-0",
      "icon-sm": "h-9 w-9 px-0",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

const buttonTextVariants = cva("text-center font-medium", {
  variants: {
    variant: {
      default: "text-primary-foreground",
      secondary: "text-secondary-foreground",
      cta: "text-cta-foreground",
      live: "text-foam-foreground",
      destructive: "text-destructive-foreground",
      "destructive-outline": "text-destructive",
      outline: "text-foreground",
      ghost: "text-foreground",
      link: "text-primary underline",
    },
    size: {
      default: "text-base",
      sm: "text-sm",
      lg: "text-lg",
      icon: "text-base",
      "icon-sm": "text-sm",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

export interface ButtonProps
  extends Omit<PressableProps, "children">,
    VariantProps<typeof buttonVariants> {
  // Narrower than Pressable's own `children`, which also allows a
  // `(state) => ReactNode` render-prop form this wrapper doesn't support (it always
  // reads `children` directly as a value, never invokes it).
  children?: React.ReactNode
  className?: string
  textClassName?: string
  // Rendered before the label, spaced by the base `gap-2`. A slot rather than a child
  // because the child path wraps anything non-element in <Text>: passing an icon and a
  // string together makes `children` an array, which fails that check and puts a View
  // inside a Text. Every icon+label button used to hand-roll its own <Row> to dodge it.
  icon?: React.ReactNode
}

const Button = React.forwardRef<React.ComponentRef<typeof Pressable>, ButtonProps>(
  ({ className, textClassName, variant, size, disabled, icon, children, ...props }, ref) => (
    <Pressable
      ref={ref}
      disabled={disabled}
      // NativeWind has no `disabled:` variant to key off Pressable's own prop (that's
      // a CSS pseudo-class, not something RN exposes to the style engine), so a
      // disabled button rendered identically to an enabled one — this app had no
      // disabled-button treatment anywhere until now.
      className={cn(buttonVariants({ variant, size }), disabled && "opacity-50", className)}
      {...props}
    >
      {icon}
      {React.isValidElement(children) ? (
        children
      ) : children == null ? null : (
        // Not just a plain string: a multi-child JSX body (e.g. "Day {n}") compiles to
        // an array, which a bare `typeof children === "string"` check misses — see the
        // same fix's comment in chip.tsx for the RN crash that causes.
        <Text className={cn(buttonTextVariants({ variant, size }), textClassName)}>
          {children}
        </Text>
      )}
    </Pressable>
  ),
)
Button.displayName = "Button"

export { Button, buttonTextVariants, buttonVariants }
