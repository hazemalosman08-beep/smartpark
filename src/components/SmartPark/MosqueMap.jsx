import React from "react";
import { mosque } from "@/lib/world/lotLinks";
import { zones, toGeo, toLocal, sectionAt } from "@/lib/mosquePilot";

// OSM anchors and building footprint. Paths represent the two approaches,
// never routes through individual bays. Decorative hatching is schematic.
const trees = [
  [-68, 12, 4],
  [-67, 32, 5],
  [-68, 76, 6],
  [-70, 92, 4],
  [-42, 88, 5],
  [-35, 95, 4],
  [-27, 82, 6],
  [-17, 67, 4],
  [-9, 80, 5],
  [7, 92, 6],
  [28, 75, 4],
  [49, 73, 6],
  [67, 62, 4],
  [85, 85, 5],
  [118, 60, 5],
  [123, 68, 4],
  [132, 58, 7],
  [144, 65, 4],
  [152, 66, 5],
  [164, 79, 5],
  [131, 97, 4],
  [143, 105, 5],
  [169, 95, 6],
  [190, 98, 5],
  [178, 39, 4],
  [157, 42, 5],
  [77, -9, 4],
  [69, -6, 3],
  [60, -6, 4],
  [-55, -60, 5],
  [-25, -64, 4],
  [9, -62, 5],
  [68, -68, 4],
];
function Lot({ area, selected, editing }) {
  const [x, y, w, h] = area.box;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        width={w}
        height={h}
        rx="4"
        fill={selected ? "#bbf5df" : "#d4dedd"}
        stroke={selected ? "#08745e" : "#839b97"}
        strokeWidth={selected ? 1.6 : 0.8}
      />
      {Array.from({ length: area.id === "front" ? 2 : 4 }, (_, i) => (
        <rect
          key={i}
          x="6"
          y={5 + i * 13.5}
          width={w - 12}
          height="9"
          rx="1"
          fill={selected ? "url(#selectedRow)" : "url(#row)"}
        />
      ))}
      {!editing && (
        <g transform={`translate(${w / 2} ${h / 2})`}>
          <rect x="-26" y="-9" width="52" height="18" rx="6" fill={selected ? "#074d42" : "#273e45"} />
          <text y="3" fill="white" fontSize="9">
            {area.name}
          </text>
        </g>
      )}
    </g>
  );
}

