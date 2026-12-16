import Link from 'next/link';

/** Selector para comparar las portadas en las páginas de vista previa. */
export function DesignSwitch({ current }: { current: 1 | 2 }) {
  return (
    <nav aria-label="Comparar diseños" className="fixed bottom-4 left-4 z-40 flex overflow-hidden rounded-full border-2 border-white bg-ink text-xs font-bold text-white shadow-xl sm:absolute sm:bottom-auto sm:top-28">
      {([1, 2] as const).map((n) =>
        n === current ? (
          <span key={n} aria-current="page" className="bg-white px-4 py-2.5 text-ink">Diseño {n}</span>
        ) : (
          <Link key={n} href={`/inicio-${n}`} className="px-4 py-2.5 hover:bg-white/15">Diseño {n}</Link>
        ),
      )}
    </nav>
  );
}
