interface ScanStatusBadgeProps {
  variant: 'confirmed' | 'rejected';
  size?: number;
  className?: string;
}

export function ScanStatusBadge({
  variant,
  size = 88,
  className = '',
}: ScanStatusBadgeProps) {
  const isConfirmed = variant === 'confirmed';
  const strokeColor = isConfirmed ? '#2E5E43' : '#8C3535';
  const fillColor = isConfirmed ? '#EDF3EF' : '#F6EEEE';
  const ringColor = isConfirmed ? 'rgba(46, 94, 67, 0.24)' : 'rgba(140, 53, 53, 0.22)';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center animate-check-badge-pop ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={isConfirmed ? 'Ticket confirmed' : 'Ticket rejected'}
    >
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle expanding outer ripple ring */}
        <circle
          cx="50"
          cy="50"
          r="43"
          stroke={ringColor}
          strokeWidth="2.5"
          className="animate-check-ring-expand"
          style={{ transformOrigin: '50px 50px' }}
        />

        {/* Soft tinted disc fill */}
        <circle
          cx="50"
          cy="50"
          r="42"
          fill={fillColor}
          className="animate-check-fill-in"
        />

        {/* Crisp outer border stroke drawing in */}
        <circle
          cx="50"
          cy="50"
          r="42"
          stroke={strokeColor}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="264"
          strokeDashoffset="264"
          transform="rotate(-90 50 50)"
          className="animate-check-circle-draw"
        />

        {isConfirmed ? (
          <path
            d="M31 52.5L44 65.5L70 37.5"
            stroke={strokeColor}
            strokeWidth="5.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="64"
            strokeDashoffset="64"
            className="animate-check-stroke-draw"
          />
        ) : (
          <g>
            <path
              d="M35 35L65 65"
              stroke={strokeColor}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="44"
              strokeDashoffset="44"
              className="animate-check-stroke-draw"
            />
            <path
              d="M65 35L35 65"
              stroke={strokeColor}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="44"
              strokeDashoffset="44"
              className="animate-check-stroke-draw-delay"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
