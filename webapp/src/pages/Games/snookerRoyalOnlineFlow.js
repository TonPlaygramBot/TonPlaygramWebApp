import {
  ensureAccountId,
  getTelegramFirstName,
  getTelegramId,
  getTelegramUsername
} from '../../utils/telegram.js';
import { getAccountBalance, addTransaction } from '../../utils/api.js';
import { socket, refreshSocketAuthIdentity } from '../../utils/socket.js';

const DEFAULT_SEAT_TIMEOUT_MS = 12000;
const DEFAULT_MATCH_TIMEOUT_MS = 30000;
const DEFAULT_SOCKET_CONNECT_TIMEOUT_MS = 15000;
const DEFAULT_REGISTER_TIMEOUT_MS = 6000;
const DEFAULT_SOCKET_READY_ATTEMPTS = 3;
const DEFAULT_REGISTER_ATTEMPTS = 3;

function resolveTpcAccountNumber(player) {
  if (!player || typeof player !== 'object') return '';
  return String(
    player.tpcAccountNumber ??
      player.accountId ??
      player.playerId ??
      player.id ??
      ''
  ).trim();
}

function logSupportError(message, error, context = {}) {
  // Surface in console for support teams; caller will also show inline errors.
  console.error('[SnookerRoyalLobby]', message, { ...context, error });
}

function clearTimeoutSafely(ref) {
  if (ref?.current) {
    clearTimeout(ref.current);
    ref.current = null;
  }
}

async function ensureSocketReady(
  socketInstance,
  timeoutMs = DEFAULT_SOCKET_CONNECT_TIMEOUT_MS
) {
  if (!socketInstance) return false;
  if (socketInstance.connected) return true;

  return await new Promise((resolve) => {
    let settled = false;
    let timer;
    let lastError = null;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      socketInstance.off?.('connect', onConnect);
      socketInstance.off?.('connect_error', onConnectError);
      socketInstance.off?.('error', onConnectError);
      if (!ok && lastError) {
        logSupportError('Socket connect failed', lastError);
      }
      resolve(ok);
    };

    const onConnect = () => finish(true);
    const onConnectError = (error) => {
      lastError = error || lastError;
      // Mobile connections can emit temporary connect errors before succeeding.
      // Keep waiting until timeout so we avoid false negatives and unnecessary stake refunds.
    };

    timer = setTimeout(() => finish(socketInstance.connected), timeoutMs);

    socketInstance.once?.('connect', onConnect);
    socketInstance.once?.('connect_error', onConnectError);
    socketInstance.once?.('error', onConnectError);
    try {
      socketInstance.connect?.();
    } catch (error) {
      lastError = error;
      finish(false);
    }
  });
}

function setSocketIdentity(socketInstance, accountId) {
  if (!socketInstance || !accountId) return;
  try {
    if (socketInstance === socket) {
      refreshSocketAuthIdentity({ accountId: String(accountId) });
      return;
    }
    const existingAuth =
      socketInstance.auth && typeof socketInstance.auth === 'object'
        ? socketInstance.auth
        : {};
    socketInstance.auth = {
      ...existingAuth,
      accountId: String(accountId)
    };
  } catch (error) {
    logSupportError('Socket identity setup failed', error, { accountId });
  }
}

async function ensureSocketRegistered(
  socketInstance,
  accountId,
  timeoutMs = DEFAULT_REGISTER_TIMEOUT_MS
) {
  if (!socketInstance || !accountId) return false;

  return await new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(false);
    }, timeoutMs);

    try {
      socketInstance.emit(
        'register',
        { tpcAccountNumber: accountId, tpcAccountId: accountId },
        (res) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(!!res?.success);
        }
      );
    } catch (error) {
      clearTimeout(timer);
      logSupportError('Socket register emit failed', error, { accountId });
      resolve(false);
    }
  });
}

async function ensureSocketReadyWithRetry(
  socketInstance,
  timeoutMs = DEFAULT_SOCKET_CONNECT_TIMEOUT_MS,
  maxAttempts = DEFAULT_SOCKET_READY_ATTEMPTS
) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const ready = await ensureSocketReady(socketInstance, timeoutMs);
    if (ready) return true;
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  return false;
}

