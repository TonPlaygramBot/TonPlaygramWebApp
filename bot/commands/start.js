import User from '../models/User.js';
import { findInviter, recordReferral, welcomeWindow } from '../utils/welcomeAirdrop.js';

const WEBAPP_URL = process.env.WEBAPP_BASE_URL || 'https://tonplaygram-bot.onrender.com';

export default function registerStart(bot) {
  bot.start(async (ctx) => {
    const telegramId = ctx.from.id;
    // Telegraf already has the sender's name; no optional network step before entry.
    const names = {};
    if (ctx.from.first_name) names.firstName = ctx.from.first_name;
    if (ctx.from.last_name) names.lastName = ctx.from.last_name;
    const user = await User.findOneAndUpdate(
      { telegramId },
      {
        ...(Object.keys(names).length ? { $set: names } : {}),
        $setOnInsert: { referralCode: telegramId.toString() }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const code = ctx.startPayload;
    if (code && !user.referredBy && user.referralCode !== code) {
      const campaign = welcomeWindow();
      const inviter = await findInviter(code, campaign);
      if (inviter) await recordReferral(user, inviter, campaign);
    }
    ctx.reply('Welcome to TonPlaygram!', {
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: 'Open WebApp',
              web_app: { url: WEBAPP_URL }
            }
          ]
        ]
      }
    });
  });
}
