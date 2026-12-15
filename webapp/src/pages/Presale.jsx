import { useEffect, useRef } from 'react';
import HomePresaleStatus from '../components/HomePresaleStatus.jsx';
import SocialChannels from '../components/SocialChannels.jsx';

export default function Presale() {
  const page = useRef(null);
  useEffect(() => {
    page.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  return (
    <article ref={page} className="home-page app-theme-page space-y-4">
      <h1 className="text-xl font-bold">TPG launch information</h1>
      <HomePresaleStatus expanded />
      <SocialChannels />
    </article>
  );
}
