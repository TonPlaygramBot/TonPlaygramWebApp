import { Router } from 'express';
import socialAuthenticate from '../middleware/socialAuth.js';
import { deliverGift, GiftDeliveryError } from '../utils/giftDelivery.js';

const quickEnabled = () => process.env.GIFT_IN_GAME_QUICK_SEND === 'true' && !process.env.NFT_API_BASE_URL;
export function createGiftPurchaseRouter(deliver = deliverGift, enabled = quickEnabled) {
  const router = Router();
  router.get('/quick', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    return res.json({ capability: enabled() ? 'atomic-gift-quick-v1' : null });
  });
  const purchase = (quick) => async (req, res) => {
    const owner = req.socialUser;
    if (!owner?._id || req.body?.fromAccount !== owner.accountId) {
      return res.status(403).json({ error: 'forbidden', code: 'FORBIDDEN', rejected: false, requestId: req.body?.requestId });
    }
    if (quick && (!Number.isSafeInteger(req.body?.expectedPrice) || req.body.expectedPrice < 0)) {
      return res.status(400).json({ error: 'A displayed price is required.', code: 'EXPECTED_GIFT_PRICE_REQUIRED', requestId: req.body?.requestId });
    }
    try {
      const receipt = await deliver(req.body || {}, sender =>
        !sender.isBanned && String(sender._id) === String(owner._id) && sender.accountId === owner.accountId, { allowNew: !quick || enabled() });
      return res.json(receipt);
    } catch (error) {
      if (error instanceof GiftDeliveryError) {
        return res.status(error.status).json({ error: error.message, code: error.code,
          rejected: error.rejected, requestId: req.body?.requestId });
      }
      console.error('Gift delivery could not be confirmed:', error.code || error.name);
      return res.status(503).json({ error: 'Delivery could not be confirmed. Resume this request to check safely.',
        code: 'DELIVERY_UNCONFIRMED', rejected: false, requestId: req.body?.requestId });
    }
  };
  router.post('/quick', socialAuthenticate, purchase(true));
  router.post('/', socialAuthenticate, purchase(false));
  return router;
}
export default createGiftPurchaseRouter();
