import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Badge = ({ className, ...props }: ComponentProps<"span">) => (
  <span data-slot="badge" className={cn("inline-flex w-fit shrink-0 items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap", className)} {...props} />
);
