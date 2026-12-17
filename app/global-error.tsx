'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="flex max-w-md flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h1 className="text-xl font-extrabold">GramSetu Application Error</h1>
          <p className="text-sm text-slate-300">
            An unexpected error occurred. Tap below to reload the application.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-[48px] rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-extrabold text-slate-950"
          >
            Reload App
          </button>
        </div>
      </body>
    </html>
  );
}
