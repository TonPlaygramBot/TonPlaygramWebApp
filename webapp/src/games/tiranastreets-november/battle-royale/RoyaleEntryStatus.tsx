import { useEffect, useId, useRef } from 'react';
import './royale-entry.css';

type RoyaleEntryStatusProps = {
  failed?: boolean;
  message: string;
  mode: 'solo' | 'duo';
  onExit: () => void;
  onRetry?: () => void;
};

/** Only the loading/recovery presentation. It never starts or alters a match. */
export function RoyaleEntryStatus({ failed=false, message, mode, onExit, onRetry }: RoyaleEntryStatusProps) {
  const titleId=useId(),detailId=useId();
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(failed)heading.current?.focus({preventScroll:true});
  },[failed]);
  return (
    <section className={`royale-entry${failed?' royale-entry--error':''}`}
      role="region"
      aria-labelledby={titleId} aria-describedby={detailId} aria-busy={!failed||undefined}>
      <div className="royale-entry-card">
        <div className="royale-entry-art" aria-hidden="true">
          <div className="royale-entry-grid"/>
          <svg viewBox="0 0 320 150" className="royale-entry-silhouette" focusable="false">
            <defs><linearGradient id={`${titleId}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b5060"/><stop offset="1" stopColor="#162a39"/></linearGradient></defs>
            <path fill={`url(#${titleId}-sky)`} stroke="#91b5bd" strokeWidth="1.2" d="M0 150V100h28V75h28v32h20V57h32V37h22v69h20V87h18v-19h17v38h22V49h35v57h22V80h24v30h32v40Z"/>
            <path fill="none" stroke="#e7b765" strokeWidth="1.3" opacity=".68" d="M0 129h320M87 57v48m11-48v48m22-68v68m98-56v57m11-57v57M30 96h25M210 73h31M210 86h31"/>
            <circle cx="244" cy="32" r="17" fill="#e6b76c" opacity=".73"/>
          </svg>
          <span className="royale-entry-emblem">27</span>
          <span className="royale-entry-art-label">TONPLAYGRAM · CITY EDITION</span>
        </div>
        <div className="royale-entry-content">
          <p className="royale-entry-kicker">TIRANA 27 <span>·</span> {mode.toUpperCase()} VS AI</p>
          <h1 id={titleId} ref={heading} tabIndex={-1}>{failed?'Unable to prepare the city':'Preparing your city'}</h1>
          {failed ? (
            <>
              <p id={detailId} className="royale-entry-copy" role="alert">The game couldn't finish loading. Return to the loadout to try again, or leave the match.</p>
              {!!message&&<details className="royale-entry-details"><summary>View error details</summary><p>{message}</p></details>}
            </>
          ) : (
            <>
              <p id={detailId} className="royale-entry-copy">Getting the 3D scene ready. Your match hasn’t started yet.</p>
              <div className="royale-entry-progress" role="status" aria-live="polite" aria-atomic="true">
                <span className="royale-entry-progress-bar" aria-hidden="true"><span/></span>
                <span className="royale-entry-progress-label">{message || 'Loading game assets'}</span>
              </div>
            </>
          )}
          <div className="royale-entry-actions">
            {failed && onRetry && <button type="button" className="royale-entry-primary" onClick={onRetry}>Return to loadout</button>}
            <button type="button" className="royale-entry-secondary" onClick={onExit}>Leave match</button>
          </div>
        </div>
      </div>
    </section>
  );
}