async function ensureSocketRegisteredWithRetry(
  socketInstance,
  accountId,
  timeoutMs = DEFAULT_REGISTER_TIMEOUT_MS,
  maxAttempts = DEFAULT_REGISTER_ATTEMPTS
) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const registered = await ensureSocketRegistered(
      socketInstance,
      accountId,
      timeoutMs
    );
    if (registered) return true;
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  return false;
}

async function recoverSocketIdentity({
  socketInstance,
  accountId,
  socketConnectTimeoutMs,
  registerTimeoutMs
}) {
  setSocketIdentity(socketInstance, accountId);
  const ready = await ensureSocketReady(socketInstance, socketConnectTimeoutMs);
  if (!ready) return false;
  return ensureSocketRegistered(socketInstance, accountId, registerTimeoutMs);
}

export async function runSnookerRoyalOnlineFlow({
  stake,
  tableId,
  variant,
  ballSet,
  playType,
  mode,
  tableSize,
  avatar,
  deps = {},
  state,
  refs,
  timeouts = {},
  onGameStart
}) {
  const {
    ensureAccountId: ensureAccountIdFn = ensureAccountId,
    getAccountBalance: getAccountBalanceFn = getAccountBalance,
    addTransaction: addTransactionFn = addTransaction,
    getTelegramId: getTelegramIdFn = getTelegramId,
    getTelegramFirstName: getTelegramFirstNameFn = getTelegramFirstName,
    getTelegramUsername: getTelegramUsernameFn = getTelegramUsername,
    socket: socketInstance = socket
  } = deps;
  const {
    setMatchingError,
    setMatchStatus,
    setMatching,
    setIsSearching,
    setMatchPlayers,
    setReadyList,
    setSpinningPlayer
  } = state;
  const {
    accountIdRef,
    matchPlayersRef,
    pendingTableRef,
    cleanupRef,
    spinIntervalRef,
    stakeDebitRef,
    matchTimeoutRef,
    seatTimeoutRef
  } = refs;

  const seatTimeoutMs = timeouts.seat ?? DEFAULT_SEAT_TIMEOUT_MS;
  const matchmakingTimeoutMs = timeouts.matchmaking ?? DEFAULT_MATCH_TIMEOUT_MS;
  const socketConnectTimeoutMs =
    timeouts.socketConnect ?? DEFAULT_SOCKET_CONNECT_TIMEOUT_MS;
  const registerTimeoutMs = timeouts.register ?? DEFAULT_REGISTER_TIMEOUT_MS;
  const requestedTableId =
    typeof tableId === 'string' && tableId.trim() ? tableId.trim() : undefined;
  const normalizedTableSize =
    typeof tableSize === 'string' && tableSize.trim()
      ? tableSize.trim()
      : undefined;

  const telegramId = getTelegramIdFn?.();

  setMatchingError('');
  setMatchStatus('Checking your TPG account…');
  setMatching(true);
  setIsSearching(true);

  let sessionDebit = null;
  const refundStake = async (reason, extra = {}) => {
    const debit = sessionDebit;
    if (!debit) return false;
    // Claim this session's refund before awaiting the network. Another cancel
    // or timeout must never issue a second credit for the same debit.
    sessionDebit = null;
    if (stakeDebitRef.current === debit) stakeDebitRef.current = null;
    const {
      telegramId: debitedTelegram,
      accountId: debitedAccount,
      amount
    } = debit;
    try {
      await addTransactionFn(debitedTelegram, amount, 'stake_refund', {
        game: 'snookerroyale-online',
        players: 2,
        accountId: debitedAccount,
        reason,
        ...extra
      });
      return true;
    } catch (error) {
      logSupportError('Stake refund failed', error, { reason, extra });
      return false;
    }
  };

  const clearTimers = () => {
    clearTimeoutSafely(matchTimeoutRef);
    clearTimeoutSafely(seatTimeoutRef);
  };

  // The stake belongs to this matchmaking session, not to a particular
  // Socket.IO transport. Telegram mobile WebViews routinely replace their
  // transport while an app is backgrounded, so keep the session alive and
  // restore its authoritative seat after reconnecting.
  let sessionActive = true;
  let reconnectRecoveryInFlight = false;
  let completedTableId = '';
  let unresolvedAfterDisconnect = false;
  const clearedCleanup = () => {};

  let accountId;
  cleanupRef.current = cleanupLobby;
  try {
    accountId = await ensureAccountIdFn();
    if (!sessionActive) return { success: false };
    accountIdRef.current = accountId;
  } catch (error) {
    if (!sessionActive) return { success: false };
    setMatchingError('Unable to verify your TPG account. Please retry.');
    setMatchStatus('');
    setMatching(false);
    setIsSearching(false);
    logSupportError('ensureAccountId failed', error);
    return { success: false };
  }

  try {
    const balRes = await getAccountBalanceFn(accountId);
    if (!sessionActive) return { success: false };
    const balance = balRes?.balance || 0;
    if (balance < stake.amount) {
      setMatchingError('Insufficient balance for this stake.');
      setMatchStatus('');
      setMatching(false);
      setIsSearching(false);
      return { success: false };
    }
  } catch (error) {
    if (!sessionActive) return { success: false };
    setMatchingError('Could not check your balance. Please try again.');
    setMatchStatus('');
    setMatching(false);
    setIsSearching(false);
    logSupportError('getAccountBalance failed', error, { accountId });
    return { success: false };
  }

  // Some mobile sessions can initialize socket auth before accountId is available.
  // Ensure the current accountId is attached to the next handshake attempt.
  setSocketIdentity(socketInstance, accountId);

  try {
    await addTransactionFn(telegramId, -stake.amount, 'stake', {
      game: 'snookerroyale-online',
      players: 2,
      accountId
    });
    sessionDebit = { telegramId, accountId, amount: stake.amount };
    if (!sessionActive) {
      await refundStake('manual_cleanup', { account: accountId });
      return { success: false };
    }
    stakeDebitRef.current = sessionDebit;
  } catch (error) {
    if (!sessionActive) return { success: false };
    setMatchingError('Unable to reserve your stake. Please retry.');
    setMatchStatus('');
    setMatching(false);
    setIsSearching(false);
    logSupportError('addTransaction debit failed', error, {
      accountId,
      telegramId
    });
    return { success: false };
  }

  const socketReady = await ensureSocketReadyWithRetry(
    socketInstance,
    socketConnectTimeoutMs
  );
  if (!sessionActive) return { success: false };
  if (!socketReady) {
    setMatchingError('Unable to reach the online arena. Please retry.');
    await cleanupLobby({ account: accountId, refundReason: 'socket_registration_failed', keepError: true });
    return { success: false };
  }

  const socketRegistered = await ensureSocketRegisteredWithRetry(
    socketInstance,
    accountId,
    registerTimeoutMs
  );
  if (!sessionActive) return { success: false };
  if (!socketRegistered) {
    setMatchingError('Unable to sync your online session. Please retry.');
    await cleanupLobby({ account: accountId, refundReason: 'socket_register_ack_failed', keepError: true });
    return { success: false };
  }

  function handleLobbyUpdate({
    tableId: tid,
    players: list = [],
    ready = []
  } = {}) {
    if (!tid || tid !== pendingTableRef.current) return;
    setMatchPlayers(list);
    matchPlayersRef.current = list;
    setReadyList(ready);
    const others = list.filter(
      (p) =>
        resolveTpcAccountNumber(p) &&
        resolveTpcAccountNumber(p) !== String(accountId)
    );
    setMatchStatus(
      others.length > 0
        ? 'Opponent joined. Locking seats…'
        : 'Waiting for another player…'
    );
  }

  function clearSpinInterval() {
    if (spinIntervalRef?.current) {
      clearInterval(spinIntervalRef.current);
      spinIntervalRef.current = null;
    }
  }

  async function cleanupLobby({
    account = accountIdRef.current,
    skipRefReset,
    preserveSeat = false,
    refundReason,
    keepError
  } = {}) {
    if (!sessionActive) return;
    sessionActive = false;
    if (!skipRefReset && cleanupRef.current === cleanupLobby) cleanupRef.current = clearedCleanup;
    socketInstance.off('lobbyUpdate', handleLobbyUpdate);
    socketInstance.off('gameStart', handleGameStart);
    socketInstance.off('gameStarted', handleGameStart);
    socketInstance.off('disconnect', handleSocketDisconnect);
    socketInstance.off('connect', handleSocketReconnect);
    if (!preserveSeat && !unresolvedAfterDisconnect && pendingTableRef.current && account) {
      socketInstance.emit('leaveLobby', {
        tpcAccountNumber: account,
        tpcAccountId: account,
        tableId: pendingTableRef.current
      });
    }
    pendingTableRef.current = '';
    clearSpinInterval();
    clearTimers();
    setMatchPlayers([]);
    matchPlayersRef.current = [];
    setReadyList([]);
    setMatchStatus('');
    setMatching(false);
    setSpinningPlayer('');
    setIsSearching(false);
    if (!keepError) setMatchingError('');
    if (sessionDebit && !unresolvedAfterDisconnect) {
      await refundStake(refundReason || 'manual_cleanup', { account });
    }
  }

  const triggerTimeoutRefund = (reason, message, extra = {}) => {
    if (unresolvedAfterDisconnect) {
      setMatchStatus('Waiting to restore your online seat…');
      setMatchingError('Could not verify the match status. Reconnect to resume.');
      logSupportError(message, null, { reason, ...extra });
      return;
    }
    setMatchStatus('');
    setMatchingError(message);
    cleanupLobby({ account: accountId, refundReason: reason, keepError: true });
    logSupportError(message, null, { reason, ...extra });
  };

  function handleGameStart({
    tableId: startedId,
    players: joined = [],
    currentTurn,
    meta
  } = {}) {
    if (!sessionActive || !startedId || startedId !== pendingTableRef.current) return;
    const roster =
      Array.isArray(joined) && joined.length > 0
        ? joined
        : matchPlayersRef.current;
    completedTableId = startedId;
    if (stakeDebitRef.current === sessionDebit) stakeDebitRef.current = null;
    sessionDebit = null;
    clearTimers();
    cleanupLobby({
      account: accountId,
      skipRefReset: true,
      preserveSeat: true,
      keepError: true
    });
    onGameStart?.({
      tableId: startedId,
      roster,
      accountId,
      currentTurn,
      matchMeta: meta
    });
  }

  seatTimeoutRef.current = setTimeout(() => {
    triggerTimeoutRefund(
      'seat_ack_timeout',
      'Timed out while joining the online arena.',
      { accountId }
    );
  }, seatTimeoutMs);

  socketInstance.on('lobbyUpdate', handleLobbyUpdate);
  socketInstance.on('gameStart', handleGameStart);
  socketInstance.on('gameStarted', handleGameStart);
  socketInstance.on('disconnect', handleSocketDisconnect);
  socketInstance.on('connect', handleSocketReconnect);

  function startMatchTimeout(tableId) {
    clearTimeoutSafely(matchTimeoutRef);
    matchTimeoutRef.current = setTimeout(() => {
      triggerTimeoutRefund(
        'matchmaking_timeout',
        'Matchmaking timed out.',
        {
          accountId,
          tableId
        }
      );
    }, matchmakingTimeoutMs);
  }

  let seatAttempts = 0;
  let seatRequestGeneration = 0;
  const maxSeatAttempts = 2;
  const seatPlayer = (recoveryTableId) => {
    if (!sessionActive || !socketInstance.connected) return;
    seatAttempts += 1;
    const requestGeneration = ++seatRequestGeneration;
    socketInstance.emit(
      'seatTable',
      {
        accountId,
        tpcAccountNumber: accountId,
        tpcAccountId: accountId,
        stake: stake.amount,
        token: stake.token,
        gameType: 'snookerroyale',
        maxPlayers: 2,
        // Prefer the table already acknowledged by the server when restoring
        // a dropped mobile transport. If that table expired, the server safely
        // falls back to the compatible quick-match queue.
        tableId: recoveryTableId || requestedTableId,
        mode,
        variant,
        ballSet,
        tableSize: normalizedTableSize,
        playType,
        // The TPG account number remains the authoritative seat key, but is
        // never repurposed as public profile text in the lobby.
        playerName:
          getTelegramUsernameFn?.() || getTelegramFirstNameFn?.() || 'Player',
        avatar,
        // Match Chess Battle Royal's server-authoritative ready-on-seat flow.
        // confirmReady remains below for compatibility with cached clients.
        ready: true
      },
      (res) => {
        if (!sessionActive) {
          // A confirmation can arrive after Cancel. Release that particular
          // seat, except when gameplay already took ownership of it.
          if (cleanupRef.current === clearedCleanup && res?.success && res.tableId && res.tableId !== completedTableId && !res.started) {
            socketInstance.emit('leaveLobby', {
              tpcAccountNumber: accountId,
              tpcAccountId: accountId,
              tableId: res.tableId
            });
          }
          return;
        }
        if (requestGeneration !== seatRequestGeneration) return;
        clearTimeoutSafely(seatTimeoutRef);
        setIsSearching(false);
        if (!res?.success || !res.tableId) {
          const isRegistrationError =
            res?.error === 'register_required' ||
            res?.error === 'identity_mismatch';
          const shouldRetry =
            (isRegistrationError || res?.error === 'rate_limited') &&
            seatAttempts < maxSeatAttempts;
          if (shouldRetry) {
            const retrySeat = async () => {
              if (isRegistrationError) {
                setMatchStatus('Resyncing your online session…');
                const recovered = await recoverSocketIdentity({
                  socketInstance,
                  accountId,
                  socketConnectTimeoutMs,
                  registerTimeoutMs
                });
                if (!sessionActive) return;
                if (!recovered) {
                  triggerTimeoutRefund(
                    'socket_registration_failed',
                    'Unable to sync your online session.',
                    { response: res, accountId, seatAttempts }
                  );
                  return;
                }
              } else {
                setMatchStatus('Retrying online seat…');
              }
              seatTimeoutRef.current = setTimeout(() => {
                seatPlayer();
              }, 400);
            };
            retrySeat();
            return;
          }
          triggerTimeoutRefund(
            'seat_table_failed',
            res?.message || 'Failed to join the online arena. Please retry.',
            { response: res, accountId, seatAttempts }
          );
          return;
        }
        pendingTableRef.current = res.tableId;
        setMatchStatus('Waiting for another player…');
        const playersList = Array.isArray(res.players)
          ? res.players.filter(Boolean)
          : [];
        setMatchPlayers(playersList);
        matchPlayersRef.current = playersList;
        setReadyList(res.ready || []);
        // The server persists the authoritative start payload before replying.
        // This covers reconnects and explicit-table joins where gameStart was
        // broadcast before this phone finished attaching its listeners.
        if (res.started && res.gameStart) {
          handleGameStart(res.gameStart);
          return;
        }
        unresolvedAfterDisconnect = false;
        setMatchingError('');
        socketInstance.emit('confirmReady', {
          tpcAccountNumber: accountId,
          tpcAccountId: accountId,
          tableId: res.tableId
        });
        startMatchTimeout(res.tableId);
      }
    );
  };

  function handleSocketDisconnect() {
    if (!sessionActive) return;
    unresolvedAfterDisconnect = true;
    seatRequestGeneration += 1;
    clearTimeoutSafely(seatTimeoutRef);
    // A transport drop is not proof that an acknowledged table did not
    // start while this client was offline. Do not refund on that ambiguity;
    // restore the authoritative seat and replay its start state on reconnect.
    clearTimeoutSafely(matchTimeoutRef);
    setIsSearching(true);
    setMatchStatus('Connection interrupted. Restoring your seat…');
  }

  async function handleSocketReconnect() {
    if (!sessionActive || reconnectRecoveryInFlight) return;
    reconnectRecoveryInFlight = true;
    const acknowledgedTableId = pendingTableRef.current || requestedTableId;
    try {
      setMatchStatus('Connection restored. Syncing your seat…');
      const registered = await ensureSocketRegisteredWithRetry(
        socketInstance,
        accountId,
        registerTimeoutMs
      );
      if (!sessionActive) return;
      if (!registered) {
        setMatchStatus('Waiting to restore your online seat…');
        setMatchingError('Could not verify the match status. Reconnect to resume.');
        logSupportError('Snooker seat status unresolved after reconnect', null, {
          accountId, tableId: acknowledgedTableId
        });
        return;
      }
      seatAttempts = 0;
      seatTimeoutRef.current = setTimeout(() => {
        setMatchStatus('Waiting to restore your online seat…');
        setMatchingError('Could not verify the match status. Reconnect to resume.');
        logSupportError('Snooker seat acknowledgement missing after reconnect', null, {
          accountId, tableId: acknowledgedTableId
        });
      }, seatTimeoutMs);
      seatPlayer(acknowledgedTableId);
    } finally {
      reconnectRecoveryInFlight = false;
    }
  }

  seatPlayer();

  return { success: true };
}
