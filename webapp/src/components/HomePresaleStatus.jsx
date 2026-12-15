import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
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
    <section ref={section} id="tpg-presale" aria-labelledby="tpg-presale-title" className="launch-card launch-sale">
      <header>
        <span className="launch-icon"><LockKeyhole size={19} aria-hidden /></span>
        <h2 id="tpg-presale-title">TPG presale</h2>
        <span className="launch-tag">Not open</span>
      </header>
      <p>Do not send funds. No sale date, price or contract address has been announced.</p>
      <p className="launch-note" role="status">
        {loading ? 'Checking availability…' : data ? 'Server confirmed · Purchases disabled' : 'Live status unavailable. Purchases remain disabled.'}
      </p>
      {expanded && (
        <>
          <h3>Before a sale can open</h3>
          <ul className="launch-list">
            {Object.entries(SALE_CHECKS).map(([id, label]) => (
              <li key={id}><span>{label}</span><small>{data ? 'Pending' : 'Unverified'}</small></li>
            ))}
          </ul>
        </>
      )}
      <details open={expanded}>
        <summary><ShieldCheck size={17} aria-hidden /> How to verify an announcement</summary>
        <p>Check this page and the official channels. Ignore payment requests in direct messages. Never share your wallet recovery phrase.</p>
        <p>In-app TPG is a game reward. Earning it or connecting a wallet does not reserve a presale allocation.</p>
      </details>
      <nav className="launch-links" aria-label="TPG presale information">
        {expanded ? <Link to="/#tpg-presale">Back to Home</Link> : <Link to="/presale">Presale details</Link>}
        <Link to="/roadmap">Roadmap</Link>
        <Link to="/tokenomics">How TPG works</Link>
      </nav>
    </section>
  );
}
