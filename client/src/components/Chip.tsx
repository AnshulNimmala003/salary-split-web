/** A pill with a coloured dot, outlined in the accent colour when selected. Works as a radio button. */
export function Chip({
  label,
  color,
  selected,
  onSelect,
}: {
  label: string;
  color: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} className={`chip${selected ? ' selected' : ''}`} onClick={onSelect}>
      <span className="dot" style={{ background: color }} />
      {label}
    </button>
  );
}
