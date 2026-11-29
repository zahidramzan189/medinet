"use client";
import { ErrorState } from "@/components/ui/feedback";
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <main className="grid min-h-screen place-items-center"><ErrorState error={error} retry={reset} /></main>;
}
