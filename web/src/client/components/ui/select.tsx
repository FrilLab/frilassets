import type * as React from "react";
import { cn } from "@/client/lib/utils";

export const Select = ({ className, ...props }: React.ComponentProps<"select">) => (
  <select className={cn("h-10 rounded-md border border-control bg-bg px-3 text-base sm:text-sm disabled:opacity-60", className)} {...props} />
);
