import { cn } from "@/lib/utils";

/** The name changes to FrilLab and back once, like the other FrilLab products. It stays still with reduced motion. */
export const Wordmark = ({ className, loading }: { className?: string; loading?: "lazy" }) => (
  <img src="/frilassets.svg" alt="FrilAssets" width={424} height={100} loading={loading} className={cn("h-8 w-auto", className)} />
);
