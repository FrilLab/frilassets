import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** shadcn/ui Native Select. The system picker works well with touch, keyboard and assistive technology. */
export const NativeSelect = ({ className, ...props }: ComponentProps<"select">) => (
  <span className={cn("relative inline-block", className)}>
    <select
      data-slot="native-select"
      className="h-11 w-full appearance-none truncate rounded-md border border-input bg-background pr-9 pl-3 text-base disabled:opacity-50 md:text-sm"
      {...props}
    />
    <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </span>
);
