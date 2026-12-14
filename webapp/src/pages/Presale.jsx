import { useEffect, useRef } from 'react';
import HomePresaleStatus from '../components/HomePresaleStatus.jsx';
import SocialChannels from '../components/SocialChannels.jsx';

export default function Presale() {
  const page = useRef(null);
  useEffect(() => {
    page.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  return (
    <article ref={page} className="home-page app-theme-page space-y-4">
      <h1 className="text-xl font-bold">TPG launch information</h1>
      <HomePresaleStatus expanded />
      <section className="space-y-3 rounded-2xl border border-border bg-surface/60 p-4 text-sm text-subtext">
        <h2 className="text-base font-bold text-text">What needs to happen first?</h2>
        <p>The proposed TON launch still needs legal, security and economic review.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Published terms must explain who can participate, which countries are eligible and what risks apply.</li>
          <li>The team must verify the contract and publish the network and official address.</li>
          <li>Pricing, allocation, delivery and any restrictions must be disclosed before participation.</li>
        </ul>
        <p>Connecting a wallet or sending funds to someone in a direct message cannot secure a place.</p>
      </section>
      <SocialChannels />
    </article>
  );
}
