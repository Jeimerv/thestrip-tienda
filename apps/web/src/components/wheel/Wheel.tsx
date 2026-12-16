/**
 * Dibujo de la ruleta (blanco y negro con el sello en el centro). La rotación la controla quien la usa.
 * Cuando tengas el diseño de la ruleta física, este es el único archivo que hay que cambiar.
 */
import { Badge } from '../Brand';

export interface Segment {
  id: string;
  label: string;
}

const point = (angle: number, r: number) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [200 + r * Math.cos(rad), 200 + r * Math.sin(rad)];
};

export function WheelFace({ segments }: { segments: Segment[] }) {
  const n = Math.max(segments.length, 2);
  const a = 360 / n;
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      <circle cx="200" cy="200" r="198" fill="#0a0a0a" />
      {segments.map((s, i) => {
        const [x1, y1] = point(i * a, 182);
        const [x2, y2] = point((i + 1) * a, 182);
        // Con un número impar de premios, el último usa gris para no juntar dos iguales
        const fill = n % 2 && i === n - 1 ? '#8b8b88' : i % 2 ? '#0a0a0a' : '#f7f7f5';
        const ink = fill === '#f7f7f5' ? '#0a0a0a' : '#ffffff';
        const long = s.label.length > 12;
        return (
          <g key={s.id}>
            <path d={`M200 200 L${x1} ${y1} A182 182 0 ${a > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={fill} stroke="#ffffff" strokeWidth="1.5" />
            <text
              transform={`rotate(${i * a + a / 2 - 90} 200 200)`}
              x="368"
              y="200"
              textAnchor="end"
              dominantBaseline="middle"
              fill={ink}
              fontFamily="var(--font-display), Impact, sans-serif"
              fontSize={long ? 13 : n > 8 ? 15 : 19}
              letterSpacing="0.5"
            >
              {s.label.toUpperCase()}
            </text>
          </g>
        );
      })}
      <circle cx="200" cy="200" r="182" fill="none" stroke="#ffffff" strokeWidth="6" />
      {Array.from({ length: 24 }, (_, i) => {
        const [x, y] = point(i * 15, 190.5);
        return <circle key={i} cx={x} cy={y} r="3.2" fill="#ffffff" />;
      })}
    </svg>
  );
}

export function WheelBadge() {
  return <Badge className="absolute left-1/2 top-1/2 h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_20px_rgba(0,0,0,0.45)]" />;
}
