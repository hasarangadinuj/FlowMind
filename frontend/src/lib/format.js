export const STATUSES = [
  "NEEDS_REVIEW",
  "AUTO_APPROVED",
  "NEEDS_INFO",
  "APPROVED",
  "REJECTED",
];

export const STATUS_LABEL = {
  NEEDS_REVIEW: "Needs Review",
  AUTO_APPROVED: "Auto Approved",
  NEEDS_INFO: "Needs Info",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUBMITTED: "Submitted",
};

export const CATEGORIES = [
  "hardware",
  "software",
  "travel",
  "training",
  "facilities",
  "other",
];

export const RISKS = ["low", "medium", "high"];

/** Every rule the engine can emit, in evaluation order. */
export const RULES = [
  "R005_EXTRACTION_FAILED",
  "R010_MISSING_FIELDS",
  "R020_LOW_CONFIDENCE",
  "R030_UNKNOWN_CATEGORY",
  "R040_NO_AMOUNT",
  "R045_INVALID_AMOUNT",
  "R050_RISK_NOT_AUTO_APPROVABLE",
  "R060_WITHIN_LIMIT",
  "R070_EXCEEDS_LIMIT",
];

export const lkr = (n) =>
  n === null || n === undefined ? null : `Rs. ${Number(n).toLocaleString()}`;

export function ago(iso) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const fullTime = (iso) => new Date(iso).toLocaleString();

export const withinDays = (iso, days) =>
  days === 0 ? true : Date.now() - new Date(iso).getTime() <= days * 864e5;

export const confBand = (c) => {
  if (c === null || c === undefined) return null;
  if (c < 0.7) return "low";
  if (c < 0.9) return "mid";
  return "high";
};

export const CONF_BANDS = [
  ["low", "< 0.70"],
  ["mid", "0.70 – 0.89"],
  ["high", "≥ 0.90"],
];

export const initials = (name) =>
  (name || "?")
    .split(/[\s._-]+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
