import React, { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Lock } from "lucide-react";
import { joinStaff, setupOwner, signIn, staffStatus } from "@/lib/staffAuth";

const field = "w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-brand-400 focus:outline-none";

function Field({ label, hint, ...props }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-neutral-300">{label}</span>
      <input className={field} {...props} />
      {hint && <span className="text-[11px] text-neutral-500">{hint}</span>}
    </label>
  );
}

// Staff tools are for signed-in staff only. Three ways in: sign in, join with
// an invite code from the owner, or (once, by the owner) set up with the setup
// code kept in Netlify. The setup code also resets the owner's password.
export default function StaffLogin({ onBack, title = "Staff sign-in" }) {
  const [mode, setMode] = useState("signin"); // signin | join | setup
  const [status, setStatus] = useState(undefined); // undefined: loading, null: server not reachable
  const [form, setForm] = useState({ email: "", password: "", code: "", name: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    staffStatus().then((s) => { if (gone) return; setStatus(s); if (s && !s.ownerExists) setMode("setup"); });
    return () => { gone = true; };
  }, []);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setError(""); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      if (mode === "signin") await signIn(form.email, form.password);
      else if (mode === "join") await joinStaff(form.code, form.email, form.password, form.name);
      else await setupOwner(form.code, form.email, form.password, form.name);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const tabs = [["signin", "Sign in"], ["join", "I have an invite"], ["setup", status?.ownerExists ? "Owner reset" : "Owner setup"]];
  return (
    <main className="flex min-h-screen flex-1 items-start justify-center bg-[#0b111b] px-4 py-10 text-white sm:items-center">
      <div className="w-full max-w-sm">
        {onBack && (
          <button type="button" onClick={onBack} className="mb-4 flex items-center gap-1.5 text-sm text-neutral-300 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to the driver map
          </button>
        )}
        <div className="rounded-2xl bg-[#101826] p-5 shadow-2xl ring-1 ring-white/10">
          <div className="mb-4 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/20 text-brand-200 ring-1 ring-brand-400/40"><Lock className="h-4 w-4" /></span>
            <div>
              <h1 className="text-base font-semibold">{title}</h1>
              <p className="text-xs text-neutral-400">Staff tools need a staff account.</p>
            </div>
          </div>
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-white/[0.04] p-1 text-[11px] font-medium ring-1 ring-white/10" role="tablist">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError(""); }}
                className={`rounded-md px-1.5 py-1.5 ${mode === k ? "bg-white text-neutral-950" : "text-neutral-300 hover:text-white"}`}>{label}</button>
            ))}
          </div>
          {status === null && <p className="mb-3 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-400/30">Can&apos;t reach the SmartPark server, so staff can&apos;t sign in here. On the live site this works once STAFF_SETUP_CODE is set in Netlify.</p>}
          {mode === "setup" && status && !status.setupReady && (
            <p className="mb-3 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-amber-400/30">Owner setup isn&apos;t turned on yet. In Netlify: Site configuration → Environment variables → add <b>STAFF_SETUP_CODE</b> (a secret of 12+ characters), then redeploy.</p>
          )}
          <form onSubmit={submit} className="flex flex-col gap-3">
            {mode !== "signin" && (
              <Field label={mode === "join" ? "Invite code" : "Setup code"} value={form.code} onChange={set("code")} autoComplete="off" required
                placeholder={mode === "join" ? "ABCD-EFGH-JKMN" : ""} type={mode === "setup" ? "password" : "text"}
                hint={mode === "join" ? "From the owner. It works once, for your email, for 7 days." : status?.ownerExists ? "The STAFF_SETUP_CODE from Netlify. Use the owner's email to set a new password." : "The STAFF_SETUP_CODE you set in Netlify. This makes you the owner."} />
            )}
            {mode !== "signin" && <Field label="Your name" value={form.name} onChange={set("name")} autoComplete="name" />}
            <Field label="Email" type="email" value={form.email} onChange={set("email")} autoComplete="email" required />
            <Field label={mode === "signin" ? "Password" : "New password"} type="password" value={form.password} onChange={set("password")} required
              autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={mode === "signin" ? undefined : 10}
              hint={mode === "signin" ? undefined : "At least 10 characters."} />
            {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
            <button type="submit" disabled={busy}
              className="mt-1 flex items-center justify-center gap-1.5 rounded-md bg-brand-500 px-3 py-2.5 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-60">
              <KeyRound className="h-4 w-4" /> {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "join" ? "Create my staff account" : status?.ownerExists ? "Reset owner password" : "Create owner account"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
