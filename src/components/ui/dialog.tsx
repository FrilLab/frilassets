"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogTitle = ({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) => (
  <DialogPrimitive.Title data-slot="dialog-title" className={cn("min-w-0 truncate font-semibold", className)} {...props} />
);

const SIDES = {
  center: "inset-4 m-auto rounded-lg border",
  /** shadcn/ui Sheet: the same dialog, attached to an edge. */
  right: "inset-y-0 right-0 w-80 max-w-[85vw] border-l",
  bottom: "inset-x-0 bottom-0 max-h-[85svh] rounded-t-lg border-t",
};

type ContentProps = Omit<ComponentProps<typeof DialogPrimitive.Content>, "title"> & {
  title: string;
  closeLabel: string;
  side?: keyof typeof SIDES;
  /** Extra controls next to the close button. */
  actions?: React.ReactNode;
};

export const DialogContent = ({ title, closeLabel, side = "center", actions, className, children, ...props }: ContentProps) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50" />
    <DialogPrimitive.Content
      data-slot="dialog-content"
      aria-describedby={undefined}
      className={cn("fixed z-50 flex flex-col bg-background", SIDES[side], className)}
      {...props}
    >
      <div className="flex items-center gap-2 border-b py-2 pr-2 pl-5">
        <DialogTitle className="flex-1">{title}</DialogTitle>
        {actions}
        <DialogClose asChild>
          <Button variant="ghost" size="icon" aria-label={closeLabel}>
            <X />
          </Button>
        </DialogClose>
      </div>
      {children}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
);
