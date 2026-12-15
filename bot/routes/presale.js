import { Router } from 'express';
import { PRESALE_STATUS } from '../config/presale.js';

const router = Router();

router.get('/status', (_req, res) => {
  res.set('Cache-Control', 'no-store').json(PRESALE_STATUS);
});

router.all('/status', (_req, res) => {
  res.set('Allow', 'GET, HEAD').status(405).json({ error: 'read_only' });
});

router.use((_req, res) => res.status(404).json({ error: 'not_found' }));

export default router;
