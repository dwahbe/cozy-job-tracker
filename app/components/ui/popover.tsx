'use client';

// From shadcn/ui, restyled with this app's colours.
import { cn } from 'cn';
import { Popover as PopoverPrimitive } from 'radix-ui';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  className,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align="start"
        sideOffset={4}
        collisionPadding={8}
        className={cn(
          'ui-pop z-[100] rounded-xl border border-border bg-surface-solid text-foreground shadow-lg outline-hidden',
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
