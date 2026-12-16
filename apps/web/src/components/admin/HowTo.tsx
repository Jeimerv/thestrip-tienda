import { HelpCircle } from 'lucide-react';

/** Caja plegable "¿Cómo funciona?" para las secciones del panel. */
export function HowTo({ title = '¿Cómo funciona?', steps }: { title?: string; steps: [string, string][] }) {
  return (
    <details className="mb-6 rounded-2xl border border-ink/15 bg-white p-5" open>
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold"><HelpCircle size={18} /> {title}</summary>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map(([head, text], i) => (
          <li key={head} className="rounded-xl bg-smoke p-4">
            <p className="font-display text-3xl leading-none">{i + 1}</p>
            <p className="mt-2 text-sm font-semibold">{head}</p>
            <p className="mt-1 text-xs text-ink/70">{text}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
