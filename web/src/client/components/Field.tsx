import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export const Field = ({ label, className, children }: { label: string; className?: string; children: ReactNode }) => (
  <label className={cn("grid content-start gap-1.5 text-sm font-medium [&>:not(span)]:font-normal", className)}>
    <span>{label}</span>
    {children}
  </label>
);
