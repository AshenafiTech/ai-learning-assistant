import React from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";

/*
 * Road signs and road pictures for exam prep questions, drawn inline (no downloads, works
 * offline). Sign colours are physical colours, so they don't change with the theme.
 * The names match backend/prep/index.js IMAGES. Alt text describes what the picture looks like,
 * never what it means (that would give the answer away to screen reader users).
 */
const RED = "#c62a2a";
const BLUE = "#1f5fbf";
const INK = "#16171d";

const warning = (symbol) => (
  <>
    <path d="M60 10 L113 104 H7 Z" fill="#ffffff" stroke={RED} strokeWidth="10" strokeLinejoin="round" />
    {symbol}
  </>
);
const prohibition = (symbol) => (
  <>
    <circle cx="60" cy="60" r="52" fill="#ffffff" stroke={RED} strokeWidth="11" />
    {symbol}
  </>
);
const mandatory = (symbol) => (
  <>
    <circle cx="60" cy="60" r="56" fill={BLUE} />
    {symbol}
  </>
);
const car = (x, color) => (
  <g>
    <path d={`M${x + 4} 60 L${x + 7} 49 Q${x + 8} 46 ${x + 11} 46 H${x + 21} Q${x + 24} 46 ${x + 25} 49 L${x + 28} 60 Z`} fill={color} />
    <rect x={x} y="58" width="32" height="15" rx="4" fill={color} />
    <rect x={x + 3} y="72" width="7" height="6" rx="2" fill={INK} />
    <rect x={x + 22} y="72" width="7" height="6" rx="2" fill={INK} />
  </g>
);
const trafficLight = (lit) => (
  <>
    <rect x="34" y="4" width="52" height="112" rx="14" fill="#2a2d3a" />
    <circle cx="60" cy="28" r="14" fill={lit === "red" ? "#ff4136" : "#4d2020"} />
    <circle cx="60" cy="60" r="14" fill={lit === "amber" ? "#ffb020" : "#4d3d14"} />
    <circle cx="60" cy="92" r="14" fill={lit === "green" ? "#22c55e" : "#173d27"} />
  </>
);

