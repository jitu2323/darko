"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, X } from "lucide-react";

export function DecisionButtons({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState("");

  async function decide(decision: "approved" | "rejected") {
    setBusy(decision);
    setError("");
    const res = await fetch(`/api/approvals/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed.");
      setBusy(null);
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <div className="flex gap-2">
        <button disabled={!!busy} onClick={() => decide("approved")} className="inline-flex items-center gap-2 rounded-xl bg-emerald-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
          {busy === "approved" ? <LoaderCircle size={15} className="animate-spin" /> : <Check size={15} />} Approve
        </button>
        <button disabled={!!busy} onClick={() => decide("rejected")} className="inline-flex items-center gap-2 rounded-xl border border-rose-300/40 px-4 py-2 text-sm text-rose-200 disabled:opacity-50">
          {busy === "rejected" ? <LoaderCircle size={15} className="animate-spin" /> : <X size={15} />} Reject
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-amber-200">{error}</p>}
    </div>
  );
}