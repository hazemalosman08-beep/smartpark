import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Camera, Globe2, Map, MonitorSmartphone, Navigation } from "lucide-react";
import InstallButton from "@/components/SmartPark/InstallButton";
import { getAccount, onAccountChange } from "@/lib/account";
import { getStaff, onStaffChange } from "@/lib/staffAuth";

// Two audiences (to become two apps): drivers, and the complex's staff, who
// set up cameras and attach their live feeds to the lots.
export const ROLES = {
  driver: [{ key: "world", label: "Map", icon: Globe2 }],
  staff: [
    { key: "explore", label: "Map", icon: Globe2 },
    { key: "staff", label: "Camera lots", icon: Building2 },
    { key: "camera", label: "Cameras", icon: Camera },
    { key: "lot", label: "Lot plan", icon: Map },
    { key: "driver", label: "Guide screen", icon: MonitorSmartphone },
  ],
};
export const roleOf = (tab) => (tab === "campus" || tab === "world" ? "driver" : "staff");

export default function TopBar({ tab, setTab, status }) {
  const role = roleOf(tab);
  const [account, setAccount] = useState(() => getAccount());
  useEffect(() => onAccountChange(() => setAccount(getAccount())), []);
  const [staffUser, setStaffUser] = useState(() => getStaff());
  useEffect(() => onStaffChange(setStaffUser), []);
  return (
    <header className="sticky top-0 z-40 max-w-full overflow-x-clip border-b border-white/[0.06] bg-[#0b111b]/90 backdrop-blur">
      <div className="flex items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-500 text-base font-extrabold text-white shadow-[0_0_0_1px_rgba(255,255,255,0.15)_inset]">P</span>
          <h1 className="hidden text-[15px] font-semibold tracking-tight text-white min-[400px]:block">SmartPark</h1>
        </div>
        <div className="ml-1 flex rounded-full bg-white/[0.05] p-0.5 text-xs font-medium ring-1 ring-white/[0.08]" role="tablist" aria-label="Who is using the app">
          {[["driver", "Drivers", "world"], ["staff", "Staff", "explore"]].map(([r, label, first]) => (
            <button key={r} role="tab" aria-selected={role === r} onClick={() => role !== r && setTab(first)}
              className={`rounded-full px-3 py-1 transition-colors ${role === r ? "bg-white text-neutral-950" : "text-neutral-300 hover:text-white"}`}>{label}</button>
          ))}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <InstallButton />
          <Link to="/find" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-200 ring-1 ring-white/10 hover:bg-white/5">
            <Navigation className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Find my car</span>
          </Link>
          {role === "staff" && staffUser ? (
            <Link to="/staff-account" title={staffUser.email} aria-label="Staff account"
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-brand-100 ring-1 ring-brand-400/40 hover:bg-brand-500/15">
              {staffUser.role === "owner" ? "Owner" : "Staff"} · <span className="max-w-[120px] truncate">{staffUser.name || staffUser.email}</span>
            </Link>
          ) : account ? (
            <Link to="/account" title={`@${account.username}`} aria-label="Your account"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-500/20 text-sm font-semibold uppercase text-brand-100 ring-1 ring-brand-400/40 hover:bg-brand-500/30">
              {(account.name || account.username)[0]}
            </Link>
          ) : (
            <Link to="/account" className="whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-neutral-950 hover:bg-neutral-200">Sign up</Link>
          )}
        </div>
      </div>
      {(
        <div className="flex items-center gap-3 overflow-x-auto px-3 pb-2 sm:px-4">
          <nav className="flex shrink-0 items-center gap-1" aria-label="Views">
            {ROLES[role].map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} aria-current={tab === t.key ? "page" : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  tab === t.key ? "bg-brand-500/15 text-brand-200 ring-1 ring-brand-400/40" : "text-neutral-400 hover:bg-white/5 hover:text-white"}`}>
                <t.icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            ))}
          </nav>
          {role === "staff" && status && <span className="whitespace-nowrap text-[11px] text-neutral-500">{status}</span>}
        </div>
      )}
    </header>
  );
}
