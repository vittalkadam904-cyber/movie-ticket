export function PremiumBedIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Headboard & architectural frame */}
      <path d="M5 10.5C5 9.12 6.12 8 7.5 8h17c1.38 0 2.5 1.12 2.5 2.5V16H5v-5.5Z" />
      {/* Tailored twin lounge pillows */}
      <rect x="7.5" y="11" width="7.2" height="4.2" rx="1.2" />
      <rect x="17.3" y="11" width="7.2" height="4.2" rx="1.2" />
      {/* Plush mattress platform */}
      <path d="M3.5 16h25v5.5a1 1 0 0 1-1 1h-23a1 1 0 0 1-1-1V16Z" />
      {/* Folded throw detail */}
      <path d="M3.5 18.75h25" opacity="0.55" />
      {/* Minimal tapered legs */}
      <path d="M6 22.5V26" />
      <path d="M26 22.5V26" />
    </svg>
  );
}

export function NormalChairIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Sculpted curved backrest */}
      <path d="M9 7.5C9 6.67 9.67 6 10.5 6h11c.83 0 1.5.67 1.5 1.5V17H9V7.5Z" />
      {/* Brushed armrests */}
      <path d="M6.5 14v5.5a1.5 1.5 0 0 0 1.5 1.5h16a1.5 1.5 0 0 0 1.5-1.5V14" />
      {/* Seat cushion */}
      <path d="M8.5 17h15v3.5h-15V17Z" />
      {/* Tapered pedestal legs */}
      <path d="M10.5 21L9 26" />
      <path d="M21.5 21L23 26" />
    </svg>
  );
}
