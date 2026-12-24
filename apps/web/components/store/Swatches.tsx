/** Row of colour dots with accessible names. */
export function Swatches({ swatches }: { swatches: { name: string; hex: string }[] }) {
  return (
    <ul className="flex items-center gap-2" aria-label="Colour options">
      {swatches.map((swatch) => (
        <li key={swatch.name}>
          <span title={swatch.name} className="block h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: swatch.hex }} />
          <span className="sr-only">{swatch.name}</span>
        </li>
      ))}
    </ul>
  );
}
