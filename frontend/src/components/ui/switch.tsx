import * as React from "react"
import * as SwitchPrimitives from "@radix-ui/react-switch"
import { cn } from "@/lib/utils"

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, style, ...props }, ref) => {
  return (
    <SwitchPrimitives.Root
      className={cn(
        "peer relative inline-flex h-10 w-20 shrink-0 cursor-pointer items-center rounded-full transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 p-1",
        className
      )}
      style={{
        outline: 'none',
        boxShadow: 'none',
        backgroundColor: props.checked ? '#4ade80' : '#374151',
        ...style
      }}
      {...props}
      ref={ref}
    >
      <SwitchPrimitives.Thumb
        className="pointer-events-none block h-8 w-8 rounded-full bg-white shadow-lg transition-transform duration-200"
        style={{
          transform: props.checked ? 'translateX(40px)' : 'translateX(0px)'
        }}
      />
    </SwitchPrimitives.Root>
  )
})
Switch.displayName = SwitchPrimitives.Root.displayName

export { Switch }
