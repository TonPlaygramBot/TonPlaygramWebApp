import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useLaunchStatus from '../hooks/useLaunchStatus.js';
import { readPresale, SALE_CHECKS } from '../utils/launchApi.js';
import '../styles/launch.css';

export default function HomePresaleStatus({ expanded = false }) {
  const section = useRef(null);
  const location = useLocation();
  const { data, loading } = useLaunchStatus(readPresale);
  useEffect(() => {
    if (location.hash === '#tpg-presale') section.current?.scrollIntoView?.({ block: 'start' });
  }, [location.hash, location.key]);

  return (
    <>
      <section
        ref={section}
        id="tpg-presale"
        aria-labelledby="tpg-presale-title"
        className="w-full scroll-mt-4 rounded-2xl border border-sky-400/20 bg-surface/60 px-4 py-4"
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
        <p className="mt-1 text-xs text-subtext" role="status">
          {loading ? 'Checking availability…' : data ? 'Server confirmed · Purchases disabled' : 'Live status unavailable. Purchases remain disabled.'}
        </p>
        <details open={expanded} className="mt-2 text-sm text-subtext">
          <summary className="cursor-pointer py-2 font-semibold">How to verify a presale announcement</summary>
          <p>TonPlayGram has announced no sale date, price or official contract address. Check this page before acting on any message. Never share a wallet recovery phrase.</p>
          <p className="mt-2">TPG earned in games is an in-app reward. It does not reserve a presale allocation.</p>
        </details>
        <nav className="hub-jump-links" aria-label="TPG presale information">
          {expanded ? <Link to="/#tpg-presale">Back to Home</Link> : <Link to="/presale">Presale details</Link>}
          <Link to="/roadmap">Roadmap</Link>
          <Link to="/tokenomics">How TPG works</Link>
        </nav>
      </section>
      {expanded && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface/60 p-4 text-sm text-subtext">
          <h2 className="text-base font-bold text-text">What needs to happen first?</h2>
          <p>The proposed TON launch still needs legal, security and economic review.</p>
          <ul className="launch-list">
            {Object.entries(SALE_CHECKS).map(([id, label]) => (
              <li key={id}><span>{label}</span><small>{data ? 'Pending' : 'Unverified'}</small></li>
            ))}
          </ul>
          <p>Connecting a wallet or sending funds to someone in a direct message cannot secure a place.</p>
        </section>
      )}
    </>
  );
}
