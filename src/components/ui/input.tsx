import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const field = "w-full min-w-0 rounded-md border border-input bg-background px-3 text-base placeholder:text-muted-foreground disabled:opacity-50 md:text-sm";

export const Input = ({ className, ...props }: ComponentProps<"input">) => <input data-slot="input" className={cn(field, "h-11", className)} {...props} />;

export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea data-slot="textarea" className={cn(field, "min-h-20 py-2", className)} {...props} />
);
