import type { Config } from 'tailwindcss';

// ── Identidad visual ──
// Cambia aquí los colores/tipografías de la marca. Todo el sitio los usa como tokens.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Marca en blanco y negro. "lime" es el nombre del color de acento (hoy un plata claro).
        ink: '#0a0a0a',
        paper: '#f7f7f5',
        smoke: '#e9e9e6',
        lime: '#dededa',
        flare: '#d92d20',
        mute: '#6b6b6f',
      },
      fontFamily: {
        display: ['var(--font-display)', 'Impact', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        spinslow: { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
      },
      animation: {
        marquee: 'marquee 28s linear infinite',
        'marquee-fast': 'marquee 14s linear infinite',
        spinslow: 'spinslow 18s linear infinite',
        floaty: 'floaty 5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
