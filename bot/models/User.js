import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { safeAvatarValue } from '../utils/telegramAvatarSafety.js';

const transactionSchema = new mongoose.Schema(
  {
    transactionId: { type: String },
    amount: Number,
    type: { type: String },
    token: { type: String, default: 'TPG' },
    status: { type: String, default: 'delivered' },
    date: { type: Date, default: Date.now },
    fromAccount: String,
    fromName: String,
    toAccount: String,
    toName: String,
    game: String,
    players: Number,
    detail: String,
    category: String,
    txHash: String,
    giftId: String,
    items: {
      type: [
        {
          slug: String,
          type: String,
          optionId: String,
          price: Number
        }
      ],
      default: undefined
    }
  },
  { _id: false }
);

const giftSchema = new mongoose.Schema(
  {
    _id: { type: String, default: uuidv4 },
    gift: String,
    price: Number,
    tier: Number,
    fromAccount: String,
    fromName: String,
date: { type: Date, default: Date.now },

nftTokenId: String
  },
  { _id: false }
);

const userSchema = new mongoose.Schema({

  // Allow multiple users without a Telegram account. The sparse unique index
  // defined below ensures that only defined telegramId values must be unique,
  // while documents without one can coexist without triggering duplicate key
  // errors.
  telegramId: { type: Number },

  // Allow multiple users without a Google account. By omitting the field when
  // it isn't provided (default: undefined), the sparse unique index below will
  // ignore these documents instead of treating `null` values as duplicates.
  googleId: { type: String, default: undefined },

  googleEmail: { type: String, default: '' },

  walletAddress: { type: String, unique: true, sparse: true },
  walletPublicKey: { type: String },


  accountId: { type: String, unique: true, default: uuidv4 },
  tpcAccountNumber: { type: String, unique: true, sparse: true },

  createdAt: { type: Date, default: Date.now },

  isMining: { type: Boolean, default: false },
  lastMineAt: { type: Date, default: null },

  isWatched: { type: Boolean, default: false },

  // Whether the account is banned from using the platform
  isBanned: { type: Boolean, default: false },

  minedTPC: { type: Number, default: 0 },

  dailyStreak: { type: Number, default: 0 },
  lastCheckIn: { type: Date, default: null },
  rangeChallenge: {
    type: new mongoose.Schema({
      roundId: { type: String, required: true },
      used: { type: Number, required: true, min: 1, max: 5 },
      resetsAt: { type: Number, required: true }
    }, { _id: false }),
    default: undefined
  },

  balance: { type: Number, default: 0 },

  nickname: { type: String, default: '' },

  firstName: { type: String, default: '' },

  lastName: { type: String, default: '' },

  photo: { type: String, default: '', get: safeAvatarValue, set: safeAvatarValue },
  photoCustom: { type: Boolean, default: false },

  bio: { type: String, default: '' },

  // Keep legacy numeric Telegram ids while also supporting account ids for
  // users who sign in from a browser with Google.
  friends: { type: [mongoose.Schema.Types.Mixed], default: [] },

  social: {

    twitter: String,

    telegram: String,

    discord: String

  },

  pushTokens: {
    type: [
      {
        token: { type: String, required: true },
        platform: { type: String, default: 'unknown' },
        updatedAt: { type: Date, default: Date.now }
      }
    ],
    default: []
  },

  transactions: [transactionSchema],
  // Provider-confirmed rewarded ads. Retention bounds the array; hidden from
  // ordinary profile responses. Only the verified postback can credit a slot.
  paidAdAttempts: {
    type: [new mongoose.Schema({
      id: { type: String, required: true },
      requestId: { type: String, required: true },
      day: { type: String, required: true },
      createdAt: { type: Date, required: true },
      zone: { type: String, required: true },
      subZone: { type: String, required: true },
      reward: { type: Number, required: true, min: 1, max: 50 },
      status: { type: String, enum: ['pending', 'not_paid', 'credited'], required: true },
      consentVersion: String,
      adultConfirmed: Boolean,
      resolvedAt: Date,
      estimatedUnits: Number
    }, { _id: false })],
    default: undefined, select: false
  },


  gifts: { type: [giftSchema], default: [] },

  referralCode: { type: String, unique: true },

  referredBy: { type: String },

  // Keep eligibility and claim receipts even when old wallet entries are pruned.
  welcomeInviterId: { type: mongoose.Schema.Types.ObjectId, select: false, index: true, sparse: true },
  welcomeInviteCode: { type: String, select: false, unique: true, sparse: true },
  welcomeSignupAt: Date,
  welcomeReferralAt: Date,

  bonusMiningRate: { type: Number, default: 0 },

  // Temporary mining bonus from store bundles
  storeMiningRate: { type: Number, default: 0 },
  storeMiningExpiresAt: { type: Date, default: null },

  // Timestamp of the last time the user opened their inbox
  inboxReadAt: { type: Date, default: Date.now },

  // Track which game table the user is currently seated at
  currentTableId: { type: String, default: null },

  // Persist Pool Royale unlocks server-side for cross-device sync
  poolRoyalInventory: { type: Object, default: undefined },

  // Persist Snooker Royal unlocks server-side for cross-device sync
  snookerRoyalInventory: { type: Object, default: undefined },

  // Persist Air Hockey unlocks server-side for cross-device sync
  airHockeyInventory: { type: Object, default: undefined },
  arenaSignatureInventory: {
    type: new mongoose.Schema({
      ownedSetIds: { type: [String], default: undefined },
      selectedSetId: { type: String, default: undefined }
    }, { _id: false }),
    default: undefined
  },

  // Legacy weapons and packs keep their original inventory format.
  tiranaStreetsInventory: { type: Object, default: undefined },
  // Career checkout writes only catalog-listed district and residence IDs.
  tiranaCityBusinesses: {
    type: Map,
    of: { type: Number, enum: [1, 2, 3] },
    default: undefined
  },

});

// Index commonly queried fields
userSchema.index({ nickname: 1 });
// Enforce uniqueness of telegramId only when the field exists
userSchema.index({ telegramId: 1 }, { unique: true, sparse: true });
// Enforce uniqueness of googleId only when the field exists
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
// Ensure walletAddress remains unique when present
userSchema.index({ walletAddress: 1 }, { unique: true, sparse: true });
userSchema.index({ 'transactions.transactionId': 1 }, { unique: true, sparse: true });
userSchema.index({ 'paidAdAttempts.id': 1 }, { unique: true, partialFilterExpression: { 'paidAdAttempts.id': { $type: 'string' } } });

userSchema.pre('save', function(next) {
  if (!this.referralCode) {
    // Test/mobile accounts can be created from only a TPG account number.
    // Never persist an empty value into the unique referral index because the
    // second such player would make index creation and chess stake reservation
    // fail for the whole matchmaking room.
    const base =
      this.telegramId ||
      this.googleId ||
      this.walletAddress ||
      this.accountId ||
      uuidv4();
    this.referralCode = String(base);
  }
  if (!this.accountId) {
    this.accountId = uuidv4();
  }
  if (!this.tpcAccountNumber && this.accountId) {
    this.tpcAccountNumber = String(this.accountId);
  }
  if (!this.accountId && this.tpcAccountNumber) {
    this.accountId = String(this.tpcAccountNumber);
  }
  next();
});

export default mongoose.model('User', userSchema);

