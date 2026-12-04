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
          <p>Get 5,000 TPG when you sign up. Get another 5,000 TPG when one friend signs up through your invite link. Sending an invite alone doesn’t earn a bonus.</p>
          <p>Rewards are in-app TPG.</p>
          <nav className="hub-jump-links" aria-label="Explore Earn"><a href="#tasks">Explore Tasks</a><a href="#mining">Explore Mining</a></nav>
        </>
      )}
    </section>
  );
}
