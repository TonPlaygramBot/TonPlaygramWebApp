export default function HomePresaleStatus() {
  return (
    <section
      id="tpg-presale"
      aria-labelledby="tpg-presale-title"
      className="w-full rounded-2xl border border-sky-400/20 bg-surface/60 px-4 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tpg-presale-title" className="text-base font-bold">
          TPG presale
        </h2>
        <span className="rounded-full border border-amber-400/40 px-2.5 py-1 text-xs font-semibold">
          Not open
        </span>
      </div>
      <p className="mt-2 text-sm text-subtext">
        Purchases and payments are not available yet. Do not send funds for a TPG purchase.
      </p>
      <p className="mt-1 text-sm text-subtext">
        When the presale opens, purchase instructions will appear on this page.
      </p>
    </section>
  );
}
