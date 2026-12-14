import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { fetchTelegramInfo } from './telegram.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicPath = path.join(__dirname, '../../webapp/public');
const DEFAULT_WEBAPP_BASE_URL = 'https://tonplaygram-bot.onrender.com';
// Keep Telegram receipt branding aligned with the live app visuals.
const TPC_ICON_ASSET = '/assets/icons/ezgif-54c96d8a9b9236.webp';
const TPC_ICON_ASSET_FALLBACK = '/assets/icons/file_00000000ce2461f7a5c5347320c3167c.webp';
const TONPLAYGRAM_LOGO_ASSET = '/assets/icons/file_00000000bc2862439eecffff3730bbe4.webp';
const TONPLAYGRAM_LOGO_ASSET_FALLBACK = '/assets/icons/file_00000000bc2862439eecffff3730bbe4.webp';
const RECEIPT_BRAND_ICON_FALLBACKS = [
  TONPLAYGRAM_LOGO_ASSET_FALLBACK,
  TPC_ICON_ASSET_FALLBACK,
];

function resolvePublicAssetPath(assetPath) {
  if (!assetPath || typeof assetPath !== 'string') return null;
  return path.join(publicPath, assetPath.replace(/^\//, '').replace(/^\.\//, ''));
}

const coinPath = resolvePublicAssetPath(TPC_ICON_ASSET);
const fallbackAvatarPath = path.join(publicPath, 'assets/icons/profile.svg');

export function getInviteUrl(roomId, token, amount, game = 'snake', capacity = 2) {
  const baseUrl =
    process.env.WEBAPP_BASE_URL ||
    DEFAULT_WEBAPP_BASE_URL;
  const safeGame = String(game || 'snake').trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'snake';
  const params = new URLSearchParams({
    table: String(roomId || ''),
    tableId: String(roomId || ''),
    mode: 'online',
    capacity: String(Math.max(2, Number(capacity) || 2)),
    players: String(Math.max(2, Number(capacity) || 2)),
    type: 'regular',
    inviteAccept: '1'
  });
  if (token) params.set('token', String(token));
  if (amount !== undefined && amount !== null && amount !== '') params.set('amount', String(amount));
  // Telegram opens this URL as a new Mini App document. Keep the initial
  // request on the webapp root because static/proxy deployments do not all
  // rewrite nested React Router paths to index.html. Layout accepts the invite
  // from these query parameters and then navigates to the resolved game route.
  params.set('game', safeGame);
  return `${baseUrl.replace(/\/$/, '')}/?${params.toString()}`;
}

export function getInviteReplyMarkup(url, rejectToken) {
  return {
    inline_keyboard: [
      [
        // A web_app button keeps Telegram users inside the existing Mini App
        // instead of opening the game URL in Telegram's generic browser frame.
        { text: '✅ Accept', web_app: { url } },
        {
          text: '❌ Reject',
          // Telegram limits callback_data to 64 bytes. Room/account IDs can be
          // much longer, so the server supplies a short opaque action token.
          callback_data: `reject_invite:${rejectToken}`,
        },
      ],
    ],
  };
}

function normalizeAssetPath(assetPath) {
  if (!assetPath || typeof assetPath !== 'string') return null;
  if (assetPath.startsWith('http://') || assetPath.startsWith('https://')) {
    return assetPath;
  }
  if (assetPath.startsWith('/assets/') || assetPath.startsWith('/store-thumbs/')) {
    return resolvePublicAssetPath(assetPath);
  }
  if (path.isAbsolute(assetPath)) {
    return assetPath;
  }
  return resolvePublicAssetPath(assetPath);
}

function getBrandAssetCandidates(assetPath) {
  const candidates = [];
  const baseUrl = process.env.WEBAPP_BASE_URL || DEFAULT_WEBAPP_BASE_URL;
  if (assetPath) {
    candidates.push(assetPath);
    if (assetPath.startsWith('/')) {
      candidates.push(`${baseUrl.replace(/\/$/, '')}${assetPath}`);
    }
  }
  return [...new Set(candidates)];
}

function getReceiptBrandCandidates(primaryAsset, fallbackAssets = []) {
  const candidates = [
    primaryAsset,
    ...getBrandAssetCandidates(primaryAsset),
  ];

  for (const fallback of fallbackAssets.filter(Boolean)) {
    candidates.push(fallback, ...getBrandAssetCandidates(fallback));
  }

  return [...new Set(candidates.filter(Boolean))];
}

const RECEIPT_IMAGE_RETRY_ATTEMPTS = 6;
const RECEIPT_IMAGE_RETRY_DELAY_MS = 180;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeLoadImage(assetPath, options = {}) {
  const resolved = normalizeAssetPath(assetPath);
  if (!resolved) return null;

  const { loadImage } = await import('canvas');
  const attempts = Math.max(1, Number(options.attempts) || RECEIPT_IMAGE_RETRY_ATTEMPTS);
  const delayMs = Math.max(0, Number(options.delayMs) || RECEIPT_IMAGE_RETRY_DELAY_MS);

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const isWebp = /\.webp($|\?)/i.test(resolved);
      if (isWebp) {
        let sourceBuffer;
        if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
          const response = await fetch(resolved);
          if (!response.ok) throw new Error(`Failed to fetch image: ${response.status}`);
          sourceBuffer = Buffer.from(await response.arrayBuffer());
        } else {
          sourceBuffer = await fs.readFile(resolved);
        }
        const { default: sharp } = await import('sharp');
        const pngBuffer = await sharp(sourceBuffer).png().toBuffer();
        return await loadImage(pngBuffer);
      }
      return await loadImage(resolved);
    } catch {
      if (attempt < attempts && delayMs > 0) {
        await sleep(delayMs);
      }
    }
  }

  return null;
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}


