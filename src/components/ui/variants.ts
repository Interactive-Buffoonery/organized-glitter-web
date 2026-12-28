/**
 * Component variant utilities for ui components
 * @author @serabi
 * @created 2025-07-29
 */

import { cva } from 'class-variance-authority';

/**
 * Canonical underlined text-link class for low-priority inline and footer actions
 * (Show more, Load more, Clear filters, inline Save/Cancel).
 */
export const textLinkActionClass =
  'text-foreground decoration-primary/50 hover:decoration-primary focus-visible:ring-ring/50 inline-flex min-h-11 items-center text-sm font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all outline-none active:scale-[0.98] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
        outline:
          'border bg-background shadow-xs hover:bg-secondary hover:text-secondary-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 dark:hover:text-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost:
          'hover:bg-secondary hover:text-secondary-foreground dark:hover:bg-accent/50 dark:hover:text-foreground',
        link: 'text-link underline-offset-4 hover:underline',
        glass:
          'border border-[hsl(var(--glass-border))] bg-[hsl(var(--glass-bg))] text-foreground shadow-[inset_0_1px_0_hsl(var(--glass-highlight)),0_2px_8px_rgba(0,0,0,0.08)] backdrop-blur-xl backdrop-saturate-150 hover:bg-[hsl(var(--glass-bg))] hover:shadow-[inset_0_1px_0_hsl(var(--glass-highlight)),0_4px_14px_rgba(0,0,0,0.12)] hover:brightness-110 dark:shadow-[inset_0_1px_0_hsl(var(--glass-highlight)),0_4px_14px_rgba(0,0,0,0.3)]',
        'glass-destructive':
          'border border-destructive/40 bg-destructive text-destructive-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25),0_2px_8px_rgba(0,0,0,0.15)] backdrop-blur-xl backdrop-saturate-150 hover:bg-destructive/90 hover:shadow-[inset_0_1px_0_hsl(0_0%_100%/0.3),0_4px_14px_rgba(0,0,0,0.22)] focus-visible:ring-destructive/30',
      },
      size: {
        default: 'h-9 px-4 py-2 data-has-icon:px-3',
        xs: 'h-6 gap-1 rounded-md px-2 text-xs data-has-icon:px-1.5 [&_svg:not([class*=size-])]:size-3',
        sm: 'h-8 gap-1.5 rounded-md px-3 data-has-icon:px-2.5',
        lg: 'h-10 rounded-md px-6 data-has-icon:px-4',
        touch: 'h-11 rounded-md px-5 data-has-icon:px-4',
        icon: 'size-9',
        'icon-xs': 'size-6 rounded-md [&_svg:not([class*=size-])]:size-3',
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
        'icon-touch': 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);
