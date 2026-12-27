import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Video, VideoOff, Mic, MicOff, PhoneOff, X, ChevronUp, ChevronDown } from 'lucide-react';
import useLiveVideoChat from '../../hooks/useLiveVideoChat.js';
import { RemoteVideo } from '../../components/GameLiveAvatarOverlay.jsx';
import './video.css';

function TableCall({ code, onClose }) {
  const [joining, setJoining] = useState(false);
  const [small, setSmall] = useState(false);
  const accountId = window.localStorage.getItem('accountId') || '';
  const call = useLiveVideoChat({
    roomId: 'live-oligarchs-' + code,
    displayName: 'Lojtari',
    enabled: true,
    matchAccountId: accountId
  });
  const { microphone, camera } = call.mediaState;

  return createPortal(
    <aside className="olig-call" aria-label="Video me lojtarët në tavolinë">
      {call.isConnected ? (
        <>
          <div className="olig-call-feeds" hidden={small}>
            <div>
              <RemoteVideo
                muted
                avatarOnly
                peer={{ displayName: 'Ti', stream: call.localStream, mediaState: call.mediaState }}
              />
            </div>
            {call.remotePeers.map((peer) => (
              <div key={peer.socketId} title={peer.displayName}>
                <RemoteVideo avatarOnly peer={peer} />
              </div>
            ))}
          </div>
          <button
            type="button"
            aria-label={small ? 'Shfaq videot' : 'Fshih videot'}
            onClick={() => setSmall(!small)}
          >
            {small ? <ChevronDown /> : <ChevronUp />}
          </button>
          <button
            type="button"
            aria-label={microphone ? 'Fik mikrofonin' : 'Ndiz mikrofonin'}
            onClick={call.toggleMicrophone}
          >
            {microphone ? <Mic /> : <MicOff />}
          </button>
          <button
            type="button"
            aria-label={camera ? 'Fik kamerën' : 'Ndiz kamerën'}
            onClick={call.toggleCamera}
          >
            {camera ? <Video /> : <VideoOff />}
          </button>
        </>
      ) : call.error || !accountId ? (
        <span role="alert">
          {!accountId
            ? 'Hyr me llogarinë tënde për të përdorur videon.'
            : 'Videoja nuk u lidh. Kontrollo hyrjen në llogari dhe lejet e kamerës e mikrofonit.'}
        </span>
      ) : joining ? (
        <span role="status">{call.verifyingAccount ? 'Po verifikojmë llogarinë…' : 'Po lidhemi…'}</span>
      ) : (
        <button
          className="olig-call-join"
          type="button"
          onClick={() => {
            setJoining(true);
            call.startLiveChat();
          }}
        >
          <Video /> Bashkohu me kamerë dhe mikrofon
        </button>
      )}
      <button
        className="olig-call-exit"
        type="button"
        aria-label={call.isConnected ? 'Mbyll telefonatën' : 'Anulo'}
        onClick={onClose}
      >
        {call.isConnected ? <PhoneOff /> : <X />}
      </button>
    </aside>,
    document.body
  );
}

export default function VideoCall({ code }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <button
        type="button"
        aria-label="Video në tavolinë"
        aria-expanded={open === code}
        onClick={() => setOpen(open === code ? null : code)}
      >
        <Video size={19} />
      </button>
      {open === code && code && <TableCall code={code} onClose={() => setOpen(null)} />}
    </>
  );
}
