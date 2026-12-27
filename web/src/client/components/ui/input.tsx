import type * as React from "react";
import { cn } from "@/client/lib/utils";

const field = "w-full rounded-md border border-control bg-bg px-3 text-base sm:text-sm placeholder:text-muted disabled:opacity-60";

export const Input = ({ className, ...props }: React.ComponentProps<"input">) => (
  <input className={cn(field, "h-10", className)} {...props} />
);

export const Textarea = ({ className, ...props }: React.ComponentProps<"textarea">) => (
  <textarea className={cn(field, "min-h-20 py-2", className)} {...props} />
);
