/** The shape of a document, while it opens. */
export default function Loading() {
  return (
    <div role="status" aria-label="Opening document" className="aurora min-h-dvh px-2 pt-6 sm:px-6">
      <div className="mx-auto flex max-w-[52rem] items-center gap-3">
        <div className="shimmer h-8 w-8 rounded-lg" />
        <div className="shimmer h-6 w-64 rounded-full" />
      </div>
      <div className="mx-auto mt-6 h-12 max-w-2xl rounded-2xl border border-line bg-panel" />
      <div className="mx-auto mt-8 max-w-[52rem] rounded-xl border border-line bg-panel px-8 py-12 shadow-page sm:px-14">
        <div className="shimmer h-7 w-1/3 rounded-full" />
        {[92, 86, 74, 0, 60, 88, 70].map((w, i) =>
          w ? <div key={i} className="shimmer mt-4 h-3.5 rounded-full" style={{ width: `${w}%` }} /> : <div key={i} className="h-6" />,
        )}
      </div>
    </div>
  );
}
