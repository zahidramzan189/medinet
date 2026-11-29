"use client";
import { forwardRef, useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

const base = "w-full rounded-xl border border-slate-300/80 bg-white px-3.5 text-sm text-navy-900 shadow-sm placeholder:text-slate-400 transition focus:border-electric focus:ring-4 focus:ring-electric/15 outline-none disabled:bg-slate-50";

export function Field({ label, error, hint, children, htmlFor, required }: { label: string; error?: string; hint?: string; children: React.ReactNode; htmlFor?: string; required?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700">{label}{required && <span className="text-danger"> *</span>}</label>
      {children}
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-navy-900/50">{hint}</p> : null}
    </div>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: string; icon?: React.ReactNode };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, icon, className, id, required, ...p }, ref) {
  const auto = useId();
  const iid = id || auto;
  const el = (
    <div className="relative">
      {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-900/40">{icon}</span>}
      <input ref={ref} id={iid} aria-invalid={!!error} required={required} className={cn(base, "h-11", icon && "pl-10", error && "border-danger", className)} {...p} />
    </div>
  );
  return label ? <Field label={label} error={error} hint={hint} htmlFor={iid} required={required}>{el}</Field> : el;
});

export const PasswordInput = forwardRef<HTMLInputElement, InputProps>(function PasswordInput({ label, error, hint, className, id, ...p }, ref) {
  const [show, setShow] = useState(false);
  const auto = useId();
  const iid = id || auto;
  return (
    <Field label={label || "Password"} error={error} hint={hint} htmlFor={iid}>
      <div className="relative">
        <input ref={ref} id={iid} type={show ? "text" : "password"} aria-invalid={!!error} className={cn(base, "h-11 pr-11", error && "border-danger", className)} {...p} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-navy-900/50 hover:text-electric">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </Field>
  );
});

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string; options: { value: string | number; label: string }[]; placeholder?: string };
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, error, options, placeholder, className, id, ...p }, ref) {
  const auto = useId();
  const iid = id || auto;
  const el = (
    <select ref={ref} id={iid} className={cn(base, "h-11 pr-8", error && "border-danger", className)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  return label ? <Field label={label} error={error} htmlFor={iid}>{el}</Field> : el;
});

type TAProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string };
export const Textarea = forwardRef<HTMLTextAreaElement, TAProps>(function Textarea({ label, error, className, id, ...p }, ref) {
  const auto = useId();
  const iid = id || auto;
  const el = <textarea ref={ref} id={iid} className={cn(base, "min-h-[110px] py-3", error && "border-danger", className)} {...p} />;
  return label ? <Field label={label} error={error} htmlFor={iid}>{el}</Field> : el;
});

export const Checkbox = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode }>(function Checkbox({ label, className, ...p }, ref) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2.5 text-sm text-navy-900/80", className)}>
      <input ref={ref} type="checkbox" className="h-4 w-4 rounded border-navy-900/20 text-electric focus:ring-electric" {...p} />{label}
    </label>
  );
});
