import mongoose from 'mongoose';

const messengerPushDeviceSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  accountId: { type: String, required: true },
  registrationId: { type: String, required: true },
  token: { type: String, select: false },
  revoked: { type: Boolean, required: true },
  updatedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true }
}, { collection: 'messengerPushDevices', versionKey: false });

messengerPushDeviceSchema.index({ accountId: 1, revoked: 1, expiresAt: 1 });
messengerPushDeviceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('MessengerPushDevice', messengerPushDeviceSchema);
