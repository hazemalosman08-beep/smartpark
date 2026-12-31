import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, Heart, Building2, Car, Compass, Home, Layers, Menu, Minus, Plus, Route, Satellite, User, Users, X } from "lucide-react";
import { siteBuildings } from "@/lib/world/siteBuildings";
import { findBuildings, localIndex, mapBuildings, orchardBuildings } from "@/lib/world/buildingSearch";

// Keep the native map's search, lot selection, gestures and attribution. Only
// change its layout while this driver's phone viewport is active.
export default function MobileDriverMap({ api, doc, buildings, heights, actions, onBrowse, onSelect, canTest, hasPermits, onResetMaps }) {
  const [active, setActive] = useState(false);
  const [menu, setMenu] = useState("");
  const [query, setQuery] = useState(null);
  const [local, setLocal] = useState([]);
  const [scope, setScope] = useState("auto");
  const dialog = useRef(null);
  const map = api.map;
  const el = id => doc.getElementById(id);
  const search = el("query");
  const panel = el("panel");
  const form = el("search");
  const results = el("results");
  const tools = el("tools");
  const intro = el("intro");
  const fold = el("fold");
  const [holder] = useState(() => doc.createElement("div"));
  const [quick] = useState(() => doc.createElement("div"));
  const [count, setCount] = useState("");
  const [mode, setMode] = useState(api.state.mode);
  const [expanded, setExpanded] = useState(false);
  const matches = query?.trim() ? findBuildings(local, query, "all", map.getCenter().toArray(), 3) : [];
  const callbacks = useRef({});
  callbacks.current = { onSelect, matches, buildings, heights };
  const close = () => setMenu("");
  const hideSearch = () => {
    setQuery(null);
    results.hidden = true;
    search.blur();
  };
  useEffect(() => {
    const media = doc.defaultView.matchMedia("(max-width: 760px)");
    const change = () => { setActive(media.matches); close(); setQuery(null); };
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [doc]);

  useEffect(() => {
    if (!active) return undefined;
    const before = panel.classList.contains("compact");
    const label = search.getAttribute("aria-label");
    doc.body.classList.add("sp-phone");
    search.placeholder = "Search places or buildings";
    search.setAttribute("aria-label", search.placeholder);
    search.setAttribute("enterkeyhint", "search");
    holder.id = "sp-options";
    quick.id = "sp-matches";
    form.append(holder);
    holder.append(quick, results);
    if (doc.getElementById("detail").hidden) panel.classList.add("compact");
    // A selected lot must fit between the floating search and the sheet.
    // Only refit on selection or folding, never while the user pans or zooms.
    let lastFit, pendingFit;
    const sync = () => {
      const open = !panel.classList.contains("compact");
      const selected = doc.getElementById("detail").hidden ? null : api.selected;
      const fit = selected?.ring?.length ? selected.id + ":" + open : null;
      if (fit !== lastFit) {
        lastFit = fit;
        doc.defaultView?.cancelAnimationFrame(pendingFit);
        if (fit) pendingFit = doc.defaultView.requestAnimationFrame(() => {
          const xs = selected.ring.map(p => p[0]), ys = selected.ring.map(p => p[1]);
          const photo = doc.getElementById("photoTools");
          const top = Math.ceil((photo.hidden ? form : photo).getBoundingClientRect().bottom) + 12;
          const bottom = Math.ceil(doc.defaultView.innerHeight - panel.getBoundingClientRect().top) + 14;
          if (top + bottom + 85 > doc.defaultView.innerHeight) return;
          map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], {
            absolutePadding:true, padding:{ top, bottom, left:16, right:68 },
            maxZoom:20, pitch:api.state.mode === "aerial" ? 18 : 0, bearing:0, duration:380, linear:true,
          });
        });
      }
      setExpanded(open);
      fold.setAttribute("aria-expanded", String(open));
      fold.setAttribute("aria-label", open ? "Collapse parking" : "Expand parking");
      setCount(doc.getElementById("count").textContent.match(/\d+/)?.[0] || "");
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(panel, { attributes:true, attributeFilter:["class", "hidden"], childList:true, subtree:true });
    let start;
    const down = e => {
      if (e.target.closest("button")) return;
      start = e.clientY;
      intro.setPointerCapture?.(e.pointerId);
    };
    const up = e => {
      if (start == null) return;
      const delta = e.clientY - start;
      start = null;
      if (Math.abs(delta) < 7 || (Math.abs(delta) > 24 && (delta < 0) === panel.classList.contains("compact"))) fold.click();
    };
    const cancel = () => { start = null; };
    let current = true;
    const focus = () => {
      setQuery(search.value);
      const { buildings: rows, heights: h } = callbacks.current;
      let visible = [];
      try { visible = mapBuildings(map); } catch { /* tiles still loading */ }
      const initial = [...orchardBuildings(rows, h), ...siteBuildings, ...visible];
      setLocal(initial);
      localIndex().then(extra => { if (current) setLocal([...initial, ...extra]); }).catch(() => {});
    };
    const input = () => setQuery(search.value);
    const blur = () => { if (!form.contains(doc.activeElement)) setQuery(null); };
    const out = () => setTimeout(() => { if (current) blur(); }, 120);
    const submit = e => {
      const q = search.value.trim().toLowerCase();
      const b = callbacks.current.matches[0];
      if (b && q && (b.name.toLowerCase().includes(q) || (b.scope === "local" && q.includes(b.name.toLowerCase())) || /^(occ|wsu)\s/.test(q) || /^building [a-z]$/.test(q))
          && !results.querySelector(".highlight")) {
        e.stopImmediatePropagation();
        e.preventDefault();
        search.blur();
        callbacks.current.onSelect(b);
      }
      setQuery(null);
    };
    const dismiss = () => setQuery(null);
    intro.addEventListener("pointerdown", down);
    intro.addEventListener("pointerup", up);
    intro.addEventListener("pointercancel", cancel);
    search.addEventListener("focus", focus);
    search.addEventListener("input", input);
    form.addEventListener("focusout", out);
    form.addEventListener("submit", submit, true);
    results.addEventListener("click", dismiss);
    const padding = map.getPadding();
    map.resize();
    if (doc.getElementById("detail").hidden) map.setPadding({ top:78, right:58, bottom:105, left:12 });
    return () => {
      current = false;
      doc.defaultView?.cancelAnimationFrame(pendingFit);
      obs.disconnect();
      doc.body.classList.remove("sp-phone");
      search.placeholder = "Search places";
      search.setAttribute("aria-label", label);
      search.removeAttribute("enterkeyhint");
      fold.removeAttribute("aria-expanded");
      fold.removeAttribute("aria-label");
      form.append(results);
      holder.remove();
      panel.classList.toggle("compact", before && doc.getElementById("detail").hidden);
      intro.removeEventListener("pointerdown", down);
      intro.removeEventListener("pointerup", up);
      intro.removeEventListener("pointercancel", cancel);
      search.removeEventListener("focus", focus);
      search.removeEventListener("input", input);
      form.removeEventListener("focusout", out);
      form.removeEventListener("submit", submit, true);
      results.removeEventListener("click", dismiss);
      if (doc.defaultView) { map.setPadding(padding); map.resize(); }
    };
  }, [active, doc, api, map, search, results, form, panel, intro, fold, holder, quick]);

  useEffect(() => {
    if (!active) return undefined;
    const toggle = doc.getElementById("spaces");
    const original = toggle.checked;
    const update = () => {
      const show = scope === "always" || (scope === "auto" && (map.getZoom() >= 17 || !doc.getElementById("detail").hidden));
      if (toggle.checked !== show) {
        toggle.checked = show;
        toggle.dispatchEvent(new doc.defaultView.Event("change", { bubbles:true }));
      }
    };
    const obs = new MutationObserver(update);
    obs.observe(doc.getElementById("detail"), { attributes:true, attributeFilter:["hidden"] });
    map.on("zoomend", update);
    map.on("moveend", update);
    update();
    return () => {
      obs.disconnect();
      map.off("zoomend", update);
      map.off("moveend", update);
      toggle.checked = original;
      if (doc.defaultView) toggle.dispatchEvent(new doc.defaultView.Event("change"));
    };
  }, [active, scope, map, doc]);
  useEffect(() => {
    if (menu) dialog.current?.showModal();
    else dialog.current?.close();
  }, [menu]);
  if (!active) return null;

  const press = id => { close(); el(id)?.click(); };
  const action = fn => () => { close(); fn(); };
  const open = which => { hideSearch(); setMode(api.state.mode); setMenu(which); };
  const pick = b => { hideSearch(); onSelect(b); };
  const call = value => {
    const select = el("sp-host-nav").querySelector("select");
    select.value = value;
    select.dispatchEvent(new doc.defaultView.Event("change"));
  };
  return <>
    {createPortal(<button type="button" className="sp-menu" aria-label="SmartPark menu" onClick={() => open("menu")}><Menu /></button>, form)}
    {createPortal(<button type="button" className="sp-layer" aria-label="Map layers" onClick={() => open("layers")}><Layers /></button>, tools)}
    {createPortal(<div className="sp-handle" aria-hidden="true"><span />{!expanded && count && <b>{count} {count === "1" ? "lot" : "lots"}</b>}</div>, intro)}
    {createPortal(query !== null && <>
      {matches.map(b => <button type="button" key={b.name + b.centre} onClick={() => pick(b)}>
        <Building2 /><span><strong>{b.name}</strong><small>{b.detail}</small></span>
      </button>)}
      <button type="button" className="sp-browse" onClick={() => { hideSearch(); onBrowse(query); }}><Building2 />{query ? "Search all buildings" : "Browse campus buildings"}</button>
    </>, quick)}
    {createPortal(<dialog ref={dialog} id="sp-menu" aria-label={menu === "layers" ? "Map layers" : "SmartPark menu"} onCancel={close} onClick={e => { if (e.target === dialog.current) close(); }}>
      <div>
        <h2>{menu === "layers" ? "Map layers" : "SmartPark"}<button type="button" onClick={close} aria-label="Close menu"><X /></button></h2>
        {menu === "layers" ? <>
          <div className="sp-switch">{[["aerial","3D Map",Box],["satellite","Satellite",Satellite]].map(([id,name,Icon]) =>
            <button key={id} aria-pressed={mode === id} onClick={() => press(id)}><Icon />{name}</button>)}</div>
          <h3>Parking spaces</h3>
          <div className="sp-switch">{[["auto","Auto"],["always","Always"],["off","Off"]].map(([id,name]) =>
            <button key={id} aria-pressed={id === scope} onClick={() => setScope(id)}>{name}</button>)}</div>
          <p>Auto shows spaces when you zoom in or select a lot.</p>
          <div className="sp-switch"><button onClick={() => press("minus")} aria-label="Zoom out"><Minus /></button><button onClick={() => press("north")}><Compass /> North</button><button onClick={() => press("plus")} aria-label="Zoom in"><Plus /></button></div>
        </> : <>
          <button onClick={action(()=>call("go:/mosque"))}><Building2 />Mosque parking</button>
          <button onClick={action(()=>call("preferences"))}><Heart />Favorites &amp; preferences</button>
          {canTest && <button onClick={action(() => actions.current.testDrive(api.selected))}><Route />Test directions</button>}
          <button onClick={action(() => onBrowse(""))}><Building2 />Find a building</button>
          <button onClick={action(() => call("go:/find"))}><Car />Find my car</button>
          <button onClick={() => press("home")}><Home />Return to start</button>
          <button onClick={action(() => call("go:/account"))}><User />Account</button>
          <button onClick={() => press("sp-staff")}><Users />Staff</button>
          {onResetMaps && <button onClick={action(onResetMaps)}><Compass />Ask which maps app next time</button>}
          {hasPermits && <button onClick={action(() => call("forget"))}>Forget lot permissions</button>}
        </>}
      </div>
    </dialog>, doc.body)}
  </>;
}
