const BADGE =
  "M12 1L14.43 2.92L17.5 2.47L18.65 5.35L21.53 6.5L21.08 9.57L23 12L21.08 14.43L21.53 17.5L18.65 18.65L17.5 21.53L14.43 21.08L12 23L9.57 21.08L6.5 21.53L5.35 18.65L2.47 17.5L2.92 14.43L1 12L2.92 9.57L2.47 6.5L5.35 5.35L6.5 2.47L9.57 2.92Z";

/** Blue verified badge shown after a verified member's name. */
export default function VerifiedTick({ size = 14 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} role="img" aria-label="Verified" className="inline-block shrink-0 align-[-2px]">
      <title>Verified</title>
      <path d={BADGE} fill="#1d9bf0" stroke="#1d9bf0" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7.6 12.4l3 3 5.8-6.3" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
