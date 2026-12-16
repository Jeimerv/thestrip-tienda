/**
 * Identidad de The Strip Store: blanco y negro, firma "The Strip" y "STORE" espaciado.
 * Si tienes el archivo original del logo, reemplaza estos dos componentes por tu imagen.
 */
import { SCRIPT, STORE } from './brandPaths';

/** Coloca un trazo centrado en (cx, cy) con un ancho dado dentro de un SVG. */
function place(g: typeof SCRIPT, cx: number, cy: number, width: number) {
  const s = width / g.w;
  return `translate(${cx - (g.w * s) / 2} ${cy - (g.h * s) / 2}) scale(${s}) translate(${-g.x} ${-g.y})`;
}

/** Sello circular, como el letrero de la tienda. */
export function Badge({ className = '', title = 'The Strip Store' }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} role="img" aria-label={title}>
      <circle cx="200" cy="200" r="198" fill="#000" />
      <circle cx="200" cy="200" r="178" fill="none" stroke="#fff" strokeWidth="9" />
      <g transform={place(SCRIPT, 200, 182, 292)}>
        <path d={SCRIPT.d} fill="#fff" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
      </g>
      <g transform={place(STORE, 200, 282, 170)}>
        <path d={STORE.d} fill="#fff" />
      </g>
    </svg>
  );
}

/** Firma horizontal para cabeceras; toma el color del texto. */
export function Wordmark({ className = '', height = '1.7em' }: { className?: string; height?: string }) {
  return (
    <svg viewBox={SCRIPT.viewBox} className={className} style={{ height, width: 'auto' }} role="img" aria-label="The Strip">
      <path d={SCRIPT.d} fill="currentColor" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}
