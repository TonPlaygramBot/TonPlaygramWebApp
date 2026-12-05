import { createHash } from 'node:crypto';

const LEASE_MS = 30 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createMessengerPushDeviceHandlers({ devices, now = Date.now, enabled = () => process.env.MESSENGER_PUSH_BINDING_ENABLED === 'true' }) {
  function input(req, res) {
    if (!enabled()) {
      res.status(404).json({ error: 'not_found' });
      return null;
    }
    const accountId = req.auth?.socialVerified === true && req.socialUser?.accountId
      ? String(req.socialUser.accountId)
      : null;
    if (!accountId || accountId !== String(req.auth?.accountId)) {
      res.status(401).json({ error: 'reauthentication_required' });
      return null;
    }
    const { token, registrationId } = req.body ?? {};
    if (typeof token !== 'string' || !/^[a-zA-Z0-9_:\-.]{32,4096}$/.test(token) ||
        typeof registrationId !== 'string' || !UUID.test(registrationId)) {
      res.status(400).json({ error: 'invalid_device' });
      return null;
    }
    return {
      accountId, token, registrationId: registrationId.toLowerCase(),
      key: createHash('sha256').update(token).digest('hex')
    };
  }

  async function bind(req, res) {
    const device = input(req, res);
    if (!device) return;
    if (req.body.optIn !== true) return res.status(400).json({ error: 'notification_opt_in_required' });
    const { accountId, key, token, registrationId } = device;
    const updatedAt = new Date(now());
    const expiresAt = new Date(updatedAt.getTime() + LEASE_MS);
    try {
      // MongoDB's mandatory _id index makes this a single-token operation
      // even before optional indexes finish building. A foreign active owner
      // or a stale re-registration conflicts instead of replacing ownership.
      await devices.findOneAndUpdate(
        {
          _id: key,
          accountId, registrationId, revoked: false
        },
        {
          $set: { accountId, registrationId, token, revoked: false, updatedAt, expiresAt }
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: false }
      );
      return res.json({ registered: true, expiresAt: expiresAt.toISOString() });
    } catch (error) {
      if (error?.code === 11000) return res.status(409).json({ error: 'device_binding_conflict' });
      return res.status(503).json({ error: 'device_binding_unavailable' });
    }
  }

  async function revoke(req, res) {
    const device = input(req, res);
    if (!device) return;
    const { accountId, key, registrationId } = device;
    const updatedAt = new Date(now());
    const expiresAt = new Date(updatedAt.getTime() + LEASE_MS);
    try {
      await devices.updateOne(
        { _id: key, accountId, registrationId },
        {
          $set: { revoked: true, updatedAt, expiresAt },
          $unset: { token: '' }
        },
        { upsert: true, runValidators: true, setDefaultsOnInsert: false }
      );
      // An idempotent response never reveals whether another user has a lease.
      return res.status(204).end();
    } catch (error) {
      if (error?.code === 11000) return res.status(204).end();
      return res.status(503).json({ error: 'device_binding_unavailable' });
    }
  }

  return { bind, revoke };
}
