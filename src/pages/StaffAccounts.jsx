import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Copy, LogOut, UserPlus, X } from "lucide-react";
import StaffLogin from "@/components/SmartPark/StaffLogin";
import { getStaff, inviteStaff, listStaff, onStaffChange, refreshStaff, removeStaff, signOut } from "@/lib/staffAuth";

// The signed-in staff member's account; the owner also invites and removes staff here.
export default function StaffAccounts() {
  const [me, setMe] = useState(() => getStaff());
  useEffect(() => { refreshStaff(); return onStaffChange(setMe); }, []);
  const [list, setList] = useState(null);
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");
  const owner = me?.role === "owner";
  const load = useCallback(() => { if (owner) listStaff().then(setList, (e) => setError(e.message)); }, [owner]);
  useEffect(load, [load]);

  if (!me) return <StaffLogin title="Staff account" />;

  const add = async (e) => {
    e.preventDefault(); setError(""); setInvite(null);
    try { setInvite(await inviteStaff(email)); setEmail(""); load(); } catch (err) { setError(err.message); }
  };
  const remove = async (who) => {
    if (!window.confirm(`Remove ${who}? They are signed out everywhere.`)) return;
    try { await removeStaff(who); load(); } catch (err) { setError(err.message); }
  };
  return (
    <main className="min-h-screen bg-[#0b111b] px-4 py-6 text-white">
      <div className="mx-auto flex max-w-lg flex-col gap-4">
        <Link to="/explore" className="flex items-center gap-1.5 text-sm text-neutral-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> Staff map</Link>
        <section className="rounded-2xl bg-[#101826] p-4 ring-1 ring-white/10">
          <p className="text-xs uppercase tracking-wider text-neutral-400">Signed in</p>
          <p className="mt-1 text-sm font-semibold">{me.name ? `${me.name} · ` : ""}{me.email}</p>
          <p className="text-xs text-neutral-400">{owner ? "Owner: you can invite and remove staff." : "Staff"}</p>
          <button type="button" onClick={() => signOut()} className="mt-3 flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
        </section>
        {owner && (
          <section className="rounded-2xl bg-[#101826] p-4 ring-1 ring-white/10">
            <h2 className="text-sm font-semibold">Staff accounts</h2>
            <form onSubmit={add} className="mt-3 flex gap-2">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="their@email.com" aria-label="Staff email"
                className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:border-brand-400 focus:outline-none" />
              <button type="submit" className="flex items-center gap-1.5 rounded-md bg-brand-500 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-400"><UserPlus className="h-3.5 w-3.5" /> Invite</button>
            </form>
            {invite && (
              <div className="mt-3 rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-100 ring-1 ring-emerald-400/30" role="status">
                Send {invite.email} this invite code. It works once, for that email, until {new Date(invite.exp).toLocaleDateString()}:
                <div className="mt-2 flex items-center gap-2">
                  <code className="rounded bg-black/40 px-2 py-1 text-base font-semibold tracking-wider">{invite.code}</code>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(invite.code)} className="flex items-center gap-1 rounded px-2 py-1 ring-1 ring-white/20 hover:bg-white/5"><Copy className="h-3 w-3" /> Copy</button>
                </div>
                <p className="mt-2 text-emerald-200/80">They open SmartPark, tap Staff, choose “I have an invite”, and pick their own password.</p>
              </div>
            )}
            {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
            <ul className="mt-3 divide-y divide-white/5 text-sm">
              {(list?.staff || []).map((u) => (
                <li key={u.email} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate">{u.name ? `${u.name} · ` : ""}{u.email}</span>
                  <span className="text-[11px] text-neutral-400">{u.role === "owner" ? "Owner" : "Staff"}</span>
                  {u.role !== "owner" && <button type="button" onClick={() => remove(u.email)} aria-label={`Remove ${u.email}`} className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>}
                </li>
              ))}
              {(list?.invites || []).map((i) => (
                <li key={`i-${i.email}`} className="flex items-center gap-2 py-2 text-neutral-400">
                  <span className="min-w-0 flex-1 truncate">{i.email}</span>
                  <span className="text-[11px]">Invited · until {new Date(i.exp).toLocaleDateString()}</span>
                  <button type="button" onClick={() => remove(i.email)} aria-label={`Cancel invite for ${i.email}`} className="rounded p-1 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
