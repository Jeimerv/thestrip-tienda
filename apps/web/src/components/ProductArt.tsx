/**
 * Arte generativo para productos sin foto: franjas verticales (el "strip" de la marca)
 * con los colores reales de las variantes. Cada producto obtiene una composición única y estable.
 */
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function luminance(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function ProductArt({ name, colors, label, className = '' }: { name: string; colors: string[]; label?: string; className?: string }) {
  const palette = colors.length ? colors : ['#0b0b0c'];
  const rand = rng(hash(name));
  const bg = palette[0];
  const dark = luminance(bg) < 0.5;
  const fg = dark ? '#f3f1ec' : '#0b0b0c';

  const stripes: { x: number; w: number; fill: string; o: number }[] = [];
  let x = 0;
  let i = 0;
  while (x < 400) {
    const w = 18 + Math.floor(rand() * 62);
    const useLime = i === 2 + Math.floor(rand() * 3);
    const fill = useLime ? '#dededa' : palette[(i + 1) % palette.length] === bg ? fg : palette[(i + 1) % palette.length];
    stripes.push({ x, w, fill, o: useLime ? 1 : 0.18 + rand() * 0.45 });
    x += w + 10 + Math.floor(rand() * 34);
    i++;
  }
  const word = name.split(' ').slice(-1)[0].toUpperCase();

  return (
    <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" className={`h-full w-full ${className}`} role="img" aria-label={name}>
      <rect width="400" height="500" fill={bg} />
      {stripes.map((s, idx) => (
        <rect key={idx} x={s.x} y="0" width={s.w} height="500" fill={s.fill} opacity={s.o} />
      ))}
      <text
        x="28"
        y="470"
        fill={fg}
        fontSize="150"
        fontFamily="var(--font-display), Impact, sans-serif"
        style={{ letterSpacing: '0.02em' }}
        opacity="0.92"
      >
        {word.slice(0, 6)}
      </text>
      {label && (
        <text x="28" y="48" fill={fg} fontSize="14" fontFamily="var(--font-mono), monospace" letterSpacing="3" opacity="0.8">
          {label.toUpperCase()}
        </text>
      )}
    </svg>
  );
}
