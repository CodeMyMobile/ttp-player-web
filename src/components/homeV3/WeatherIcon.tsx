import type { WeatherIcon as WeatherIconKind } from "./weatherModel";

const SUN_FILL = "#FBBF24";
const SUN_RAYS = "#F59E0B";
const GREY = "#9CA3AF";
const MOON = "#94A3B8";
const DROPS = "#3B82F6";

const Sun = ({ cx = 12, cy = 12, r = 4.5, rays = true }: { cx?: number; cy?: number; r?: number; rays?: boolean }) => (
  <g>
    {rays ? (
      <g stroke={SUN_RAYS} strokeWidth="2" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
          const rad = (angle * Math.PI) / 180;
          return (
            <line key={angle} x1={cx + Math.cos(rad) * (r + 2.2)} y1={cy + Math.sin(rad) * (r + 2.2)} x2={cx + Math.cos(rad) * (r + 4.2)} y2={cy + Math.sin(rad) * (r + 4.2)} />
          );
        })}
      </g>
    ) : null}
    <circle cx={cx} cy={cy} r={r} fill={SUN_FILL} />
  </g>
);

const Moon = ({ cx = 12, cy = 11, r = 7 }: { cx?: number; cy?: number; r?: number }) => (
  <path d={`M${cx + r * 0.35} ${cy - r} A${r} ${r} 0 1 0 ${cx + r} ${cy + r * 0.35} A${r * 0.8} ${r * 0.8} 0 0 1 ${cx + r * 0.35} ${cy - r} Z`} fill={MOON} />
);

const Cloud = ({ fill = GREY, dx = 0, dy = 0 }: { fill?: string; dx?: number; dy?: number }) => (
  <path
    transform={`translate(${dx} ${dy})`}
    d="M7 19h10.5a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.4 10.1 4.5 4.5 0 0 0 7 19z"
    fill={fill}
  />
);

/** An 18px coloured weather icon for Up next. Decorative: the text beside it says the same. */
export function WeatherIcon({ kind }: { kind: WeatherIconKind }) {
  return (
    <svg className="home-v3-wx__icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {kind === "sun" ? <Sun /> : null}
      {kind === "moon" ? <Moon /> : null}
      {kind === "partSun" ? (
        <>
          <Sun cx={15} cy={8} r={3.6} />
          <Cloud dy={1} />
        </>
      ) : null}
      {kind === "partMoon" ? (
        <>
          <Moon cx={14} cy={7} r={5} />
          <Cloud dy={1} />
        </>
      ) : null}
      {kind === "cloud" ? <Cloud dy={-1} /> : null}
      {kind === "rain" ? (
        <>
          <Cloud dy={-4} />
          <g stroke={DROPS} strokeWidth="2" strokeLinecap="round">
            <line x1="9" y1="18" x2="8" y2="21" />
            <line x1="13" y1="18" x2="12" y2="21" />
            <line x1="17" y1="18" x2="16" y2="21" />
          </g>
        </>
      ) : null}
      {kind === "wind" ? (
        <g fill="none" stroke={GREY} strokeWidth="2" strokeLinecap="round">
          <path d="M3 9h11a3 3 0 1 0-3-3" />
          <path d="M3 13h15a3 3 0 1 1-3 3" />
          <path d="M3 17h7" />
        </g>
      ) : null}
    </svg>
  );
}
