import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';

export default function WelcomeAirdropPreview({ compact=false }) {
  return (
    <section id={compact?undefined:'airdrop'} className="hub-section app-theme-panel" aria-label="Welcome Bonus">
      <div className="hub-section-title"><Gift size={20} aria-hidden="true" /><div>
        <h2>Welcome Bonus</h2>
        <p><strong>Not open yet.</strong> Bonus claims are not available.</p>
      </div></div>
      {compact?(
        <nav className="hub-jump-links" aria-label="Welcome Bonus details"><Link to="/earn#airdrop">See campaign details</Link></nav>
      ):(
        <>
          <p>The planned WebApp campaign has a 5,000 TPG signup bonus, 5,000 TPG for completing the Earn Tour, and a 5,000 TPG inviter bonus after the invited friend finishes the tour.</p>
          <p>This preview does not register you, award TPG or take payment. No TON wallet connection is needed to read it.</p>
          <nav className="hub-jump-links" aria-label="Explore Earn"><a href="#tasks">Explore Tasks</a><a href="#mining">Explore Mining</a></nav>
        </>
      )}
    </section>
  );
}