export default function MosqueMap({ active, onSelect, pin, onPin }) {
  const editing = !!onPin;
  const zone = zones.find((z) => z.id === active);
  const [x, y, w, h] = zone?.box || [];
  const marker = pin && toLocal(pin);
  const view = editing ? [x - 10, y - 17, w + 20, h + 27] : [-72, -86, 285, 234];
  const click = (e) => {
    const screen = e.currentTarget.getScreenCTM();
    if (!screen) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(screen.inverse());
    const point = toGeo([p.x, p.y]);
    const area = sectionAt(point);
    if (editing) {
      if (area?.id === active) onPin(point);
    } else if (area) onSelect?.(area.id);
  };
  return (
    <figure className={editing ? "mp-figure mp-edit" : "mp-figure"}>
      <svg
        viewBox={view.join(" ")}
        onClick={click}
        role="img"
        aria-label={
          editing
            ? "Tap your car’s location in the highlighted lot"
            : "North up. Front lot via west entrance. East lot via east entrance. Both from West 12 Mile Road."
        }
        style={{ fontFamily: "inherit", fontWeight: 700, textAnchor: "middle" }}
      >
        <defs>
          {["row", "selectedRow"].map((id, i) => (
            <pattern key={id} id={id} width="4.5" height="9" patternUnits="userSpaceOnUse">
              <rect width="4.5" height="9" fill={i ? "#70c9ae" : "#a7bab9"} />
              <path d="M0 0V9" stroke="#f5ffff" strokeWidth="1.1" />
            </pattern>
          ))}
        </defs>
        <rect x="-90" y="-90" width="330" height="270" fill="#dce9dc" />
        <path d="M-75 35Q-12 98 70 65T230 96V150H-75Z M-80 -83L122 -89L70 -20L-90 42Z" fill="#d1e3d3" />
        <path d="M126 18q6 -10 18 -5l35 2q13 2 14 14t-18 5l-36 4q-25 0-13-20" fill="#bed2c5" />
        <path d="M203 0q-8 -20 0 -34t14 9v35q-10 5-14-10" fill="#8acbd8" />
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {["#b3c6bd", "#f9faf4"].map((color, i) => (
            <g key={color} stroke={color} strokeWidth={i ? 8 : 10}>
              {zones.map((z) => (
                <polyline key={z.id} points={z.gate.path.map(toLocal).join(" ")} />
              ))}
              <path d="M-50 -30L98 -36H112M99 -5L65 -3L62 34L102 66" />
              <path d="M-88 123L228 113" strokeWidth={i ? 15 : 17} />
            </g>
          ))}
          <path d="M-88 123L228 113" stroke="#bacbc3" strokeDasharray="5 4" />
        </g>
        {trees.map(([a, b, r], i) => (
          <g key={i} transform={`translate(${a} ${b})`}>
            <circle r={r + 0.7} cy="1.8" cx="1.3" fill="#527662" opacity=".21" />
            <circle r={r} fill={i % 3 ? "#76af8a" : "#629d80"} />
            <circle r={r * 0.72} cx="-1" cy="-1.25" fill={i % 3 ? "#96c39a" : "#7bb394"} />
          </g>
        ))}
        <polygon transform="translate(1 2)" points={mosque.shape.ring.map(toLocal).join(" ")} fill="#8a9b8e" />
        <polygon
          points={mosque.shape.ring.map(toLocal).join(" ")}
          fill="#e9cf9e"
          stroke="#b89c69"
          strokeWidth=".9"
        />
        <rect x="-29" y="2" width="45" height="15" rx="5" fill="#fff9ed" />
        <text x="-6.5" y="12" fill="#664927" fontSize="8">
          Mosque
        </text>
        {zones.map((z) => (
          <Lot key={z.id} area={z} selected={active === z.id} editing={editing || (marker && active === z.id)} />
        ))}
        {!editing && (
          <>
            {zones.map((z) => {
              const [a, b] = toLocal(z.gate.path[0]);
              const pos = z.id === "front" ? -28 : 132;
              return (
                <g key={z.id}>
                  {active === z.id && (
                    <polyline
                      points={z.gate.path.map(toLocal).join(" ")}
                      fill="none"
                      stroke="#2771e8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <circle
                    cx={a}
                    cy={b}
                    r="4"
                    fill={active === z.id ? "#2771e8" : "#576e74"}
                    stroke="white"
                    strokeWidth="1.6"
                  />
                  <rect
                    x={pos - 36}
                    y={b - 25}
                    width="72"
                    height="15"
                    rx="5"
                    fill={active === z.id ? "#165dca" : "#fff"}
                  />
                  <text x={pos} y={b - 15} fontSize="7.8" fill={active === z.id ? "white" : "#405451"}>
                    {z.gate.label}
                  </text>
                </g>
              );
            })}
            <text x="62" y="136" fill="#426056" fontSize="8.2" transform="rotate(-2 62 136)">
              West 12 Mile Road
            </text>
            <g transform="translate(186 67)">
              <circle r="11" fill="white" />
              <path fill="#163b35" d="M0 -7L5 5L0 3L-5 5Z" />
            </g>
          </>
        )}
        {marker && (
          <g transform={`translate(${marker[0]} ${marker[1]}) scale(${editing ? 0.56 : 0.95})`}>
            <circle r="8" fill="#0867ed" opacity=".24" />
            <circle r="4" stroke="#fff" fill="#145adc" strokeWidth="1.6" />
            <path d="M0 -5L-7 -15H7Z" fill="#164eb9" />
            <rect x="-15" y="-25" width="30" height="14" rx="5" fill="#164eb9" />
            <text y="-15" fill="white" fontSize="8">
              Car
            </text>
          </g>
        )}
      </svg>
      <figcaption>
        Approximate layout ·{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>{" "}
        · OpenFreeMap · OpenMapTiles
      </figcaption>
    </figure>
  );
}
