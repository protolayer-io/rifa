interface RaffleComingSoonProps {
  raffleName: string;
}

/** Se muestra mientras el organizador no publicó la rifa. */
export function RaffleComingSoon({ raffleName }: RaffleComingSoonProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-violet-50 to-pink-50 p-6">
      <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-xl shadow-violet-100">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-violet-100 text-4xl">
          🎟️
        </div>
        <h1 className="text-2xl font-extrabold text-slate-800">{raffleName}</h1>
        <p className="mt-3 text-slate-600">
          La rifa está en preparación. Volvé en unos días para elegir tus números.
        </p>
      </div>
    </main>
  );
}
