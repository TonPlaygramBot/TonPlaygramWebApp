import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import RoomSelector from './RoomSelector.jsx';
import GiftPopup from './GiftPopup.jsx';
import GiftIcon from './GiftIcon.jsx';
import { FaCircle, FaDesktop, FaPhone, FaTimes, FaTv, FaUserPlus, FaVideo } from 'react-icons/fa';
import { getAccountInfo, getSnakeResults, getWatchCount } from '../utils/api.js';
import { NFT_GIFTS } from '../utils/nftGifts.js';
import { inviteGamesCatalog } from '../config/gamesCatalog.js';
import { getGameThumbnail } from '../config/gameAssets.js';

function getGameFromTableId(id) {
  if (!id) return 'snake';
  const lowerId = String(id).toLowerCase();
  const matched = inviteGamesCatalog.find((game) => {
    const slug = String(game.slug || '').toLowerCase();
    if (!slug) return false;
    const normalizedSlug = slug.replace(/[^a-z0-9]/g, '');
    return lowerId.startsWith(`${slug}-`) || lowerId.startsWith(`${normalizedSlug}-`);
  });
  if (matched?.slug) return matched.slug;
  return 'snake';
}

export default function PlayerInvitePopup({
  open,
  player,
  stake,
  onStakeChange,
  onInvite,
  onClose,
  onlineStatus,
  friendship = 'none',
  friendRequestError,
  onAddFriend,
  onCall,
  profileOnly = false,
}) {
  const [info, setInfo] = useState(null);
  const [records, setRecords] = useState([]);
  const [giftOpen, setGiftOpen] = useState(false);
  const [game, setGame] = useState('snake');
  const [watchCount, setWatchCount] = useState(0);
  const [watchFrame, setWatchFrame] = useState(null);

  useEffect(() => {
    if (!open || !player) return;
    if (player.accountId) {
      getAccountInfo(player.accountId)
        .then(setInfo)
        .catch(() => {});
    }
    getSnakeResults()
      .then((data) => {
        const name =
          player.nickname || `${player.firstName || ''} ${player.lastName || ''}`.trim();
        const rec = (data.results || []).filter(
          (r) => r.winner === name || (Array.isArray(r.participants) && r.participants.includes(name))
        );
        setRecords(rec.slice(0, 5));
      })
      .catch(() => {});
  }, [open, player]);

  useEffect(() => {
    if (!open || !player?.currentTableId) return;
    getWatchCount(player.currentTableId)
      .then((c) => setWatchCount(c.count))
      .catch(() => {});
  }, [open, player]);

  useEffect(() => {
    if (!open) setWatchFrame(null);
  }, [open, player?.currentTableId]);

  if (!open || !player) return null;

  const gifts = info?.gifts || [];
  const balance = info?.balance ?? player.balance;
  const name = player.nickname || `${player.firstName || ''} ${player.lastName || ''}`.trim();
  const isPlaying = !!player.currentTableId;
  const statusLabel = isPlaying ? 'Playing' : onlineStatus || 'offline';
  const statusColor = isPlaying
    ? 'text-red-500'
    : statusLabel === 'online'
      ? 'text-green-500'
      : statusLabel === 'busy'
        ? 'text-orange-500'
        : 'text-gray-500';
  const inviteGames = inviteGamesCatalog.map((catalogGame) => ({
    id: catalogGame.slug,
    src: getGameThumbnail(catalogGame.slug) || catalogGame.image,
    alt: catalogGame.name,
  }));

  const openWatchFrame = () => {
    if (!player?.currentTableId) return;
    const liveGame = getGameFromTableId(player.currentTableId);
    setWatchFrame({
      game: liveGame,
      tableId: player.currentTableId,
      url: `/games/${liveGame}?table=${player.currentTableId}&watch=1`,
    });
  };

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-70"
        onClick={onClose}
      >
        <div
          className="bg-surface border border-border rounded p-4 space-y-3 w-96 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-center space-y-1">
            <img
              src={player.photo || player.photoUrl || '/assets/icons/profile.svg'}
              alt="user"
              className="w-24 h-24 rounded-full mx-auto"
            />
            <p className="font-semibold">{name}</p>
            <p className="text-xs flex items-center justify-center gap-1 capitalize">
              <FaCircle className={statusColor} size={9} />
              <span>{statusLabel}</span>
              {isPlaying && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openWatchFrame();
                  }}
                  className="text-white ml-1 inline-flex items-center gap-1"
                  title="Watch as spectator"
                >
                  <FaDesktop />
                </button>
              )}
            </p>
            {player.accountId && (
              <p className="text-sm break-all">
                <span className="text-white-shadow">Account:</span>{' '}
                <span className="text-yellow-400 text-outline-black">
                  {player.accountId}
                </span>
              </p>
            )}
            {balance !== undefined && (
              <p className="text-sm flex items-center justify-center gap-1">
                <span className="text-white-shadow">Balance:</span>
                <img
                  src="/assets/icons/file_00000000362481f7978631c42572193f.png"
                  alt="TPG"
                  className="inline w-4 h-4"
                />
                <span className="text-yellow-400 text-outline-black">
                  {balance}
                </span>
              </p>
            )}
            {player.currentTableId && (
              <div className="flex items-center justify-center gap-1 mt-1 text-sm">
                <span className="text-red-500">Playing</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openWatchFrame();
                  }}
                  className="text-white flex items-center space-x-1"
                >
                  <FaTv className="text-brand-gold" />
                  <span>Watch</span>
                  <span className="text-green-500">{watchCount}</span>
                </button>
              </div>
            )}
          </div>
          <div>
            <h4 className="font-semibold">NFTs</h4>
            <div className="flex space-x-1 overflow-x-auto">
              {gifts.length ? (
                gifts.map((g) => {
                  const gi = NFT_GIFTS.find((x) => x.id === g.gift) || {};
                  return (
                    <GiftIcon
                      key={g._id}
                      icon={gi.icon}
                      className="w-5 h-5"
                      title={gi.name || g.gift}
                    />
                  );
                })
              ) : (
                <p className="text-sm text-subtext">None</p>
              )}
            </div>
          </div>
          <div>
            <h4 className="font-semibold">Recent Games</h4>
            <ul className="text-sm space-y-0.5 list-disc list-inside">
              {records.length ? (
                records.map((r, idx) => (
                  <li key={idx} className="break-all">
                    <span className="font-semibold">{r.winner}</span> vs{' '}
                    {r.participants.filter((p) => p !== r.winner).join(', ') || 'AI'}
                  </li>
                ))
              ) : (
                <li>No records</li>
              )}
            </ul>
          </div>
          {!profileOnly && <div className="space-y-1">
            <p className="font-semibold text-white-shadow">Game</p>
            <div className="flex flex-wrap justify-center gap-2">
              {inviteGames.map((g) => (
                <img
                  key={g.id}
                  src={g.src}
                  alt={g.alt}
                  onClick={() => setGame(g.id)}
                  className={`w-14 h-14 rounded cursor-pointer border-2 ${
                    game === g.id ? 'border-yellow-400 bg-yellow-100' : 'border-border'
                  }`}
                />
              ))}
            </div>
          </div>}
          {!profileOnly && <RoomSelector
            selected={stake}
            onSelect={onStakeChange}
            tokens={['TPG']}
          />}
          <p role="status" className="text-center text-sm text-white">
            {friendship === 'pending' ? 'Friend request sent. Waiting for acceptance.'
              : friendship === 'incoming' ? 'This player sent you a request. Open Messages to respond.' : ''}
          </p>
          {friendRequestError && <p role="alert" className="text-center text-sm text-red-200">{friendRequestError}</p>}
          <div className="flex justify-center gap-2">
            {friendship === 'friend' ? <>
              <button onClick={() => onCall?.('voice')} className="px-3 py-2 bg-emerald-600 rounded text-white" aria-label={`Voice call ${name}`}><FaPhone /></button>
              <button onClick={() => onCall?.('video')} className="px-3 py-2 bg-cyan-600 rounded text-white" aria-label={`Video call ${name}`}><FaVideo /></button>
            </> : (
              <button
                onClick={onAddFriend}
                disabled={['pending', 'incoming', 'sending', 'unavailable'].includes(friendship)}
                className="inline-flex items-center gap-1 px-2 py-1 bg-cyan-700 rounded text-white text-sm disabled:opacity-60"
              >
                <FaUserPlus aria-hidden="true" /> {{
                  pending: 'Request sent',
                  sending: 'Sending…',
                  incoming: 'Request received',
                  unavailable: 'Friend request unavailable',
                }[friendship] || 'Add friend'}
              </button>
            )}
            {!profileOnly && <button
              onClick={() => onInvite(game)}
              className="px-2 py-1 bg-primary hover:bg-primary-hover rounded text-white-shadow text-sm"
            >
              Invite
            </button>}
            <button
              onClick={() => setGiftOpen(true)}
              className="px-2 py-1 bg-primary hover:bg-primary-hover rounded text-white-shadow text-sm"
            >
              Send NFT
            </button>
            <button
              onClick={onClose}
              className="px-2 py-1 bg-primary hover:bg-primary-hover rounded text-white-shadow text-sm"
            >
              Close
            </button>
          </div>
        </div>
      </div>
      {watchFrame && (
        <div className="fixed inset-0 z-[60] bg-black/85 p-3 flex items-center justify-center">
          <div className="relative bg-surface border border-border rounded-xl w-full max-w-md h-[85vh] overflow-hidden">
            <button
              type="button"
              onClick={() => setWatchFrame(null)}
              className="absolute top-2 right-2 z-10 rounded-full bg-black/70 text-white p-2"
              aria-label="Close live game frame"
            >
              <FaTimes size={14} />
            </button>
            <div className="p-3 pr-10 text-sm text-white/90 border-b border-border">
              Live game stream • watch, chat and send gifts
            </div>
            <iframe
              src={watchFrame.url}
              title={`Live game ${watchFrame.game}`}
              className="w-full h-[calc(85vh-48px)] bg-black"
              allow="clipboard-read; clipboard-write"
            />
          </div>
        </div>
      )}
      <GiftPopup
        open={giftOpen}
        onClose={() => setGiftOpen(false)}
        players={[{
          id: player.accountId,
          name,
          photoUrl: player.photo || player.photoUrl || '/assets/icons/profile.svg',
          index: 0,
        }]}
        senderIndex={0}
      />
    </>,
    document.body
  );
}
