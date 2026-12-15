import React from 'react';
import ReactDOM from 'react-dom/client';
import SocialApp from './SocialApp';
import { initializeSocialInstall } from './install';
import { registerSocialWorker } from './registerSocialWorker';
import './social-base.css';
import '../pages/messages.css';

initializeSocialInstall();
(window as any).Telegram?.WebApp?.ready?.();
if (import.meta.env.PROD) void registerSocialWorker();
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><SocialApp /></React.StrictMode>);
