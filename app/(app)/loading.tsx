/** Shown the moment you navigate, so the desk never feels frozen while it loads. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="aurora shell pt-24">
      <div className="shimmer h-4 w-40 rounded-full" />
      <div className="shimmer mt-4 h-12 w-72 rounded-2xl" />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-2xl border border-line bg-panel p-6 shadow-page">
            <div className="shimmer size-8 rounded-lg" />
            <div className="shimmer mt-4 h-5 w-3/4 rounded-full" />
            <div className="shimmer mt-3 h-3 w-full rounded-full" />
            <div className="shimmer mt-2 h-3 w-5/6 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
