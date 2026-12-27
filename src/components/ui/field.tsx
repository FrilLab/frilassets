import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Field = ({ label, className, children }: { label: string; className?: string; children: ReactNode }) => (
  // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- The control is passed as a child.
  <label className={cn("grid content-start gap-1.5 text-sm font-medium [&>:not(span:first-child)]:font-normal", className)}>
    <span>{label}</span>
    {children}
  </label>
);
