import { currencyLabel } from '../utils/currencyDisplay.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTonAddress } from '@tonconnect/ui-react';
import QRCode from 'react-qr-code';
import {
  createAccount,
  getAccountBalance,
  sendAccountTpc,
  getAccountTransactions
} from '../utils/api.js';
import { getTelegramId } from '../utils/telegram.js';
import ConfirmPopup from '../components/ConfirmPopup.jsx';
import InfoPopup from '../components/InfoPopup.jsx';
import TransactionDetailsPopup from '../components/TransactionDetailsPopup.jsx';
import NftGiftCard from '../components/NftGiftCard.jsx';
import { AiOutlineCalendar } from 'react-icons/ai';
import useTelegramBackButton from '../hooks/useTelegramBackButton.js';
import { loadGoogleProfile } from '../utils/google.js';
import LoginOptions from '../components/LoginOptions.jsx';
import LinkGoogleButton from '../components/LinkGoogleButton.jsx';
import TonConnectButton from '../components/TonConnectButton.jsx';
import { mergeStoreTransactions } from '../utils/storeTransactions.js';

// Developer reporting is limited to configured accounts. A link or a
// browser preference must never select the source of a transfer.
const DEV_ACCOUNTS = [
  import.meta.env.VITE_DEV_ACCOUNT_ID,
  import.meta.env.VITE_DEV_ACCOUNT_ID_1,
  import.meta.env.VITE_DEV_ACCOUNT_ID_2
].filter(Boolean);

