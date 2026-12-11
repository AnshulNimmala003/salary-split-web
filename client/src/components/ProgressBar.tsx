type Props = {
  /** spent / budget. Above 1 shows a full red bar. */
  value: number;
  color?: string;
  height?: number;
  label?: string;
};

export function ProgressBar({ value, color = 'var(--tint)', height = 6, label }: Props) {
  const fill = Math.min(Math.max(value, 0), 1);
  return (
    <div
      className="progress"
      style={{ height, borderRadius: height / 2 }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fill * 100)}>
      <div
        className="progress-fill"
        style={{ transform: `scaleX(${fill})`, background: value > 1 ? 'var(--danger)' : color }}
      />
    </div>
  );
}