function drawTonPlaygramMark(ctx, x, y, size, options = {}) {
  const label = options.label || '';
  const radius = size / 2;
  const gradient = ctx.createLinearGradient(x, y, x + size, y + size);
  gradient.addColorStop(0, '#22d3ee');
  gradient.addColorStop(1, '#6366f1');

  ctx.save();
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x + radius, y + radius, radius, 0, Math.PI * 2);
  ctx.fill();

  if (label) {
    ctx.fillStyle = '#e0f2fe';
    ctx.font = `700 ${Math.floor(size * 0.38)}px Sans`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + radius, y + radius + 1);
  }
  ctx.restore();
}

function drawAvatar(ctx, image, x, y, size, borderColor = '#67e8f9', label = '') {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (image) {
    ctx.drawImage(image, x, y, size, size);
  } else if (isTonPlaygramAccount(label)) {
    drawTonPlaygramMark(ctx, x, y, size);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.stroke();
}

function isTonPlaygramAccount(label = '') {
  if (!label) return false;
  const normalized = String(label).trim().toLowerCase();
  return normalized.includes('tonplaygram') || normalized === 'store' || normalized === 'treasury';
}

function getReceiptAvatarCandidates(photo, label) {
  if (isTonPlaygramAccount(label)) {
    return [TONPLAYGRAM_LOGO_ASSET, TONPLAYGRAM_LOGO_ASSET_FALLBACK];
  }

  const candidates = [];
  if (photo) candidates.push(photo);
  candidates.push(fallbackAvatarPath);
  return [...new Set(candidates.filter(Boolean))];
}

async function resolveReceiptAvatar(photo, label) {
  const candidates = getReceiptAvatarCandidates(photo, label);
  for (const candidate of candidates) {
    const avatar = await safeLoadImage(candidate);
    if (avatar) return avatar;
  }
  return null;
}

async function resolveReceiptBrandImage(candidates = [], options = {}) {
  for (const candidate of candidates.filter(Boolean)) {
    const image = await safeLoadImage(candidate, options);
    if (image) return image;
  }
  return null;
}

function resolveReceiptItemThumbnail(item = {}) {
  return (
    item?.itemThumbnail ||
    item?.thumbnail ||
    item?.icon ||
    item?.image ||
    item?.imageUrl ||
    null
  );
}

export async function generateReceiptImage({
  title,
  subtitle,
  amount,
  date = new Date(),
  fromName,
  toName,
  fromPhoto,
  toPhoto,
  itemThumbnail,
  itemLabel,
}) {
  const width = 900;
  const height = 1280;
  // Lobby invitations can start without loading native receipt renderers.
  const { createCanvas } = await import('canvas');
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#0f172a');
  gradient.addColorStop(1, '#1e293b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const cardX = 56;
  const cardY = 44;
  const cardW = width - cardX * 2;
  const cardH = height - cardY * 2;
  roundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = '#0b1120';
  ctx.fill();
  ctx.strokeStyle = 'rgba(103,232,249,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const logo = await resolveReceiptBrandImage(
    getReceiptBrandCandidates(TONPLAYGRAM_LOGO_ASSET, RECEIPT_BRAND_ICON_FALLBACKS),
    { attempts: 8, delayMs: 220 }
  );
  roundedRect(ctx, width / 2 - 130, 58, 260, 130, 30);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fill();

  const logoSize = 108;
  if (logo) {
    ctx.drawImage(logo, width / 2 - logoSize / 2, 68, logoSize, logoSize);
  } else {
    drawTonPlaygramMark(ctx, width / 2 - logoSize / 2, 68, logoSize);
  }


  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 42px Sans';
  ctx.textAlign = 'center';
  ctx.fillText('TonPlaygram', width / 2, 220);

  ctx.fillStyle = '#a5f3fc';
  ctx.font = '600 38px Sans';
  ctx.fillText(title || 'Transaction Receipt', width / 2, 286);

  if (subtitle) {
    ctx.fillStyle = '#93c5fd';
    ctx.font = '500 28px Sans';
    ctx.fillText(subtitle, width / 2, 332);
  }

  const amountBoxX = 120;
  const amountBoxY = 376;
  const amountBoxW = width - 240;
  const amountBoxH = 146;
  roundedRect(ctx, amountBoxX, amountBoxY, amountBoxW, amountBoxH, 24);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
  ctx.fill();

  const coin =
    (await resolveReceiptBrandImage(
      getReceiptBrandCandidates(TPC_ICON_ASSET, [TPC_ICON_ASSET_FALLBACK]),
      { attempts: 8, delayMs: 220 }
    )) ||
    (await resolveReceiptBrandImage(
      getReceiptBrandCandidates(TONPLAYGRAM_LOGO_ASSET, [TONPLAYGRAM_LOGO_ASSET_FALLBACK]),
      { attempts: 8, delayMs: 220 }
    ));

  const sign = amount > 0 ? '+' : '';
  const formatted = Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 52px Sans';
  ctx.textAlign = 'left';
  const amountText = `${sign}${formatted}`;
  const amountTextX = amountBoxX + 42;
  const amountTextY = amountBoxY + 92;
  ctx.fillText(amountText, amountTextX, amountTextY);

  const amountTextWidth = ctx.measureText(amountText).width;
  const tokenStartX = amountTextX + amountTextWidth + 22;
  if (coin) {
    ctx.drawImage(coin, tokenStartX, amountBoxY + 44, 52, 52);
  } else {
    drawTonPlaygramMark(ctx, tokenStartX, amountBoxY + 44, 52);
  }

  ctx.font = '700 38px Sans';
  ctx.fillStyle = '#a5f3fc';
  ctx.fillText('TPG', tokenStartX + 66, amountBoxY + 88);

  const fromAvatar = await resolveReceiptAvatar(fromPhoto, fromName);
  const toAvatar = await resolveReceiptAvatar(toPhoto, toName);

  const blockY = 590;
  const avatarSize = 120;
  drawAvatar(ctx, fromAvatar, 140, blockY, avatarSize, '#38bdf8', fromName);
  drawAvatar(ctx, toAvatar, width - 140 - avatarSize, blockY, avatarSize, '#818cf8', toName);

  ctx.strokeStyle = 'rgba(148,163,184,0.7)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(300, blockY + avatarSize / 2);
  ctx.lineTo(width - 300, blockY + avatarSize / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 28px Sans';
  ctx.textAlign = 'center';
  ctx.fillText(fromName || 'Sender', 200, blockY + avatarSize + 44);
  ctx.fillText(toName || 'Receiver', width - 200, blockY + avatarSize + 44);

  if (itemThumbnail) {
    const thumb = await safeLoadImage(itemThumbnail, { attempts: 8, delayMs: 220 });
    const itemBoxY = 820;
    roundedRect(ctx, 120, itemBoxY, width - 240, 250, 24);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.fill();

    if (thumb) {
      roundedRect(ctx, 156, itemBoxY + 34, 180, 180, 18);
      ctx.save();
      ctx.clip();
      ctx.drawImage(thumb, 156, itemBoxY + 34, 180, 180);
      ctx.restore();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.font = '700 30px Sans';
    ctx.fillText('NFT included', 374, itemBoxY + 98);
    ctx.font = '500 26px Sans';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(itemLabel || 'Store / NFT item', 374, itemBoxY + 150);
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px Sans';
  ctx.textAlign = 'center';
  ctx.fillText(`Issued: ${date.toLocaleString()}`, width / 2, height - 92);

  return canvas.toBuffer('image/png');
}

export async function sendTransferNotification(bot, toId, fromId, amount, note) {
  const [fromInfo, toInfo] = await Promise.all([
    fetchTelegramInfo(fromId).catch(() => null),
    fetchTelegramInfo(toId).catch(() => null)
  ]);

  const fromName =
    `${fromInfo?.firstName || ''}${fromInfo?.lastName ? ` ${fromInfo.lastName}` : ''}`.trim() ||
    String(fromId);
  const toName =
    `${toInfo?.firstName || ''}${toInfo?.lastName ? ` ${toInfo.lastName}` : ''}`.trim() ||
    'You';

  const image = await generateReceiptImage({
    title: 'TPG Transfer Received',
    subtitle: 'Statement details',
    amount,
    date: new Date(),
    fromName,
    toName,
    fromPhoto: fromInfo?.photoUrl,
    toPhoto: toInfo?.photoUrl,
  });

  await bot.telegram.sendPhoto(String(toId), { source: image });

  const noteText = note ? `\nNote: ${note}` : '';
  const caption = `🪙 You received ${amount.toFixed(2)} TPG from ${fromName}.${noteText}`;
  await bot.telegram.sendMessage(String(toId), caption);
}

export async function sendDepositNotification(bot, toId, amount) {
  const toInfo = await fetchTelegramInfo(toId).catch(() => null);
  const toName =
    `${toInfo?.firstName || ''}${toInfo?.lastName ? ` ${toInfo.lastName}` : ''}`.trim() ||
    'You';

  const image = await generateReceiptImage({
    title: 'Deposit Confirmed',
    subtitle: 'TPG credited successfully',
    amount,
    date: new Date(),
    fromName: 'TonPlaygram Treasury',
    toName,
    toPhoto: toInfo?.photoUrl,
  });

  await bot.telegram.sendPhoto(String(toId), { source: image });
  await bot.telegram.sendMessage(
    String(toId),
    `🪙 Your deposit of ${amount.toFixed(2)} TPG was credited.`
  );
}

export async function sendGiftNotification(bot, toId, gift, senderName, date, options = {}) {
  const toInfo = await fetchTelegramInfo(toId).catch(() => null);

  const image = await generateReceiptImage({
    title: 'NFT Gift Received',
    subtitle: 'Store/NFT statement',
    amount: 0,
    date,
    fromName: senderName,
    toName: `${toInfo?.firstName || ''}${toInfo?.lastName ? ` ${toInfo.lastName}` : ''}`.trim() || 'You',
    fromPhoto: options.senderPhoto,
    toPhoto: toInfo?.photoUrl,
    itemThumbnail: resolveReceiptItemThumbnail(gift),
    itemLabel: `${gift?.name || 'Gift'} • ${gift?.price || 0} TPG`,
  });

  await bot.telegram.sendPhoto(String(toId), { source: image });
  const caption = `🧧 You received ${gift.name} worth ${gift.price} TPG from ${senderName} on ${date.toLocaleString()}`;
  await bot.telegram.sendMessage(String(toId), caption);
}

export async function sendStorePurchaseNotification(bot, toId, payload) {
  const toInfo = await fetchTelegramInfo(toId).catch(() => null);
  const image = await generateReceiptImage({
    title: 'Store Purchase Completed',
    subtitle: 'NFT / item delivery receipt',
    amount: -Math.abs(payload.totalPrice || 0),
    date: payload.date || new Date(),
    fromName: `${toInfo?.firstName || ''}${toInfo?.lastName ? ` ${toInfo.lastName}` : ''}`.trim() || 'You',
    toName: 'TonPlaygram Store',
    fromPhoto: toInfo?.photoUrl,
    toPhoto: TONPLAYGRAM_LOGO_ASSET,
    itemThumbnail: resolveReceiptItemThumbnail(payload),
    itemLabel: payload.itemLabel,
  });

  await bot.telegram.sendPhoto(String(toId), { source: image });
  await bot.telegram.sendMessage(
    String(toId),
    `🛍️ Store purchase completed: ${payload.itemLabel} for ${Number(payload.totalPrice || 0).toFixed(2)} TPG.`
  );
}

export async function sendInviteNotification(
  bot,
  toId,
  fromId,
  name,
  type,
  roomId,
  token,
  amount,
  game,
  rejectToken = roomId,
) {
  let info;
  try {
    info = await fetchTelegramInfo(fromId);
  } catch {
    info = null;
  }
  const display =
    name ||
    (info?.firstName || '') + (info?.lastName ? ` ${info.lastName}` : '') ||
    String(fromId);
  const caption = `${display} invited you to a ${type} game`;

  const url = getInviteUrl(roomId, token, amount, game);
  const replyMarkup = getInviteReplyMarkup(url, rejectToken);


  const photo = info?.photoUrl ? { url: info.photoUrl } : { source: coinPath };
  try {
    await bot.telegram.sendPhoto(String(toId), photo, {
      caption,
      reply_markup: replyMarkup,
    });
  } catch (err) {
    console.error('Failed to send invite photo:', err.message);
  }

  await sendTPCNotification(bot, toId, caption, replyMarkup);

  return url;
}

export async function sendTPCNotification(bot, toId, caption, replyMarkup) {
  await bot.telegram.sendMessage(String(toId), caption, {
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

export async function writeReceiptPreview(filePath, payload) {
  const buffer = await generateReceiptImage(payload);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);
  return filePath;
}