const SIGNS = {
  "no-entry": (
    <>
      <circle cx="60" cy="60" r="56" fill={RED} />
      <rect x="22" y="50" width="76" height="20" rx="2" fill="#ffffff" />
    </>
  ),
  stop: (
    <>
      <path d="M38.6 4.5 H81.4 L115.5 38.6 V81.4 L81.4 115.5 H38.6 L4.5 81.4 V38.6 Z" fill={RED} />
      <path d="M40.2 9 H79.8 L111 40.2 V79.8 L79.8 111 H40.2 L9 79.8 V40.2 Z" fill="none" stroke="#ffffff" strokeWidth="3" />
      <text x="60" y="71" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="30" fill="#ffffff">
        STOP
      </text>
    </>
  ),
  "give-way": <path d="M7 14 H113 L60 108 Z" fill="#ffffff" stroke={RED} strokeWidth="10" strokeLinejoin="round" />,
  "warn-bend-right": warning(
    <>
      <path d="M52 92 V72 Q52 56 68 54" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M66 43 L82 54 L66 65 Z" fill={INK} />
    </>
  ),
  "warn-pedestrian-crossing": warning(
    <g stroke={INK} strokeWidth="6" strokeLinecap="round" fill="none">
      <circle cx="61" cy="47" r="6" fill={INK} stroke="none" />
      <path d="M60 56 L56 75" />
      <path d="M56 75 L47 92 M56 75 L66 92" />
      <path d="M59 61 L48 69 M59 61 L70 67" />
    </g>
  ),
  "warn-roundabout": warning(
    <>
      <circle cx="60" cy="72" r="16" fill="none" stroke={INK} strokeWidth="5" />
      <path d="M53 56 L63 50 L63 62 Z M77.4 73.9 L77.6 85.6 L67.2 79.6 Z M49.6 86.1 L39.4 80.4 L49.8 74.4 Z" fill={INK} />
    </>
  ),
  "warn-crossroads": warning(<path d="M60 44 V96 M40 72 H80" stroke={INK} strokeWidth="9" />),
  "warn-road-narrows": warning(
    <path d="M44 96 V82 L53 64 V48 M76 96 V82 L67 64 V48" fill="none" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
  ),
  "no-overtaking": prohibition(
    <>
      {car(27, RED)}
      {car(61, INK)}
    </>
  ),
  "speed-limit-60": prohibition(
    <text x="60" y="76" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="44" fill={INK}>
      60
    </text>
  ),
  "no-parking": (
    <>
      <circle cx="60" cy="60" r="52" fill={BLUE} stroke={RED} strokeWidth="11" />
      <path d="M26 26 L94 94" stroke={RED} strokeWidth="10" />
    </>
  ),
  "no-stopping": (
    <>
      <circle cx="60" cy="60" r="52" fill={BLUE} stroke={RED} strokeWidth="11" />
      <path d="M26 26 L94 94 M94 26 L26 94" stroke={RED} strokeWidth="10" />
    </>
  ),
  "keep-right": mandatory(
    <>
      <path d="M38 38 L72 72" stroke="#ffffff" strokeWidth="11" strokeLinecap="round" />
      <path d="M86 86 L58 82 L82 58 Z" fill="#ffffff" />
    </>
  ),
  "ahead-only": mandatory(
    <>
      <path d="M60 96 V48" stroke="#ffffff" strokeWidth="12" />
      <path d="M60 22 L84 52 H36 Z" fill="#ffffff" />
    </>
  ),
  "one-way": (
    <>
      <rect x="10" y="10" width="100" height="100" rx="10" fill={BLUE} />
      <path d="M60 98 V48" stroke="#ffffff" strokeWidth="12" />
      <path d="M60 22 L84 52 H36 Z" fill="#ffffff" />
    </>
  ),
  hospital: (
    <>
      <rect x="10" y="10" width="100" height="100" rx="10" fill={BLUE} />
      <path d="M40 32 V88 M80 32 V88 M40 60 H80" stroke="#ffffff" strokeWidth="12" />
    </>
  ),
  "light-red": trafficLight("red"),
  "light-amber": trafficLight("amber"),
  "marking-solid": (
    <>
      <rect width="120" height="120" rx="10" fill="#4a4f5e" />
      <path d="M58 0 V120" stroke="#ffffff" strokeWidth="5" />
      <path d="M10 0 V120 M110 0 V120" stroke="#d9dae0" strokeWidth="3" />
      <g transform="translate(74 64)">
        <rect width="24" height="40" rx="6" fill="#f2f3f7" />
        <rect x="4" y="8" width="16" height="10" rx="2" fill="#7b8299" />
      </g>
    </>
  ),
  "marking-zebra": (
    <>
      <rect width="120" height="120" rx="10" fill="#4a4f5e" />
      <g fill="#ffffff">
        <rect x="14" y="40" width="12" height="40" />
        <rect x="34" y="40" width="12" height="40" />
        <rect x="54" y="40" width="12" height="40" />
        <rect x="74" y="40" width="12" height="40" />
        <rect x="94" y="40" width="12" height="40" />
      </g>
      {/* Traffic runs up and down; the stripes lie along it, across the width of the road */}
      <path d="M7 0 V120 M113 0 V120" stroke="#d9dae0" strokeWidth="3" />
      <path d="M60 0 V30 M60 90 V120" stroke="#d9dae0" strokeWidth="3" strokeDasharray="10 8" />
    </>
  ),
  "warning-triangle": (
    <>
      <path d="M60 14 L106 94 H14 Z" fill="none" stroke={RED} strokeWidth="14" strokeLinejoin="round" />
      <path d="M60 36 L88 86 H32 Z" fill="none" stroke="#ff8a6b" strokeWidth="4" strokeLinejoin="round" />
      <path d="M30 104 L44 96 M90 104 L76 96" stroke="#6b7084" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
};

const hasRoadSign = (name) => Boolean(name && SIGNS[name]);

/** One road sign or road picture, scaled to `size` px. */
const RoadSign = ({ name, size = 140, className }) => {
  const { t } = useTranslation("prep");
  if (!SIGNS[name]) return null;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={t(`images.${name}`)} className={className}>
      {SIGNS[name]}
    </svg>
  );
};

/** The picture panel shown above a question. */
export const QuestionImage = ({ name, size = 150, className }) =>
  hasRoadSign(name) ? (
    <div className={cn("flex items-center justify-center rounded-2xl bg-info-soft py-5", className)}>
      <RoadSign name={name} size={size} />
    </div>
  ) : null;

export default RoadSign;
