// A flick may leave the board before its first move is delivered. Clip
// the last segment to the first edge it crosses, in unit-square coordinates.
function edge(from, to) {
  if (to < 0) return from / (from - to);
  if (to >= 1 && from < 1) return (1 - from) / (to - from);
  return 1;
}

export function strokeCell(x, y, u, v, size) {
  const t = Math.min(edge(x, u), edge(y, v));
  const index = value => Math.max(0, Math.min(size - 1, Math.floor(size * value)));
  return [index(x + (u - x) * t), index(y + (v - y) * t)];
}
