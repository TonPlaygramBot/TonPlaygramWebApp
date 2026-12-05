import { useEffect, useRef, useState } from 'react';
import { socket } from '../utils/socket.js';
import { getPlayerId } from '../utils/telegram.js';
import { recordLocalCall, updateLocalCall } from '../utils/socialHubState.js';
import { createStandaloneRingingWindow } from '../utils/standaloneRingingWindow.mjs';
import FriendCallOverlay from './FriendCallOverlay.jsx';

// The standalone Social shell does not mount the main app's Layout.
export default function SocialCallController() {
  const [incoming, setIncoming] = useState(null);
  const [active, setActive] = useState(null);
  const [notice, setNotice] = useState('');
  const [answering, setAnswering] = useState(false);
  const incomingRef = useRef(null);
  const activeRef = useRef(null);
  const pendingAnswer = useRef(null);
  const incomingTimer = useRef(null);
  const incomingDeadline = useRef(null);
  const ringing = useRef(null);
  if (!ringing.current) ringing.current = createStandaloneRingingWindow();
  const stageLifecycle = import.meta.env.VITE_MESSENGER_CALL_STAGING === 'true';
  function clearIncoming() {
    clearTimeout(incomingTimer.current);
    pendingAnswer.current = null;
    incomingDeadline.current = null;
    incomingRef.current = null;
    setIncoming(null);
    setAnswering(false);
  }
  useEffect(() => {
    let generation = 0;
    const expire = () => {
      const call = incomingRef.current;
      if (!call || !stageLifecycle) return;
      const remaining = ringing.current.remainingMs(incomingDeadline.current);
      if (remaining > 0) {
        clearTimeout(incomingTimer.current);
        incomingTimer.current = setTimeout(expire, remaining);
        return;
      }
      ringing.current.close(call.roomId);
      if (pendingAnswer.current === call.roomId) {
        // The UX deadline hides the card, but cannot override a pending server ACK.
        setIncoming(null);
        return;
      }
      updateLocalCall(getPlayerId(), call.roomId, 'expired');
      clearIncoming();
    };
    const received = (call) => {
      if (!call?.roomId || activeRef.current || incomingRef.current) return;
      if (stageLifecycle) {
        const deadline = ringing.current.deadlineFor(call);
        if (deadline === null) return;
        incomingDeadline.current = deadline;
      }
      incomingRef.current = call;
      setIncoming(call);
      if (stageLifecycle) expire();
      recordLocalCall(getPlayerId(), call, { direction: 'incoming', status: 'ringing' });
    };
    const start = (event) => {
      const call = event.detail;
      if (!call?.roomId) return;
      activeRef.current = call;
      setActive(call);
      recordLocalCall(getPlayerId(), call, { direction: 'outgoing', status: 'ringing' });
    };
    const accepted = ({ roomId } = {}) => {
      if (!roomId) return;
      updateLocalCall(getPlayerId(), roomId, 'connected');
      if (!stageLifecycle) return;
      ringing.current.close(roomId);
      // This socket may receive the signed event before its own accept acknowledgment.
      if (incomingRef.current?.roomId === roomId && pendingAnswer.current !== roomId) clearIncoming();
    };
    const pushed = (event) => {
      if (!event.detail?.roomId) return;
      const requestGeneration = generation;
      socket.timeout(10000).emit('friendCall:details', { roomId: event.detail.roomId }, (error, response) => {
        if ((!stageLifecycle || requestGeneration === generation) && !error && response?.success && response.call) received(response.call);
      });
    };
    const ended = ({ roomId, reason } = {}) => {
      if (stageLifecycle) ringing.current.close(roomId);
      updateLocalCall(getPlayerId(), roomId, reason || 'ended');
      if (incomingRef.current?.roomId === roomId) clearIncoming();
      if (activeRef.current?.roomId === roomId) { activeRef.current = null; setActive(null); }
    };
    const unavailable = () => {
      generation++;
      if (activeRef.current) updateLocalCall(getPlayerId(), activeRef.current.roomId, 'disconnected');
      if (incomingRef.current) updateLocalCall(getPlayerId(), incomingRef.current.roomId, 'missed');
      clearIncoming();
      activeRef.current = null;
      setActive(null);
    };
    socket.on('social:authentication-required', unavailable);
    socket.on('disconnect', unavailable);
    socket.on('friendCall:incoming', received);
    socket.on('friendCall:accepted', accepted);
    socket.on('friendCall:ended', ended);
    window.addEventListener('friend-call:start', start);
    window.addEventListener('friend-call:incoming-push', pushed);
    if (stageLifecycle) document.addEventListener('visibilitychange', expire);
    return () => {
      generation++;
      clearTimeout(incomingTimer.current);
      document.removeEventListener('visibilitychange', expire);
      socket.off('social:authentication-required', unavailable);
      socket.off('disconnect', unavailable);
      socket.off('friendCall:incoming', received);
      socket.off('friendCall:accepted', accepted);
      socket.off('friendCall:ended', ended);
      window.removeEventListener('friend-call:start', start);
      window.removeEventListener('friend-call:incoming-push', pushed);
      if (activeRef.current) socket.emit('friendCall:end', activeRef.current);
      incomingRef.current = null;
      activeRef.current = null;
    };
  }, [stageLifecycle]);
  function answer() {
    const call = incomingRef.current;
    if (!call || answering || pendingAnswer.current) return;
    if (stageLifecycle && !ringing.current.remainingMs(incomingDeadline.current)) {
      updateLocalCall(getPlayerId(), call.roomId, 'expired');
      clearIncoming();
      return;
    }
    pendingAnswer.current = call.roomId;
    setAnswering(true);
    socket.timeout(10000).emit('friendCall:accept', call, (error, result) => {
      if (incomingRef.current !== call) return;
      setAnswering(false);
      const signedSuccess = result?.success && (!stageLifecycle ||
        (result.call?.roomId === call.roomId && result.call.state === 'accepted'));
      if (error || !signedSuccess) {
        if (stageLifecycle && !ringing.current.remainingMs(incomingDeadline.current)) {
          updateLocalCall(getPlayerId(), call.roomId, 'expired');
        }
        setNotice(result?.error || 'This call is no longer available.');
      } else {
        const next = { ...call, name: call.fromName, photo: call.fromPhoto };
        activeRef.current = next;
        setActive(next);
        updateLocalCall(getPlayerId(), call.roomId, 'connected');
      }
      if (stageLifecycle) ringing.current.close(call.roomId);
      clearIncoming();
    });
  }
  function end() {
    const call = activeRef.current;
    if (call) { socket.emit('friendCall:end', call); updateLocalCall(getPlayerId(), call.roomId, 'ended'); }
    activeRef.current = null;
    setActive(null);
  }
  return <>
    {notice && <div className="social-call-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss call notice">×</button></div>}
    {incoming && <div className="social-call-incoming" role="dialog" aria-modal="true" aria-label="Incoming call">
      <section><p>Incoming {incoming.type === 'video' ? 'video' : 'voice'} call</p><h2>{incoming.fromName || 'Friend'}</h2>
        <div><button disabled={answering} onClick={() => { socket.emit('friendCall:reject', incoming); updateLocalCall(getPlayerId(), incoming.roomId, 'declined'); if (stageLifecycle) ringing.current.close(incoming.roomId); clearIncoming(); }}>Decline</button>
          <button disabled={answering} onClick={answer}>{answering ? 'Connecting…' : 'Accept'}</button></div>
      </section>
    </div>}
    <FriendCallOverlay call={active} displayName="TonPlaygram player" onEnd={end} />
  </>;
}
