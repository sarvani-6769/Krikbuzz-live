export default function BallChip({ outcome }) {
  const value = String(outcome ?? "0");
  let cls = "ball-chip";
  if (value === "0") cls += " b-0";
  else if (value === "4") cls += " b-4";
  else if (value === "6") cls += " b-6";
  else if (value === "W") cls += " b-W";
  else if (value.includes("Wd") || value.includes("Nb")) cls += " b-extra";

  return <span className={cls}>{value}</span>;
}
