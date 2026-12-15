import { ShieldAlert, MapPin, Users, Scale } from "lucide-react";

function getBandClass(score) {
  const val = Number(score || 0);
  if (val >= 75) return "band-critical";
  if (val >= 58) return "band-high";
  if (val >= 42) return "band-moderate";
  return "band-standard";
}

function getBandLabel(score) {
  const val = Number(score || 0);
  if (val >= 75) return "Critical";
  if (val >= 58) return "High";
  if (val >= 42) return "Moderate";
  return "Standard";
}

export function PriorityBadge({ score }) {
  const num = Number(score || 0).toFixed(1);
  const band = getBandLabel(num);
  return (
    <span className={`ewhpi-pill ${getBandClass(num)}`} title="Equity-Weighted Hazard Priority Index">
      EWHPI {num} · {band}
    </span>
  );
}

export function EwhpiBreakdownCard({ breakdownData, score }) {
  const bd = breakdownData?.breakdown || breakdownData || {};
  const hazardRisk = Number(bd.hazardRisk ?? 0);
  const poiProximity = Number(bd.poiProximity ?? 0);
  const crowdAndSla = Number(bd.crowdAndSla ?? 0);
  const equityCorrection = Number(bd.equityCorrection ?? 0);
  const nearestPoi = breakdownData?.nearestPoi;
  const cascadeFactors = breakdownData?.cascadeFactors || [];
  const explanation = breakdownData?.explanation;

  const bars = [
    {
      label: "Hazard & Cascade Risk",
      val: hazardRisk,
      max: 35,
      icon: ShieldAlert,
      color: "#d9534f",
    },
    {
      label: "Sensitive POI Proximity",
      val: poiProximity,
      max: 25,
      icon: MapPin,
      color: "#e67e22",
    },
    {
      label: "Crowd Corroboration & SLA",
      val: crowdAndSla,
      max: 20,
      icon: Users,
      color: "#2b7de9",
    },
    {
      label: "Ward Equity Bias Correction",
      val: equityCorrection,
      max: 20,
      icon: Scale,
      color: "#149b70",
    },
  ];

  return (
    <div className="ewhpi-breakdown-box">
      <div className="ewhpi-box-header">
        <div>
          <span className="eyebrow">EXPLAINABLE TRIAGE SCORE</span>
          <h4>Equity-Weighted Hazard Priority Index (EWHPI)</h4>
        </div>
        <PriorityBadge score={score} />
      </div>

      <div className="ewhpi-bars">
        {bars.map((b) => {
          const Icon = b.icon;
          const pct = Math.min(100, Math.round((b.val / b.max) * 100));
          return (
            <div className="ewhpi-bar-row" key={b.label}>
              <div className="ewhpi-bar-label">
                <span>
                  <Icon size={14} /> {b.label}
                </span>
                <strong>
                  {b.val.toFixed(1)} / {b.max}
                </strong>
              </div>
              <div className="ewhpi-track">
                <div
                  className="ewhpi-fill"
                  style={{ width: `${pct}%`, background: b.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {(nearestPoi || cascadeFactors.length > 0) && (
        <div className="ewhpi-tags">
          {nearestPoi && (
            <span className="meta-chip">
              Nearest Sensitive Asset: <strong>{nearestPoi.name}</strong> ({nearestPoi.distance_meters}m)
            </span>
          )}
          {cascadeFactors.map((factor) => (
            <span className="meta-chip chip-warn" key={factor}>
              Cascade: {factor}
            </span>
          ))}
        </div>
      )}

      {explanation && <p className="ewhpi-explanation">{explanation}</p>}
    </div>
  );
}