// Account and balance requests may remain pending in a suspended WebView.
// A late response must not replace a subsequent retry.
async function walletRead(request) {
  let timeout;
  try {
    return await Promise.race([
      request,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Wallet read expired')), 15000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function formatValue(value, decimals = 2) {
  if (typeof value !== 'number') {
    const parsed = parseFloat(value);
    if (isNaN(parsed)) return value;
    return parsed.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export default function Wallet({ hideClaim = false, accountIdOverride = '' }) {
  useTelegramBackButton();
  let telegramId;
  try {
    telegramId = getTelegramId();
  } catch (err) {
    telegramId = undefined;
  }
  const connectedTonAddress = useTonAddress();
  const [tonWalletAddress, setTonWalletAddress] = useState(() => localStorage.getItem('walletAddress') || '');
  const [googleProfile, setGoogleProfile] = useState(() => (telegramId ? null : loadGoogleProfile()));
  const requiresAuth = !telegramId && !googleProfile?.id && !tonWalletAddress && !connectedTonAddress;
  const hasTelegram = Boolean(telegramId);
  const hasGoogle = Boolean(googleProfile?.id);
  const hasWallet = Boolean(connectedTonAddress || tonWalletAddress);

  const [accountId, setAccountId] = useState('');
  const [tpcBalance, setTpcBalance] = useState(null);
  const [balanceError, setBalanceError] = useState('');
  const [balanceKey, setBalanceKey] = useState(0);
  const balanceRequest = useRef(0);
  const [receiver, setReceiver] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [devShare, setDevShare] = useState(0);
  const [feeShare, setFeeShare] = useState(0);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterUser, setFilterUser] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const [selectedTx, setSelectedTx] = useState(null);
  const dateInputRef = useRef(null);
  const sendPanel = useRef(null);
  const receivePanel = useRef(null);
  const submitting = useRef(false);
  const [copyMessage, setCopyMessage] = useState('');
  const mode = !accountIdOverride && new URLSearchParams(window.location.search).get('mode');
  useEffect(() => {
    if (requiresAuth) return;
    const panel = mode === 'send' ? sendPanel.current : mode === 'receive' ? receivePanel.current : null;
    panel?.focus({ preventScroll: true });
    panel?.scrollIntoView?.({ block: 'start' });
  }, [mode, requiresAuth]);

  useEffect(() => {
    setConfirmOpen(false);
    setCopyMessage('');
  }, [accountId]);

  const transfer = Number(amount);
  const debit = transfer + Math.round(transfer * 0.02);
  const credit = transfer - Math.round(transfer * 0.01);
  const validTransfer = !!accountId && !!receiver.trim() && receiver.trim() !== accountId &&
    tpcBalance != null && transfer > 0 && Number.isFinite(debit) && debit <= tpcBalance;


  useEffect(() => {
    if (connectedTonAddress) {
      localStorage.setItem('walletAddress', connectedTonAddress);
      setTonWalletAddress(connectedTonAddress);
    }
  }, [connectedTonAddress]);

  const txTypes = useMemo(
    () =>
      Array.from(
        new Set(
          transactions.map((t) => {
            if (t.type === 'gift') return 'gift-sent';
            if (t.type === 'gift-receive') return 'gift-received';
            if (t.type === 'gift-fee') return 'gift-fee';
            return t.type;
          })
        )
      ).filter(Boolean),
    [transactions]
  );

  const refreshTransactions = async (id) => {
    if (!id) return;
    const revision = balanceRequest.current;
    const txRes = await getAccountTransactions(id).catch(() => null);
    if (revision !== balanceRequest.current || !Array.isArray(txRes?.transactions)) return;
    const list = txRes.transactions;
    const merged = mergeStoreTransactions(list, id);
    setTransactions(merged);
    return list;
  };


  const loadBalances = async () => {
    const requestId = ++balanceRequest.current;
    setBalanceError('');
    setTpcBalance(null);
    let id = '';
    try {
      const override = String(accountIdOverride || '').trim();
      id = override;
      if (!id) {
        const acc = await walletRead(createAccount(telegramId, googleProfile, undefined, tonWalletAddress));
        if (requestId !== balanceRequest.current) return null;
        if (acc?.error || !acc?.accountId) throw new Error('Account unavailable');
        id = acc.accountId;
        if (acc.walletAddress && !connectedTonAddress) {
          localStorage.setItem('walletAddress', acc.walletAddress);
          setTonWalletAddress(acc.walletAddress);
        }
      }
      setAccountId(id);
      const result = await walletRead(getAccountBalance(id));
      if (requestId !== balanceRequest.current) return null;
      if (result?.error || !Number.isFinite(result?.balance)) throw new Error('Balance unavailable');
      setTpcBalance(result.balance);
    } catch {
      if (requestId !== balanceRequest.current) return null;
      if (!id) setAccountId('');
      setBalanceError(id
        ? 'Your TPG balance is temporarily unavailable.'
        : 'Unable to verify your account. Check your sign-in and try again.');
    }
    return id || null;
  };

  useEffect(() => {
    const refresh = () => setBalanceKey(key => key + 1);
    const updateGoogle = () => setGoogleProfile(loadGoogleProfile());
    window.addEventListener('tpgBalanceUpdated', refresh);
    window.addEventListener('telegramAuthUpdated', refresh);
    window.addEventListener('googleProfileUpdated', updateGoogle);
    return () => {
      window.removeEventListener('tpgBalanceUpdated', refresh);
      window.removeEventListener('telegramAuthUpdated', refresh);
      window.removeEventListener('googleProfileUpdated', updateGoogle);
    };
  }, []);

  useEffect(() => {
    setAccountId('');
    setTransactions([]);
    if (requiresAuth) return;
    loadBalances().then(async (id) => {
      if (id) {
        const list = await refreshTransactions(id);
        if (DEV_ACCOUNTS.includes(id)) {
          const gameSum = (list || [])
            .filter((t) => t.type === 'deposit' && t.game)
            .reduce((s, t) => s + (t.amount || 0), 0);
          const feeSum = (list || [])
            .filter((t) => t.type === 'fee')
            .reduce((s, t) => s + (t.amount || 0), 0);
          setDevShare(gameSum);
          setFeeShare(feeSum);
        }
      }
    });
    return () => { balanceRequest.current++; };
  }, [requiresAuth, accountIdOverride, telegramId, googleProfile?.id, balanceKey]);

  useEffect(() => {
    if (DEV_ACCOUNTS.includes(accountId)) {
      const gameSum = transactions
        .filter((t) => t.type === 'deposit' && t.game)
        .reduce((s, t) => s + (t.amount || 0), 0);
      const feeSum = transactions
        .filter((t) => t.type === 'fee')
        .reduce((s, t) => s + (t.amount || 0), 0);
      setDevShare(gameSum);
      setFeeShare(feeSum);
    }
  }, [transactions, accountId]);

  const handleSendClick = () => {
    if (validTransfer && !submitting.current) setConfirmOpen(true);
  };

  const handleSend = async () => {
    const to = receiver.trim();
    const amt = Number(amount);
    if (!validTransfer || submitting.current) return;
    submitting.current = true;
    setConfirmOpen(false);
    setSending(true);
    try {
      const res = await sendAccountTpc(accountId, to, amt, note.trim());
      if (res?.error) {
        if (res.error === 'unauthorized' || res.error === 'forbidden') {
          setErrorMsg(
            'Sign in again with the account that owns this balance.'
          );
        } else {
          setErrorMsg(res.error);
        }
        return;
      }
      if (!res?.transaction) {
        setErrorMsg('Transfer unconfirmed. Check your history before sending again.');
        return;
      }
      setReceipt(res.transaction);
      setReceiver('');
      setAmount('');
      setNote('');
      const id = await loadBalances();
      const list = await refreshTransactions(id || accountId);
      if (DEV_ACCOUNTS.includes(id || accountId)) {
        const gameSum = (list || [])
          .filter((t) => t.type === 'deposit' && t.game)
          .reduce((s, t) => s + (t.amount || 0), 0);
        const feeSum = (list || [])
          .filter((t) => t.type === 'fee')
          .reduce((s, t) => s + (t.amount || 0), 0);
        setDevShare(gameSum);
        setFeeShare(feeSum);
      }
    } catch (err) {
      console.error('Send failed', err);
      setErrorMsg('Failed to send TPG');
    } finally {
      submitting.current = false;
      setSending(false);
    }
  };

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((tx) => {
        if (filterDate) {
          const d = new Date(tx.date).toISOString().slice(0, 10);
          if (d !== filterDate) return false;
        }
        if (filterType) {
          if (filterType === 'gift-sent' && tx.type !== 'gift') {
            return false;
          }
          if (filterType === 'gift-received' && tx.type !== 'gift-receive') {
            return false;
          }
          if (filterType === 'gift-fee' && tx.type !== 'gift-fee') {
            return false;
          }
          if (
            !['gift-sent', 'gift-received', 'gift-fee'].includes(filterType) &&
            tx.type !== filterType
          ) {
            return false;
          }
        }
        if (filterUser) {
          const q = filterUser.toLowerCase();
          const name = (tx.fromName || tx.toName || '').toLowerCase();
          const account = tx.fromAccount || tx.toAccount || '';
          if (!name.includes(q) && !String(account).includes(q)) return false;
        }
        return true;
      }),
    [transactions, filterDate, filterType, filterUser]
  );

  const sortedTransactions = useMemo(
    () =>
      [...filteredTransactions].sort((a, b) =>
        sortOrder === 'desc'
          ? new Date(b.date) - new Date(a.date)
          : new Date(a.date) - new Date(b.date)
      ),
    [filteredTransactions, sortOrder]
  );

  if (requiresAuth) {
    return (
      <LoginOptions
        onAuthenticated={setGoogleProfile}
        onTonConnected={setTonWalletAddress}
      />
    );
  }

  return (
    <div className="relative p-4 space-y-4 text-text wide-card">
      <h2 className="text-xl font-bold text-center">TPG Account Wallet</h2>
      <div className="bg-surface border border-border rounded-xl p-4 space-y-3 wide-card mx-auto">
        <h3 className="text-base font-semibold text-white">Identity & Wallet Connections</h3>
        <div className="grid grid-cols-1 gap-2">
          <div className="rounded-lg border border-border bg-background/60 p-3 flex items-center justify-between">
            <span className="text-sm">Telegram</span>
            <span className={`text-xs font-semibold ${hasTelegram ? 'text-green-300' : 'text-amber-300'}`}>
              {hasTelegram ? `ID ${telegramId}` : 'Not connected'}
            </span>
          </div>
          <div className="rounded-lg border border-border bg-background/60 p-3 flex items-center justify-between gap-2">
            <span className="text-sm">Google</span>
            {hasGoogle ? (
              <span className="text-xs font-semibold text-green-300">ID {googleProfile.id}</span>
            ) : (
              <LinkGoogleButton telegramId={telegramId || null} label="Connect" onAuthenticated={setGoogleProfile} />
            )}
          </div>
          <div className="rounded-lg border border-border bg-background/60 p-3 flex items-center justify-between gap-2">
            <span className="text-sm">TON Wallet</span>
            {hasWallet ? (
              <span className="text-xs font-semibold text-green-300 break-all text-right">{connectedTonAddress || tonWalletAddress}</span>
            ) : (
              <TonConnectButton small className="mt-0" />
            )}
          </div>
        </div>
      </div>
      <div className="prism-box p-6 space-y-2 min-h-40 flex flex-col items-start wide-card mx-auto">
        <p className="text-xs break-all w-full text-left">
          <span className="text-white text-outline-black">Account:</span>{' '}
          <span className="text-yellow-400 text-outline-black">
            {accountId || (balanceError ? 'Unavailable' : 'Loading…')}
          </span>
        </p>
        <div className="flex items-center space-x-1">
          <img src="/assets/icons/file_00000000362481f7978631c42572193f.png" alt="TPG" className="w-16 h-16" />
          <span className="text-lg font-medium text-white text-outline-black">
            TPG Balance
          </span>
        </div>
        <div role="status">
          {balanceError ? (
            <>
              <p className="text-sm">{balanceError}</p>
              <button type="button" className="min-h-11 font-semibold underline"
                onClick={() => setBalanceKey(key => key + 1)}>Retry balance</button>
            </>
          ) : (
            <p className="text-xl font-medium text-yellow-400 text-outline-black">
              {tpcBalance === null ? 'Loading…' : formatValue(tpcBalance, 2)}
            </p>
          )}
        </div>
        <p className="text-xs text-subtext">
          Balance is off-chain and stored within the app
        </p>
        {DEV_ACCOUNTS.includes(accountId) && (
          <>
            <p className="text-sm">Earnings from games: {formatValue(devShare, 2)}</p>
            <p className="text-sm">Earnings from transfers: {formatValue(feeShare, 2)}</p>
          </>
        )}
      </div>

      {/* TPG account section */}
      <div className="space-y-4">
        <div ref={sendPanel} role="region" aria-label="Send TPG" tabIndex={-1} className="prism-box scroll-mt-4 p-5 space-y-3 text-center flex flex-col items-center min-h-40 wide-card mx-auto">
          <label className="block font-semibold text-white text-outline-black">
            Send TPG
          </label>
          <input
            type="text"
            aria-label="Receiver Account Number" placeholder="Receiver Account Number"
            value={receiver}
            onChange={(e) => setReceiver(e.target.value)}
            className="border p-2 min-h-11 rounded w-full max-w-xs mx-auto text-black"
          />
          <input
            type="number"
            aria-label="Amount" placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="border p-2 min-h-11 rounded w-full max-w-xs mx-auto mt-1 text-black"
          />
          <input
            type="text"
            aria-label="Note (optional)" placeholder="Note (optional)"
            value={note}
            maxLength={150}
            onChange={(e) => setNote(e.target.value.slice(0, 150))}
            className="border p-2 min-h-11 rounded w-full max-w-xs mx-auto mt-1 text-black"
          />
          <button
            disabled={!validTransfer || sending}
            onClick={handleSendClick}
            className="mt-1 px-4 min-h-11 bg-primary hover:bg-primary-hover rounded disabled:opacity-50 text-white-shadow"
          >
            Send
          </button>
          <p className="text-xs text-subtext mt-1">
            {!amount ? 'Sender fee 2% · Recipient fee 1%. Fees round to whole TPG.' :
              !Number.isFinite(debit) || transfer <= 0 ? 'Enter a positive amount.' :
              receiver.trim() === accountId ? 'Choose a different account.' :
              tpcBalance != null && debit > tpcBalance ? 'Insufficient balance including fees.' :
              <>You pay {debit} TPG · They receive {credit} TPG</>}
          </p>
          {sending && (
            <div className="mt-1">
              <div className="h-1 bg-green-500 animate-pulse" />
              <div className="text-sm text-subtext">Sending...</div>
            </div>
          )}
          {receipt && (
            <TransactionDetailsPopup tx={receipt} onClose={() => setReceipt(null)} />
          )}
        </div>

      <div ref={receivePanel} role="region" aria-label="Receive TPG" tabIndex={-1} className="prism-box scroll-mt-4 p-5 space-y-3 text-center mt-4 flex flex-col items-center wide-card mx-auto">
        <label className="block font-semibold text-white text-outline-black">
          Receive TPG
        </label>
          <button
            disabled={!accountId}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(String(accountId));
                setCopyMessage('Account number copied');
              } catch {
                setCopyMessage('Select the account number below to copy it.');
              }
            }}
            className="mt-2 px-4 min-h-11 bg-primary hover:bg-primary-hover rounded disabled:opacity-50 text-white-shadow"
          >
            Copy Account Number
          </button>
          {copyMessage && <p aria-live="polite">{copyMessage}</p>}
          {accountId && <code className="select-all break-all text-xs">{accountId}</code>}
          <p className="text-xs text-subtext mt-1">A 1% fee applies to incoming TPG.</p>
        {accountId && (
          <div className="mt-4 flex justify-center">
            <QRCode value={String(accountId)} size={100} />
          </div>
        )}
      </div>

      <NftGiftCard accountId={accountId} />

    </div>


    <div className="bg-surface border border-border rounded-xl p-4 space-y-2 text-center mt-4 wide-card">
        <h3 className="font-semibold text-center">TPG Statements</h3>
        <div className="flex items-center justify-center">
          <div className="flex items-center space-x-1 flex-wrap justify-center">
            <input
              type="date"
              ref={dateInputRef}
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="hidden"
            />
            <AiOutlineCalendar
              className="w-5 h-5 cursor-pointer"
              onClick={() => dateInputRef.current?.showPicker && dateInputRef.current.showPicker()}
            />
            {filterDate && (
              <button onClick={() => setFilterDate('')} className="text-xs text-subtext">Clear</button>
            )}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="border border-border rounded text-black text-xs px-1"
            >
              <option value="">All</option>
              {txTypes.map((t) => (
                <option key={t} value={t} className="capitalize">
                  {t.replace(/-/g, ' ')}
                </option>
              ))}
            </select>
            {filterType && (
              <button onClick={() => setFilterType('')} className="text-xs text-subtext">Clear</button>
            )}
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="border border-border rounded text-black text-xs px-1"
            >
              <option value="desc">Newest</option>
              <option value="asc">Oldest</option>
            </select>
            <input
              type="text"
              placeholder="User or account"
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              className="border border-border rounded text-black text-xs px-1"
            />
            {filterUser && (
              <button onClick={() => setFilterUser('')} className="text-xs text-subtext">Clear</button>
            )}
          </div>
        </div>
        <div className="space-y-1 text-sm max-h-[40rem] overflow-y-auto border border-border rounded">
          {sortedTransactions.map((tx, i) => {
            const typeLabel = (() => {
              if (tx.type === 'gift') return 'gift sent';
              if (tx.type === 'gift-receive') return 'gift received';
              if (tx.type === 'gift-fee') return 'gift fee';
              return tx.game ? 'game' : tx.type;
            })();
            const categoryLabel = tx.category ? ` (Tier ${tx.category})` : '';
            const sign = tx.amount > 0 ? '+' : '-';
            const amt = formatValue(Math.abs(tx.amount), 2);
            return (
              <div
                key={i}
                className="lobby-tile w-full flex justify-between items-center cursor-pointer"
                onClick={() => setSelectedTx(tx)}
              >
                <span className="capitalize">
                  {typeLabel}
                  {categoryLabel}
                </span>
                <span className={tx.amount > 0 ? 'text-green-500' : 'text-red-500'}>
                  {sign}
                  {amt} {currencyLabel((tx.token || 'TPG').toUpperCase())}
                </span>
                <span className="text-xs">
                  {new Date(tx.date).toLocaleString(undefined, { hour12: false })}
                </span>
                <span className={`text-xs ${tx.status?.toLowerCase() === 'delivered' ? 'text-green-500' : ''}`}>{tx.status}</span>
              </div>
            );
          })}
        </div>
        {/* pagination removed: transactions displayed in scrollable list */}
      </div>

      <ConfirmPopup
        open={confirmOpen}
        message={`Send ${transfer} TPG to ${receiver.trim()}? With fees, you pay ${debit} TPG and they receive ${credit} TPG.`}
        confirmLabel="Confirm transfer" cancelLabel="Cancel"
        onConfirm={handleSend}
        onCancel={() => setConfirmOpen(false)}
      />

      <InfoPopup
        open={Boolean(errorMsg)}
        onClose={() => setErrorMsg('')}
        title="Transaction Failed"
        info={errorMsg}
      />
      <TransactionDetailsPopup tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}
