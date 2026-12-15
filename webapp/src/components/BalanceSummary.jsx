import { FaWallet } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import LoginOptions from './LoginOptions.jsx';
import useTokenBalances from '../hooks/useTokenBalances.js';

const tpgIcon = '/assets/icons/file_00000000362481f7978631c42572193f.png';

export default function BalanceSummary({ className = '', showHeader = true }) {
  const {
    tpcBalance, tpcBalanceStatus, refreshTpcBalance,
    tonBalance, externalBalanceStatus, refreshExternalBalances, telegramId,
  } = useTokenBalances();
  if (!telegramId && (tpcBalanceStatus === 'idle' || tpcBalanceStatus === 'error')) {
    return <LoginOptions />;
  }

  return (
    <div className={className}>
      {showHeader && (
        <Link to="/wallet" className="inline-flex items-center gap-2 text-lg font-semibold text-text">
          <FaWallet className="text-primary" aria-hidden="true" /> Wallet
        </Link>
      )}
      <dl className="mt-2 divide-y divide-border text-sm">
        <Token icon={tpgIcon} label="TPG in app" value={tpcBalance} status={tpcBalanceStatus}
          retry={refreshTpcBalance} decimals={2} />
        <Token icon="/assets/icons/GRAM.svg" label="GRAM" value={tonBalance}
          status={externalBalanceStatus} retry={refreshExternalBalances} decimals={4} />
        <Token icon={tpgIcon} label="TPG external" status="unavailable" />
      </dl>
    </div>
  );
}

function Token({ icon, value, label, decimals, status, retry }) {
  const formatted = Number.isFinite(value)
    ? value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : status === 'loading' ? 'Loading…' : status === 'idle' ? 'No address' : 'Unavailable';

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 py-2">
      <dt className="flex items-center gap-1.5">
        <img src={icon} alt="" className="h-7 w-7 object-contain" />
        {label}
      </dt>
      <dd aria-live="polite" className="ml-auto break-all text-right tabular-nums">
        {formatted}
        {status === 'error' && (
          <button type="button" className="ml-2 min-h-11 font-semibold text-primary underline"
            onClick={retry} aria-label={`Retry ${label} balance`}>Retry</button>
        )}
      </dd>
    </div>
  );
}
