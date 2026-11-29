"use client";
import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";

export default function Feedback() {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!rating || message.length < 5) { toast.error("Choose a rating and write a few words"); return; }
    setBusy(true);
    try { await api("/users/me/complaints", { method: "POST", body: { category: "feedback", subject: subject || `Platform feedback (${rating}/5)`, message: `Rating: ${rating}/5\n\n${message}` } }); toast.success("Thank you for your feedback!"); setRating(0); setMessage(""); setSubject(""); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Share feedback" subtitle="Tell us how MediNet is working for you" />
      <Card className="grid max-w-3xl gap-6 md:grid-cols-[1fr_200px]">
        <div className="space-y-4">
          <div><p className="mb-2 text-sm font-medium">How would you rate MediNet?</p>
            <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}><Star className={`h-9 w-9 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-navy-900/20"}`} /></button>)}</div></div>
          <Input label="Subject (optional)" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <Textarea label="Your feedback" value={message} onChange={(e) => setMessage(e.target.value)} />
          <Button onClick={send} loading={busy}>Send feedback</Button>
        </div>
      </Card>
    </>
  );
}
