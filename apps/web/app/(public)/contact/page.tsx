"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail, Phone } from "lucide-react";
import { ContentPage } from "@/components/layout/ContentPage";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";

const schema = z.object({ name: z.string().min(2, "Enter your name"), email: z.string().email("Enter a valid email"), subject: z.string().min(3, "Add a subject"), message: z.string().min(10, "Tell us a bit more (10+ characters)") });

export default function Contact() {
  const toast = useToast();
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = f.handleSubmit(async (v) => {
    try { const r = await api<{ message: string }>("/users/contact", { method: "POST", body: v }); toast.success(r.message); f.reset(); } catch (e) { toast.error(e); }
  });
  return (
    <ContentPage eyebrow="Contact" title="We're here to help" intro="Questions about the platform, a pharmacy listing or a reservation? Send us a message.">
      <div className="grid gap-8 md:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          <div className="card flex items-center gap-3 p-5"><Mail className="text-electric" /><div><p className="text-sm text-navy-900/60">Email</p><p className="font-semibold">support@medinet.local</p></div></div>
          <div className="card flex items-center gap-3 p-5"><Phone className="text-electric" /><div><p className="text-sm text-navy-900/60">Medical emergency</p><p className="font-semibold">Call 1122</p></div></div>
          <p className="text-sm text-navy-900/60">We can&apos;t answer medical questions. Please consult a doctor or pharmacist.</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Your name" {...f.register("name")} error={f.formState.errors.name?.message} />
            <Input label="Email" type="email" {...f.register("email")} error={f.formState.errors.email?.message} />
          </div>
          <Input label="Subject" {...f.register("subject")} error={f.formState.errors.subject?.message} />
          <Textarea label="Message" {...f.register("message")} error={f.formState.errors.message?.message} />
          <Button type="submit" loading={f.formState.isSubmitting}>Send message</Button>
        </form>
      </div>
    </ContentPage>
  );
}
