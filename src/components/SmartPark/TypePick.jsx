import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { matchOption } from "@/lib/countries";

// A text box with suggestions for a fixed list (countries, US states):
// typing a full name, a code or an unambiguous start picks it.
export default function TypePick({ label, options, value, onChange, placeholder, id, big = false }) {
  const [text, setText] = useState(value?.name || "");
  useEffect(() => { setText(value?.name || ""); }, [value?.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (t) => {
    if (!t.trim()) { onChange(null); setText(""); return; }
    const m = matchOption(options, t);
    if (m) { onChange(m); setText(m.name); } else setText(value?.name || "");
  };
  return (
    <label className={`flex min-w-0 flex-1 flex-col ${big ? "gap-1 text-xs font-medium text-neutral-300" : "gap-0.5 text-[10px] uppercase tracking-wider text-neutral-500"}`}>
      {label}
      <span className="relative">
        <input
          list={id} value={text} placeholder={placeholder} aria-label={label}
          onChange={(e) => {
            setText(e.target.value);
            const m = options.find((o) => o.name.toLowerCase() === e.target.value.trim().toLowerCase());
            if (m) onChange(m);
          }}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(e.currentTarget.value); e.currentTarget.blur(); } }}
          className={`w-full rounded-md border border-neutral-700 bg-neutral-900 pl-2 pr-6 normal-case ${big ? "py-2.5 text-sm" : "py-1.5 text-xs"} tracking-normal text-white placeholder:text-neutral-500 focus:border-brand-400 focus:outline-none`}
        />
        {value && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(null); setText(""); }} aria-label={`Clear ${label}`} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white"><X className="h-3 w-3" /></button>}
      </span>
      <datalist id={id}>{options.map((o) => <option key={o.code} value={o.name} />)}</datalist>
    </label>
  );
}
