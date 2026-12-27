"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useMessages } from "@/lib/i18n/client";

export function CopyButton({ text, name }: { text: string; name: string }) {
  const { t } = useMessages();
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };
  return (
    <Button variant="ghost" size="icon" aria-label={isCopied ? t.asset.copied : name} onClick={() => void copy()}>
      {isCopied ? <Check /> : <Copy />}
    </Button>
  );
}
