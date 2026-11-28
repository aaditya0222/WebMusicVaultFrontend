"use client";
import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

interface LinkPendingProps {
  /**
   * inline  → small spinner next to the link's label (auth links, back links)
   * overlay → dims + spinner over the whole card (playlist cards)
   */
  variant?: "inline" | "overlay";
  /** Screen-reader label while the navigation is pending. */
  label?: string;
}

/**
 * Navigation feedback for the `<Link>` that contains it.
 *
 * `useLinkStatus()` reports "pending" the moment the click starts — *before*
 * the server has answered — so this covers the dead gap where `loading.tsx`
 * cannot help (the fallback is streamed by the server, so it can't exist until
 * the server responds).
 *
 * Must be rendered INSIDE a `<Link>`; outside one the context is idle and this
 * renders nothing. `pointer-events-none` keeps the overlay click-through.
 */
export function LinkPending({
  variant = "inline",
  label = "Loading",
}: LinkPendingProps) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  if (variant === "overlay") {
    return (
      <span className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] bg-black/40">
        <Loader2 className="w-5 h-5 animate-spin text-white" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }

  return (
    <>
      <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </>
  );
}
