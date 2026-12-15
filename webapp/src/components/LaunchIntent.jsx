import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const destinations = new Map([
  ['account', '/#account'], ['airdrop', '/earn#airdrop'],
  ['presale', '/presale'], ['earn', '/earn'], ['download', '/#app-download']
]);

// Read once on a Home launch. Never interpret an arbitrary URL as a route.
export default function LaunchIntent() {
  const navigate = useNavigate();
  const { pathname, hash, search } = useLocation();
  const consumed = useRef(false);
  useEffect(() => {
    // Telegram also supplies its launch fields in the fragment. Leave real
    // section anchors and non-Home routes alone.
    const fragment = new URLSearchParams(hash.slice(1));
    if (pathname !== '/' || (hash && !/^#tgWebApp/.test(hash))) consumed.current = true;
    if (consumed.current) return;
    function route() {
      const params = new URLSearchParams(search);
      const key = window.Telegram?.WebApp?.initDataUnsafe?.start_param ||
        fragment.get('tgWebAppStartParam') || params.get('tgWebAppStartParam') || params.get('startapp');
      if (consumed.current || !destinations.has(key)) return;
      consumed.current = true;
      navigate(destinations.get(key), { replace: true });
    }
    route();
    window.addEventListener('telegramAuthUpdated', route);
    return () => window.removeEventListener('telegramAuthUpdated', route);
  }, [pathname, hash, search, navigate]);
  return null;
}
