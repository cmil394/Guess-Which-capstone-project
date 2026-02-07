export function ColorChip({
  color,
  title,
  onClick,
  size = 28,
}: {
  color?: string;
  title?: string;
  onClick?: () => void;
  size?: number;
}) {
  const hasColor = !!color;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title || (hasColor ? color : "Pick color")}
      className="grid place-items-center rounded-full ring-1 ring-black/10 hover:ring-black/20 focus:outline-none focus:ring-2 focus:ring-blue-500"
      style={{
        width: size,
        height: size,
        background: hasColor
          ? color
          : `conic-gradient(red, yellow, lime, cyan, blue, magenta, red)`,
      }}
    />
  );
}