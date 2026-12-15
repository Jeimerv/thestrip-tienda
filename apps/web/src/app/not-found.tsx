import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-3xl place-items-center px-4 text-center">
      <div>
        <p className="font-display text-[10rem] leading-none sm:text-[16rem]">404</p>
        <p className="font-display text-3xl uppercase">Esta página se salió del strip</p>
        <Link href="/tienda" className="btn-ink mt-8">Volver a la tienda</Link>
      </div>
    </div>
  );
}
