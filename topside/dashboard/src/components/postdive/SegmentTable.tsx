import type { SegmentReport } from "@/contracts";
import { fmt } from "@/lib/domain";
import { bleachBackground } from "@/lib/palette";

/** Table view of every segment: the same data as the heatmap, as text. */
export function SegmentTable({ segments }: { segments: SegmentReport[] }) {
  const th = "px-3 py-2 text-left text-sm font-semibold text-ink-2";
  const thr = "px-3 py-2 text-right text-sm font-semibold text-ink-2";
  const td = "px-3 py-2 text-left";
  const tdr = "value px-3 py-2 text-right text-sm";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[960px] text-base">
        <thead className="border-b border-rule">
          <tr>
            <th className={th}>Segment</th>
            <th className={thr}>From (m)</th>
            <th className={thr}>To (m)</th>
            <th className={thr}>Healthy</th>
            <th className={thr}>Bleached</th>
            <th className={thr}>Bleached share</th>
            <th className={thr}>COTS</th>
            <th className={thr}>Debris</th>
            <th className={thr}>Temp (degC)</th>
            <th className={thr}>DO (mg/L)</th>
            <th className={thr}>Reef depth (m)</th>
            <th className={thr}>Standoff (m)</th>
            <th className={thr}>Turbidity</th>
            <th className={th}>Runoff</th>
          </tr>
        </thead>
        <tbody>
          {segments.map((s) => (
            <tr key={s.index} className="border-b border-rule last:border-b-0">
              <td className={td}>
                <span className="flex items-center gap-2">
                  <span className="inline-block h-4 w-5 shrink-0 border border-white/30" style={{ background: bleachBackground(s.bleached_share) }} aria-hidden />
                  <span className="value">{s.index}</span>
                </span>
              </td>
              <td className={tdr}>{fmt(s.start_m, 1)}</td>
              <td className={tdr}>{fmt(s.end_m, 1)}</td>
              <td className={tdr}>{s.healthy_count}</td>
              <td className={tdr}>{s.bleached_count}</td>
              <td className={tdr}>{s.bleached_share == null ? "no coral" : `${Math.round(s.bleached_share * 100)}%`}</td>
              <td className={tdr}>{s.cots_count}</td>
              <td className={tdr}>{s.debris_count}</td>
              <td className={tdr}>{fmt(s.mean_temp_c, 2)}</td>
              <td className={tdr}>{fmt(s.mean_do_mg_l, 2)}</td>
              <td className={tdr}>{fmt(s.mean_reef_depth_m, 2)}</td>
              <td className={tdr}>{fmt(s.mean_standoff_m, 2)}</td>
              <td className={tdr}>{fmt(s.mean_turbidity, 3)}</td>
              <td className={td}>{s.runoff_flag ? "Flagged" : "No"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
