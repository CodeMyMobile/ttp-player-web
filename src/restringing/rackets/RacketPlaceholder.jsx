/** A racket outline, for a racket the shop hasn't added a photo of. Decorative. */
export function RacketPlaceholder({ size = 96 }) {
  return (
    <svg width={size * 0.6} height={size} viewBox="0 0 70 120" fill="none" aria-hidden="true" focusable="false">
      <ellipse cx="35" cy="38" rx="24" ry="33" stroke="#98A2B3" strokeWidth="3" />
      <path d="M35 71v12M33 83h4v32h-4z" stroke="#98A2B3" strokeWidth="3" />
    </svg>
  );
}
