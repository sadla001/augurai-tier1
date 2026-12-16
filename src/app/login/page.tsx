// src/app/login/page.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronRight, ClipboardList, Eye, EyeOff, LandPlot, LoaderCircle, LockKeyhole, Phone } from "lucide-react";
import { Brand } from "@/components/brand";
import { InstallButton } from "@/components/install";
import { forgetWorkday } from "@/lib/workday";

const demos = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_LOCAL_DEMO === "1" ? [
  { role: "Owner", icon: LandPlot, phone: "9876543210", password: "owner123" },
  { role: "Supervisor", icon: ClipboardList, phone: "9876543211", password: "super123" },
] : [];

export default function LoginPage() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      forgetWorkday();
      const target = data.role === "OWNER" ? "/owner/dashboard" : "/supervisor/dashboard";
      router.push(target);
      router.refresh();
    } catch {
      setError("Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="signin">
      <div className="signin-art" aria-hidden="true" />
      <div className="signin-content">
        <div className="signin-brand flex items-center justify-between"><Brand /><InstallButton /></div>
        <h1>Welcome back</h1>
        <p className="muted mt-2">Sign in to your farm workspace.</p>
        <form onSubmit={handleSubmit} className="space-y-5 mt-8">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm" role="alert">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="phone" className="field-label">Phone number</label>
            <div className="signin-input">
            <Phone size={18} />
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter phone number"
              required
              disabled={loading}
            />
            </div>
          </div>
          <div>
            <label htmlFor="password" className="field-label">Password</label>
            <div className="signin-input">
            <LockKeyhole size={18} />
            <input
              id="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              disabled={loading}
            />
            <button type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? "Hide password" : "Show password"}>
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="primary w-full"
          >
            {loading ? <>Signing in… <LoaderCircle className="animate-spin" size={18} /></> : <>Sign in <ArrowRight size={18} /></>}
          </button>
        </form>
        {demos.length > 0 && <>
        <div className="demo-rule">Try a demo account</div>
        <div className="grid grid-cols-2 gap-3">
          {demos.map(({ role, phone: number, password: pass, icon: Icon }) => {
            const selected = phone === number && password === pass;
            return (
              <button key={role} className="demo-role" disabled={loading} aria-pressed={selected}
                onClick={() => { setPhone(number); setPassword(pass); setVisible(false); setError(""); }}>
                <Icon size={19} />{role}
                {selected ? <Check size={16} /> : <ChevronRight size={16} />}
              </button>
            );
          })}
        </div>
        <p className="text-center text-xs muted mt-3" aria-live="polite">
          {demos.some(d => d.phone === phone && d.password === password)
            ? "Demo details filled in. Select Sign in to continue." : "Choose a role to fill in the sign-in details."}
        </p>
        </>}
      </div>
    </main>
  );
}
