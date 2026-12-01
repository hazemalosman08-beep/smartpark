import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Home, Info, LogOut } from "lucide-react";
import TypePick from "@/components/SmartPark/TypePick";
import { COUNTRIES, countryByCode } from "@/lib/countries";
import { STATES, stateByCode } from "@/lib/usStates";
import { getAccount, onAccountChange, saveAccount, signOut, validateProfile } from "@/lib/account";

const field = "w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-brand-400 focus:outline-none";

function Row({ label, hint, error, children }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-xs font-medium text-neutral-300">{label}</span>}
      {children}
      {error ? <span className="text-xs text-rose-300">{error}</span> : hint ? <span className="text-[11px] text-neutral-500">{hint}</span> : null}
    </div>
  );
}

// Sign up (or edit your account): who you are, where you park, whether you
// have a permit. Saved on this device until email sign-in is connected.
export default function Account() {
  const navigate = useNavigate();
  const [account, setAccount] = useState(() => getAccount());
  useEffect(() => onAccountChange(() => setAccount(getAccount())), []);
  const [form, setForm] = useState(() => account || { username: "", name: "", country: "", state: "", permit: false });
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch })); setSaved(false);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };
  const editing = Boolean(account);

  const submit = (e) => {
    e.preventDefault();
    const errs = validateProfile(form, { countries: COUNTRIES, states: STATES });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    saveAccount({ ...account, ...form });
    if (editing) setSaved(true); else navigate("/");
  };

  return (
    <div className="min-h-screen bg-[#0b111b] text-white">
      <header className="flex items-center gap-3 border-b border-white/[0.06] px-3 py-2 sm:px-4">
        <Link to="/" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-neutral-200 ring-1 ring-white/10 hover:bg-white/5"><ArrowLeft className="h-3.5 w-3.5" /> Back</Link>
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-500 text-base font-extrabold">P</span>
        <span className="text-[15px] font-semibold tracking-tight">SmartPark</span>
      </header>
      <main className="mx-auto w-full max-w-lg px-4 py-8 sm:py-14">
        <form onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-2xl border border-white/[0.08] bg-neutral-900/70 p-5 shadow-2xl sm:p-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{editing ? "Your account" : "Create your account"}</h1>
            <p className="mt-2 text-sm text-neutral-400">{editing ? `Signed in as @${account.username}.` : "So SmartPark can search where you are and pick lots you're allowed to park in."}</p>
          </div>

          <Row label="Username" error={errors.username} hint="3–20 characters: letters, numbers, _ and .">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500">@</span>
              <input value={form.username} onChange={(e) => set({ username: e.target.value.toLowerCase().replace(/\s/g, "") })} autoComplete="username"
                placeholder="your_name" aria-label="Username" className={`${field} pl-7`} disabled={editing} />
            </div>
          </Row>
          <Row label="Name (optional)" error={errors.name}>
            <input value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="name" placeholder="What should we call you?" aria-label="Name" className={field} />
          </Row>

          <div className="flex flex-col gap-4 border-t border-white/[0.06] pt-5">
            <Row error={errors.country}>
              <TypePick id="acc-countries" label="What country do you live in?" placeholder="Type or pick a country" options={COUNTRIES} big
                value={countryByCode(form.country)} onChange={(c) => set({ country: c?.code || "", state: c?.code === "US" ? form.state : "" })} />
            </Row>
            {form.country === "US" && (
              <Row error={errors.state}>
                <TypePick id="acc-states" label="Which state?" placeholder="Type or pick a state" options={STATES} big
                  value={stateByCode(form.state)} onChange={(s) => set({ state: s?.code || "" })} />
              </Row>
            )}
            <p className="-mt-2 text-[11px] text-neutral-500">Place searches start in your {form.country === "US" ? "state" : "country"}; you can change it any time on the map.</p>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-3 ring-1 ring-white/[0.08]">
            <input type="checkbox" checked={form.permit} onChange={(e) => set({ permit: e.target.checked })} className="h-4 w-4 accent-brand-500" />
            <span className="text-sm">
              <span className="font-medium">I have a parking permit</span>
              <span className="block text-[11px] text-neutral-400">Permit lots are then included when we pick where you park.</span>
            </span>
          </label>

          {editing && (
            <div className="flex items-start gap-2 rounded-lg bg-white/[0.03] px-3 py-2.5 text-sm ring-1 ring-white/[0.08]">
              <Home className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
              {account.home
                ? <span>Home campus: <b>{account.home.name}</b>. The app opens there. <button type="button" className="text-brand-300 underline" onClick={() => saveAccount({ ...account, home: null })}>Remove</button></span>
                : <span className="text-neutral-400">No home campus yet. Open your campus on the map and press <b className="text-neutral-200">Make home</b>.</span>}
            </div>
          )}

          <p className="flex items-start gap-2 rounded-lg bg-brand-500/[0.08] px-3 py-2.5 text-[12px] text-brand-100 ring-1 ring-brand-400/25">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            For now your account is saved on this device only, with no password. Signing in with email on any device is coming next.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-400">
              {editing ? <><Check className="h-4 w-4" /> Save changes</> : "Create account"}
            </button>
            {saved && <span className="text-sm text-green-300">Saved</span>}
            {editing && (
              <button type="button" onClick={() => { signOut(); navigate("/"); }} className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-neutral-300 ring-1 ring-white/10 hover:bg-white/5">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
