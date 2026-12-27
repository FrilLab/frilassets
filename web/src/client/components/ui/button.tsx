import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/client/lib/utils";

const buttonVariants = cva(
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
  {
    variants: {
      variant: {
        default: "bg-text text-bg hover:opacity-85",
        outline: "border border-control bg-bg hover:bg-surface",
        ghost: "hover:bg-surface",
        destructive: "border border-danger text-danger hover:bg-surface",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

interface ButtonProps extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, asChild = false, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return <Component {...(asChild ? {} : { type: "button" })} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
