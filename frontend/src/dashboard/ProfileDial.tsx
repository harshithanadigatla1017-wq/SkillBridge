type ProfileDialProps = {
  percent: number
}

const RADIUS = 70
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const SWEEP = 0.75 * CIRCUMFERENCE // the dial covers 270 degrees
const START_ANGLE = 135 // bottom left, measured clockwise from 3 o'clock

// A rotary gauge that shows how much of the student's profile is filled in.
export function ProfileDial({ percent }: ProfileDialProps) {
  const clamped = Math.max(0, Math.min(100, percent))
  const angle = START_ANGLE + (clamped / 100) * 270

  return (
    <svg
      className="dial"
      viewBox="0 0 200 200"
      role="img"
      aria-label={`Profile ${clamped} percent complete`}
    >
      <defs>
        <linearGradient id="dial-bezel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#cdbe9b" />
        </linearGradient>
        <radialGradient id="dial-face" cx="35%" cy="28%" r="85%">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#e1d5b8" />
        </radialGradient>
        <linearGradient id="dial-knob" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a916a" />
          <stop offset="1" stopColor="#1a4a33" />
        </linearGradient>
      </defs>

      <circle cx="100" cy="100" r="98" fill="url(#dial-bezel)" />
      <circle cx="100" cy="100" r="92" fill="url(#dial-face)" stroke="#b9a883" strokeWidth="1" />

      {Array.from({ length: 21 }, (_, i) => (
        <line
          key={i}
          x1="181"
          y1="100"
          x2={i % 5 === 0 ? 188 : 185}
          y2="100"
          stroke="#6d6247"
          strokeWidth={i % 5 === 0 ? 2.2 : 1.2}
          strokeLinecap="round"
          transform={`rotate(${START_ANGLE + i * 13.5} 100 100)`}
        />
      ))}

      {/* engraved track */}
      <circle
        cx="100"
        cy="100"
        r={RADIUS}
        fill="none"
        stroke="#d3c5a5"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${SWEEP} ${CIRCUMFERENCE}`}
        transform={`rotate(${START_ANGLE} 100 100)`}
      />
      {/* filled part */}
      <circle
        cx="100"
        cy="100"
        r={RADIUS}
        fill="none"
        stroke="#2e6b4a"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${(SWEEP * clamped) / 100} ${CIRCUMFERENCE}`}
        transform={`rotate(${START_ANGLE} 100 100)`}
        className="dial-fill"
      />

      {/* knob */}
      <circle cx="100" cy="106" r="40" fill="rgba(70,50,16,0.28)" />
      <circle cx="100" cy="100" r="40" fill="url(#dial-knob)" stroke="#103323" strokeWidth="1.5" />
      <circle
        cx="100"
        cy="100"
        r="36"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="3"
        strokeDasharray="1.5 4.2"
      />
      <ellipse cx="88" cy="82" rx="20" ry="9" fill="rgba(255,255,255,0.16)" />
      <g className="dial-pointer" style={{ transform: `rotate(${angle}deg)` }}>
        <line
          x1="114"
          y1="100"
          x2="132"
          y2="100"
          stroke="#f3c24b"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}
