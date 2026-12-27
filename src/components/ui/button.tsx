import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/variants';
import { useIconPadding } from '@/components/ui/useIconPadding';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}

function Button({ className, variant, size, asChild = false, ref, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  const icon = useIconPadding(ref, props.children, asChild);

  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? undefined}
      data-size={size ?? undefined}
      className={cn(
        buttonVariants({ variant, size }),
        asChild && 'pointer-coarse:min-h-11 pointer-coarse:min-w-11',
        className
      )}
      {...props}
      {...icon}
    />
  );
}

export { Button };
