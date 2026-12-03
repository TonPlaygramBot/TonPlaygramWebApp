import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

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

  balance: { type: Number, default: 0 },

  nickname: { type: String, default: '' },

  firstName: { type: String, default: '' },

  lastName: { type: String, default: '' },

  photo: { type: String, default: '' },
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

  gifts: { type: [giftSchema], default: [] },

  referralCode: { type: String, unique: true },

  referredBy: { type: String },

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

  // Confirmed single-account receipts; never hydrated from a gameplay save.
  tiranaStoreEntitlements: {
    type: [new mongoose.Schema({
      requestId: { type: String, required: true },
      sku: { type: String, required: true },
      entitlementId: { type: String, required: true },
      priceTPG: { type: Number, required: true },
      transactionId: { type: String, required: true },
      date: { type: Date, required: true }
    }, { _id: false })],
    default: undefined
  },

  // Synthetic-session paid reserve and replay receipts, not the local game save.
  tiranaAmmoReserve: { type: Number, min: 0, max: 240, default: undefined },
  tiranaAmmoReceipts: {
    type: [new mongoose.Schema({
      requestId: { type: String, required: true },
      action: { type: String, enum: ['purchase','consume'], required: true },
      sku: String,
      delta: { type: Number, required: true },
      date: { type: Date, required: true },
      transactionId: String,
      charge: Number
    }, { _id: false })],
    default: undefined
  },

  // Historical purchases from the retired game remain stored with the account.
  tiranaStreetsInventory: { type: Object, default: undefined },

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
