import React, { useMemo } from "react";
import { MapPin } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { mosqueFinder, mosqueStarts } from "@/lib/world/mosqueFinder";
import { mosqueAccess } from "@/lib/world/lotLinks";
import { offset } from "@/lib/finder";
import WalkGuide from "./WalkGuide";

// Keep north up and both gates in frame. The dashed line is a bearing
// from the simulated position, never a suggested pedestrian route.
function PracticeMap({ car }) {
  const { practiceStart, layout, point, label } = car;
  const { x, y } = practiceStart.position;
  const toLocal = (p) => offset(point, p);
  const roads = mosqueAccess.map((g) => g.path.map(toLocal));
  const userY = y > 110 ? y - 21 : y + 22;
  return (
    <div className="sf-test-map">
      <svg
        viewBox="-270 -64 300 247"
        role="img"
        aria-label={`North up. From ${practiceStart.label} to ${label} on the far east side`}
      >
        <g fill="none" stroke="#3a525b" strokeWidth={6} strokeLinejoin="round">
          <path d="M-267 151 L21 141" strokeWidth={9} />
          {roads.map((pts, i) => (
            <polyline key={i} points={pts.join(" ")} />
          ))}
        </g>
        {layout.buildings.map((p, i) => (
          <polygon key={i} points={p.join(" ")} fill="#526879" stroke="#728997" strokeWidth=".65" />
        ))}
        {layout.rows.map((r, i) => (
          <polygon
            key={i}
            points={r.join(" ")}
            fill={i === layout.target ? "#55efc3" : layout.parked.includes(i) ? "#435c6b" : "#243d49"}
            stroke="#79919c"
            strokeWidth=".45"
          />
        ))}
        <g fontSize={8} fill="#bfd5df" textAnchor="middle" fontWeight="600">
          <text x="-160" y="-31">
            Front lot
          </text>
          <text x="-41" y="-34">
            East lot
          </text>
          <text x="-170" y="72">
            Mosque
          </text>
          <text x="-135" y="166">
            West 12 Mile Road
          </text>
          <text x="-251" y="-49">
            N
          </text>
          <path fill="#d0ebf3" d="M-251 -45 l-4 10 4 -2 4 2Z" />
        </g>
        <path d={`M${x} ${y} L0 0`} stroke="#5df5c6" strokeDasharray="3 4" strokeWidth="1.5" />
        <circle cx={x} cy={y} r={8} fill="#70aeff55" />
        <circle cx={x} cy={y} r={4.2} fill="#66aaff" stroke="white" strokeWidth={1.6} />
        <g transform={`translate(${x},${userY})`}>
          <rect x="-17" y="-8" width="34" height="16" rx="8" fill="#f7fbfe" />
          <text y="3" fontWeight="700" fill="#193347" textAnchor="middle" fontSize="9">
            You
          </text>
        </g>
        <circle r="9" fill="#56ffbe44" />
        <circle r="4" fill="#5ff8c4" stroke="#08292b" strokeWidth="1.5" />
        <path d="M0 -6V-29" stroke="#5ff8c4" strokeWidth="1.5" />
        <rect x="-22" y="-46" width="44" height="18" rx="9" fill="#63efc2" />
        <text x="0" y="-34" fontSize="9" fontWeight="750" textAnchor="middle" fill="#0c2824">
          {label}
        </text>
      </svg>
      <p>Simulated positions · Straight line to the car</p>
    </div>
  );
}

export default function MosqueFinder() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const id = params.get("start");
  const car = useMemo(() => mosqueFinder(id), [id]);
  if (!car)
    return (
      <Link className="block bg-slate-950 p-8 text-white" to="/find" replace>
        Practice lot unavailable · Back to Find my car
      </Link>
    );
  const switchStart = (e) => setParams({ test: "mosque", start: e.target.value }, { replace: true });
  return (
    <WalkGuide
      key={car.practiceStart.id}
      parked={car}
      returning
      onExit={() => navigate("/find", { replace: true })}
      practiceMap={<PracticeMap car={car} />}
      startControl={
        <label className="sf-start-choice">
          <MapPin size={15} />
          <select aria-label="Simulated starting point" value={car.practiceStart.id} onChange={switchStart}>
            {mosqueStarts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      }
    />
  );
}
