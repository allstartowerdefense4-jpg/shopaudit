"use client";

interface ScoreGaugeProps {
  score: number | null;
  size?: number;
  label?: string;
}

export function ScoreGauge({ score, size = 136, label = "Overall score" }: ScoreGaugeProps) {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = score === null ? 0 : Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    score === null
      ? "stroke-slate-300 dark:stroke-slate-700"
      : score >= 85
        ? "stroke-emerald-500"
        : score >= 60
          ? "stroke-amber-500"
          : "stroke-rose-500";

  const textColor =
    score === null
      ? "text-slate-400 dark:text-slate-500"
      : score >= 85
        ? "text-emerald-600 dark:text-emerald-400"
        : score >= 60
          ? "text-amber-600 dark:text-amber-400"
          : "text-rose-600 dark:text-rose-400";

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${score !== null ? `${score} out of 100` : "Not measured"}`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${strokeColor} transition-all duration-700 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`text-3xl font-bold tracking-tight ${textColor}`}>
          {score !== null ? score : "N/A"}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          out of 100
        </span>
      </div>
    </div>
  );
}
