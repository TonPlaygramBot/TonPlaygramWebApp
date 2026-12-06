import { Router } from 'express';
import {randomBytes} from 'node:crypto';
import rateLimit from 'express-rate-limit';
import User from '../models/User.js';
import FriendRequest from '../models/FriendRequest.js';
import Post from '../models/Post.js';
import bot from '../bot.js';
import socialAuthenticate from '../middleware/socialAuth.js';
import socialMessages from './socialMessages.js';
import { friendRequestParticipantFilter, resolveRequestParticipants } from './friendRequestParticipants.js';
import { buildPeopleDirectoryFilter, DIRECTORY_HANDLE, projectDirectoryPerson, projectPrivateDirectoryRequest, userIdentity, userIdentityFilter } from './socialPeopleDirectory.js';
import { sendPushNotifications } from '../services/pushNotificationService.js';

const router = Router();
router.use(socialAuthenticate);
router.use(socialMessages);

function authCanUseIdentity(auth, identity) {
  const value = String(identity ?? '');
  return Boolean(
    auth?.apiToken ||
    (auth?.telegramId != null && value === String(auth.telegramId)) ||
    (auth?.accountId && value === String(auth.accountId))
  );
}

function requireMatchingTelegram(req, res, telegramId) {
  if (!authCanUseIdentity(req.auth, telegramId)) {
    res.status(403).json({ error: 'forbidden' });
    return false;
  }
  return true;
}

async function requireRequestRecipient(req, res, identity) {
  if (authCanUseIdentity(req.auth, identity)) return true;
  const auth = req.auth || {};
  const ownerSelector = auth.accountId
    ? { accountId: String(auth.accountId) }
    : auth.googleId
      ? { googleId: String(auth.googleId) }
      : auth.telegramId != null
        ? { telegramId: Number(auth.telegramId) }
        : null;
  const owner = ownerSelector
    ? await User.findOne(ownerSelector).select('telegramId accountId').lean()
    : null;
  if (owner && [owner.telegramId, owner.accountId].some((value) => String(value) === String(identity))) {
    return true;
  }
  res.status(403).json({ error: 'forbidden' });
  return false;
}

function findSocialUser(identity, selection = '') {
  const query = User.findOne(userIdentityFilter(identity));
  return selection ? query.select(selection) : query;
}

// Limit authenticated directory queries by account across its devices; the
// legacy search endpoint keeps its existing client contract and limits.
const directoryLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `social-directory:${req.auth.accountId}`,
  handler: (_req, res) => res.status(429).json({ error: 'Too many searches. Please wait a moment and try again.' })
});

const requireDirectoryEnabled = (_req,res,next) =>
  process.env.MESSENGER_DISCOVERY_ENABLED === 'true' ? next() : res.status(404).json({error:'directory_unavailable'});

const directoryMutationLimiter = rateLimit({
  windowMs:60_000,limit:10,standardHeaders:'draft-7',legacyHeaders:false,
  keyGenerator:req=>`social-directory-mutation:${req.auth.accountId}`
});

router.post('/directory-preference', requireDirectoryEnabled, directoryMutationLimiter, async (req,res) => {
  const enabled=req.body?.enabled;
  if (enabled !== undefined && typeof enabled !== 'boolean') return res.status(400).json({error:'invalid_discoverability'});
  const owner={_id:req.socialUser._id,accountId:req.auth.accountId,isBanned:{$ne:true}};
  try {
    if (enabled === false) {
      const result=await User.updateOne(owner,{$unset:{messengerDirectoryHandle:1}}).maxTimeMS(2000);
      return result.matchedCount === 1 ? res.json({discoverable:false}) : res.status(404).json({error:'account_unavailable'});
    }
    if (enabled === true) {
      // Reuse an active handle; an opt-out removes it so later consent issues
      // a fresh one. Each one is independent of the user's account IDs.
      await User.updateOne({...owner,nickname:{$regex:/\S/},messengerDirectoryHandle:{$exists:false}},
        {$set:{messengerDirectoryHandle:'d_'+randomBytes(24).toString('base64url')}}).maxTimeMS(2000);
    }
    const user=await User.findOne(owner).select('messengerDirectoryHandle nickname -_id').maxTimeMS(2000).lean();
    if (!user) return res.status(404).json({error:'account_unavailable'});
    const discoverable = DIRECTORY_HANDLE.test(user.messengerDirectoryHandle ?? '') && /\S/.test(user.nickname ?? '');
    if (enabled === true && !discoverable) return res.status(409).json({error:'set_a_nickname_first'});
    return res.json({discoverable});
  } catch {
    return res.status(503).json({error:'discoverability_unavailable'});
  }
});

router.post('/search', (req, res, next) => {
  if (req.body?.directory !== true) return next();
  if (!req.auth?.socialVerified || !req.auth.accountId) return res.status(401).json({ error: 'reauthentication_required' });
  return requireDirectoryEnabled(req,res,()=>directoryLimiter(req,res,next));
}, async (req, res) => {
  const { query, telegramId, directory } = req.body || {};
  if (directory === true) {
    const filter = buildPeopleDirectoryFilter(query, req.auth, req.socialUser?.friends);
    if (!filter) return res.status(400).json({ error: 'Enter 2 to 80 characters to search.' });
    try {
      const people = await User.find(filter)
        .select('messengerDirectoryHandle nickname -_id')
        .limit(20)
        .maxTimeMS(2000)
        .lean();
      return res.json(people.map(projectDirectoryPerson).filter(person => person.directoryHandle && person.nickname));
    } catch (error) {
      console.error('Messenger directory search failed:', error.name);
      return res.status(503).json({ error: 'Search is temporarily unavailable. Please try again.' });
    }
  }
  if (!query) return res.json([]);
  if (typeof query !== 'string' || query.length > 80) return res.status(400).json({ error: 'invalid search query' });
  if (telegramId && !requireMatchingTelegram(req, res, telegramId)) return;
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escapeRegExp(query), 'i');
  const filter = {
    $or: [
      { firstName: regex },
      { lastName: regex },
      { nickname: regex }
    ]
  };
  if (telegramId) {
    filter.telegramId = { $ne: Number(telegramId) };
  }
  const users = await User.find(filter)
    .limit(20)
    .select('telegramId firstName lastName nickname photo');
  res.json(users);
});

const privateReceipt = request => ({_id:String(request._id),status:request.status});
async function ownsRequestRecipient(req,res,request) {
  if (!request.directoryOnly) return requireRequestRecipient(req,res,request.to);
  if (request.directoryRecipient && String(request.directoryRecipient) === String(req.socialUser?._id)) return true;
  res.status(403).json({error:'forbidden'});
  return false;
}
async function sendSocialFriendRequest(req, res) {
  const { fromId, toId, directoryHandle } = req.body ?? {};
  const directory = req.path === '/directory-request';
  if (directory && (typeof directoryHandle !== 'string' || !DIRECTORY_HANDLE.test(directoryHandle))) {
    return res.status(400).json({error:'invalid_directory_handle'});
  }
  if (!directory && (!fromId || !toId)) {
    return res.status(400).json({ error: 'fromId and toId required' });
  }
  if (!directory && !requireMatchingTelegram(req, res, fromId)) return;
  const senderUser = directory ? req.socialUser :
    await findSocialUser(fromId, 'telegramId accountId firstName lastName nickname photo friends');
  const recipientUser = directory ? await User.findOne({
    messengerDirectoryHandle:directoryHandle, isBanned:{$ne:true}, nickname:{$regex:/\S/}
  }).select('telegramId accountId pushTokens') : await findSocialUser(toId, 'telegramId accountId pushTokens');
  if (!senderUser || !recipientUser) return res.status(404).json({ error: 'player not found' });
  const normalizedFromId = userIdentity(senderUser);
  const normalizedToId = userIdentity(recipientUser);
  if (String(normalizedFromId) === String(normalizedToId)) {
    return res.status(400).json({ error: 'you cannot add yourself' });
  }
  const alreadyFriends = senderUser.friends?.some((id) => String(id) === String(normalizedToId));
  if (alreadyFriends) return res.status(409).json({ error: 'already friends' });

  // Reuse a previous rejected/accepted pair rather than failing against the
  // unique index, and make repeated taps on a pending request idempotent.
  const reqDoc = await FriendRequest.findOneAndUpdate(
    { from: normalizedFromId, to: normalizedToId },
    { $set: { status: 'pending', createdAt: new Date(), ...(directory ? {directoryOnly:true,directorySender:senderUser._id,directoryRecipient:recipientUser._id} : {}) } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  const sender = senderUser.toObject?.() ?? senderUser;
  const privateRequest = reqDoc.directoryOnly === true;
  const recipient = recipientUser.toObject();
  const sockets = req.app.get('userSockets');
  const io = req.app.get('io');
  const targets = new Set([
    ...(sockets?.get(String(directory ? normalizedToId : toId)) || []),
    ...(recipient?.accountId ? sockets?.get(String(recipient.accountId)) || [] : [])
  ]);
  // Directory contacts use only the existing signed social registry; never
  // route a private request to a legacy identity-registration socket.
  if (privateRequest) {
    try {
      req.app.get('emitSocialEvent')?.([String(recipient.accountId)],'friendRequest',{
        requestId:String(reqDoc._id),status:reqDoc.status
      });
    } catch { /* Persisted inbox receipt remains authoritative. */ }
    return res.json(privateReceipt(reqDoc));
  }
  for (const socketId of targets) {
    io?.to(socketId).emit('friendRequest', {
      requestId: String(reqDoc._id),
      fromTelegramId:Number(fromId), fromAccountId:sender?.accountId,
      fromName:sender?.nickname || `${sender?.firstName || ''} ${sender?.lastName || ''}`.trim() || String(fromId),
      fromPhoto:sender?.photo || ''
    });
  }
  try {
    if (recipient.telegramId) await bot.telegram.sendMessage(
      String(recipient.telegramId),
      `You have a new friend request from ${fromId}`
    );
  } catch (err) {
    console.error('Failed to send Telegram notification:', err.message);
  }
  sendPushNotifications(
    recipient.pushTokens || [],
    { title: 'New friend request', body: `${sender?.nickname || sender?.firstName || 'A player'} wants to add you as a friend.` },
    { type: 'friendRequest', requestId: String(reqDoc._id) }
  ).catch((err) => console.error('Failed to send friend request push:', err.message));
  res.json(reqDoc);
}
router.post('/request', sendSocialFriendRequest);
router.post('/directory-request', requireDirectoryEnabled, directoryMutationLimiter, sendSocialFriendRequest);

async function acceptPrivateDirectoryRequest(req,res,request) {
  try {
    // MongoDB driver 5 returns the commit response rather than the callback value.
    let result;
    await User.db.transaction(async session=>{
      result=undefined;
      const owner={_id:request._id,directoryOnly:true,directoryRecipient:req.socialUser._id};
      const pending=await FriendRequest.findOne(owner).session(session);
      if (!pending) throw new Error('request_unavailable');
      if (pending.status !== 'pending') { result={receipt:privateReceipt(pending)}; return; }
      const sender=await User.findOne({_id:pending.directorySender,isBanned:{$ne:true}})
        .select('accountId telegramId').session(session).lean();
      const recipient=await User.findOne({_id:pending.directoryRecipient,isBanned:{$ne:true}})
        .select('accountId telegramId').session(session).lean();
      // A renamed or relinked participant needs a fresh invitation. Never
      // resolve a private request by a legacy numeric/text alias.
      if (!sender?.accountId || !recipient?.accountId || String(sender._id)===String(recipient._id) ||
          userIdentity(sender)!==pending.from || userIdentity(recipient)!==pending.to) {
        throw new Error('request_unavailable');
      }
      const accepted=await FriendRequest.findOneAndUpdate({...owner,status:'pending'},{$set:{status:'accepted'}},
        {session,new:true});
      if (!accepted) throw new Error('request_unavailable');
      const a=await User.updateOne({_id:sender._id,isBanned:{$ne:true}},{$addToSet:{friends:userIdentity(recipient)}},{session});
      const b=await User.updateOne({_id:recipient._id,isBanned:{$ne:true}},{$addToSet:{friends:userIdentity(sender)}},{session});
      if (a.matchedCount !== 1 || b.matchedCount !== 1) throw new Error('request_unavailable');
      result={receipt:privateReceipt(accepted),senderAccountId:String(sender.accountId)};
    });
    if (!result?.receipt) throw new Error('empty_transaction_result');
    if (result.senderAccountId) {
      try {
        req.app.get('emitSocialEvent')?.([result.senderAccountId],'friendRequestAccepted',{
          requestId:result.receipt._id,status:'accepted'
        });
      } catch { /* A notification failure does not undo the friendship. */ }
    }
    return res.json(result.receipt);
  } catch (error) {
    return res.status(error?.message==='request_unavailable'?409:503).json({error:'request_unavailable'});
  }
}

router.post('/accept', async (req, res) => {
  const { requestId } = req.body;
  const fr = await FriendRequest.findById(requestId);
  if (!fr) return res.status(404).json({ error: 'request not found' });
  if (!(await ownsRequestRecipient(req,res,fr))) return;
  if (fr.directoryOnly) return acceptPrivateDirectoryRequest(req,res,fr);
  if (fr.status !== 'pending') return res.json(fr.directoryOnly ? privateReceipt(fr) : fr);
  fr.status = 'accepted';
  await fr.save();
  await User.updateOne(fr.directoryOnly ? {_id:fr.directorySender} : userIdentityFilter(fr.from), { $addToSet: { friends: fr.to } });
  await User.updateOne(fr.directoryOnly ? {_id:fr.directoryRecipient} : userIdentityFilter(fr.to), { $addToSet: { friends: fr.from } });
  const sender = await findSocialUser(fr.from, 'accountId telegramId pushTokens').lean();
  const recipient = await findSocialUser(fr.to, 'telegramId firstName lastName nickname')
    .select('firstName lastName nickname')
    .lean();
  const sockets = req.app.get('userSockets');
  const io = req.app.get('io');
  const targets = new Set([
    ...(sockets?.get(String(fr.from)) || []),
    ...(sender?.accountId ? sockets?.get(String(sender.accountId)) || [] : [])
  ]);
  const acceptedBy = recipient?.nickname ||
    `${recipient?.firstName || ''} ${recipient?.lastName || ''}`.trim() ||
    String(fr.to);
  for (const socketId of targets) {
    io?.to(socketId).emit('friendRequestAccepted', {
      requestId: String(fr._id),
      byTelegramId: fr.to,
      byName: acceptedBy
    });
  }
  try {
    if (sender?.telegramId) await bot.telegram.sendMessage(
      String(sender.telegramId),
      `Your friend request to ${fr.to} was accepted`
    );
  } catch (err) {
    console.error('Failed to send Telegram notification:', err.message);
  }
  sendPushNotifications(
    sender?.pushTokens || [],
    { title: 'Friend request accepted', body: `${acceptedBy} accepted your friend request.` },
    { type: 'friendRequestAccepted', requestId: String(fr._id) }
  ).catch((err) => console.error('Failed to send friend acceptance push:', err.message));
  res.json(fr.directoryOnly ? privateReceipt(fr) : fr);
});

router.post('/reject', async (req, res) => {
  const { requestId } = req.body;
  const fr = await FriendRequest.findById(requestId);
  if (!fr) return res.status(404).json({ error: 'request not found' });
  if (!(await ownsRequestRecipient(req,res,fr))) return;
  if (fr.directoryOnly) {
    const owner={_id:fr._id,directoryOnly:true,directoryRecipient:req.socialUser._id};
    const rejected=await FriendRequest.findOneAndUpdate({...owner,status:'pending'},{$set:{status:'rejected'}},{new:true});
    const latest=rejected ?? await FriendRequest.findOne(owner);
    return latest ? res.json(privateReceipt(latest)) : res.status(404).json({error:'request_unavailable'});
  }
  if (fr.status === 'pending') {
    fr.status = 'rejected';
    await fr.save();
  }
  res.json(fr.directoryOnly ? privateReceipt(fr) : fr);
});

router.post('/requests', async (req, res) => {
  const { telegramId } = req.body;
  if (!telegramId) return res.status(400).json({ error: 'telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const currentUser = req.socialUser;
  if (!currentUser) return res.json([]);
  const normalizedId = userIdentity(currentUser);
  const requests = await FriendRequest.find({
    status: 'pending',
    $or: [
      {directoryOnly:{$ne:true},$or:[{to:normalizedId},{from:normalizedId}]},
      {directoryOnly:true,$or:[{directorySender:currentUser._id},{directoryRecipient:currentUser._id}]}
    ]
  })
    .sort({ createdAt: -1 })
    .lean();
  const legacyRequests = requests.filter(item => !item.directoryOnly);
  const users = await User.find(friendRequestParticipantFilter(legacyRequests))
    .select('telegramId accountId firstName lastName nickname photo').lean();
  const participantFor = resolveRequestParticipants(users);
  const directoryPeerIds = requests.filter(item=>item.directoryOnly)
    .map(item=>String(item.directorySender)===String(currentUser._id) ? item.directoryRecipient : item.directorySender)
    .filter(Boolean);
  const directoryPeers = directoryPeerIds.length ? await User.find({_id:{$in:directoryPeerIds}})
    .select('nickname messengerDirectoryHandle').lean() : [];
  const directoryPeerById = new Map(directoryPeers.map(peer=>[String(peer._id),peer]));
  const response = requests.map((request) => {
    if (request.directoryOnly) {
      const outgoing = String(request.directorySender) === String(currentUser._id);
      const peer = directoryPeerById.get(String(outgoing ? request.directoryRecipient : request.directorySender));
      return projectPrivateDirectoryRequest(request,peer,outgoing);
    }
    const fromUser = participantFor(request.from);
    const toUser = participantFor(request.to);
    const displayName = (user) =>
      user?.nickname ||
      `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
      '';
    return {
      ...request,
      requestId: String(request._id),
      fromId: request.from,
      toId: request.to,
      fromTelegramId: request.from,
      toTelegramId: request.to,
      fromAccountId: fromUser?.accountId,
      toAccountId: toUser?.accountId,
      fromName: displayName(fromUser),
      toName: displayName(toUser),
      fromPhoto: fromUser?.photo || '',
      toPhoto: toUser?.photo || ''
    };
  });
  res.json(response);
});

router.post('/friends', async (req, res) => {
  const { telegramId } = req.body;
  if (!telegramId) return res.status(400).json({ error: 'telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const user = await findSocialUser(telegramId);
  if (!user) return res.json([]);
  const friendIds = user.friends || [];
  const numericIds = friendIds.map(Number).filter(Number.isFinite);
  const friends = await User.find({ $or: [{ telegramId: { $in: numericIds } }, { accountId: { $in: friendIds.map(String) } }] })
    .select('telegramId accountId firstName lastName nickname photo');
  res.json(friends.map((friend) => ({ ...friend.toObject(), socialId: userIdentity(friend) })));
});

router.post('/wall/list', async (req, res) => {
  const { ownerId } = req.body;
  if (!ownerId) return res.status(400).json({ error: 'ownerId required' });
  if (!requireMatchingTelegram(req, res, ownerId)) return;
  const posts = await Post.find({ owner: ownerId })
    .sort({ pinned: -1, createdAt: -1 })
    .limit(100);
  res.json(posts);
});

router.post('/wall/feed', async (req, res) => {
  const { telegramId } = req.body;
  if (!telegramId) return res.status(400).json({ error: 'telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const user = await User.findOne({ telegramId });
  const owners = [telegramId, ...(user?.friends || [])];
  const posts = await Post.find({ owner: { $in: owners } })
    .sort({ pinned: -1, createdAt: -1 })
    .limit(100);

  await Post.updateMany(
    { _id: { $in: posts.map((p) => p._id) }, owner: { $ne: telegramId } },
    { $inc: { views: 1 } }
  );
  res.json(posts);
});

router.post('/wall/post', async (req, res) => {
  const { ownerId, authorId, text, photo, photoAlt, tags, sharedPost } = req.body;
  if (!ownerId || !authorId)
    return res.status(400).json({ error: 'ownerId and authorId required' });
  if (!requireMatchingTelegram(req, res, ownerId)) return;
  if (!requireMatchingTelegram(req, res, authorId)) return;
  const post = await Post.create({
    owner: ownerId,
    author: authorId,
    text,
    photo,
    photoAlt,
    tags: tags || [],
    sharedPost
  });
  res.json(post);
});

router.post('/wall/like', async (req, res) => {
  const { postId, telegramId } = req.body;
  if (!postId || !telegramId)
    return res.status(400).json({ error: 'postId and telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const post = await Post.findByIdAndUpdate(
    postId,
    { $addToSet: { likes: telegramId } },
    { new: true }
  );
  if (post && telegramId !== post.owner) {
    try {
      await bot.telegram.sendMessage(
        String(post.owner),
        `Your post was liked by ${telegramId}`
      );
    } catch (err) {
      console.error('Failed to send Telegram notification:', err.message);
    }
  }
  res.json(post);
});

router.post('/wall/comment', async (req, res) => {
  const { postId, telegramId, text } = req.body;
  if (!postId || !telegramId || !text)
    return res
      .status(400)
      .json({ error: 'postId, telegramId and text required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const comment = { author: telegramId, text };
  const post = await Post.findByIdAndUpdate(
    postId,
    { $push: { comments: comment } },
    { new: true }
  );
  if (post && telegramId !== post.owner) {
    try {
      await bot.telegram.sendMessage(
        String(post.owner),
        `New comment on your post from ${telegramId}: ${text}`
      );
    } catch (err) {
      console.error('Failed to send Telegram notification:', err.message);
    }
  }
  res.json(post);
});

router.post('/wall/share', async (req, res) => {
  const { postId, telegramId } = req.body;
  if (!postId || !telegramId)
    return res.status(400).json({ error: 'postId and telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const original = await Post.findById(postId);
  if (!original) return res.status(404).json({ error: 'post not found' });
  const shared = await Post.create({
    owner: telegramId,
    author: telegramId,
    text: original.text,
    photo: original.photo,
    photoAlt: original.photoAlt,
    sharedPost: postId
  });
  res.json(shared);
});

router.post('/wall/react', async (req, res) => {
  const { postId, telegramId, emoji } = req.body;
  if (!postId || !telegramId || !emoji)
    return res
      .status(400)
      .json({ error: 'postId, telegramId and emoji required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const update = {};
  update[`reactions.${emoji}`] = telegramId;
  const post = await Post.findByIdAndUpdate(
    postId,
    { $addToSet: update },
    { new: true }
  );
  res.json(post);
});

router.post('/wall/update', async (req, res) => {
  const { postId, telegramId, text, tags, photo, photoAlt } = req.body;
  if (!postId || !telegramId)
    return res.status(400).json({ error: 'postId and telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const updates = {};
  if (typeof text === 'string') updates.text = text;
  if (Array.isArray(tags)) updates.tags = tags;
  if (typeof photo === 'string') updates.photo = photo;
  if (typeof photoAlt === 'string') updates.photoAlt = photoAlt;
  if (Object.keys(updates).length === 0)
    return res.status(400).json({ error: 'no updates provided' });
  const post = await Post.findOneAndUpdate(
    { _id: postId, owner: telegramId },
    { $set: updates },
    { new: true }
  );
  if (!post) return res.status(404).json({ error: 'post not found' });
  res.json(post);
});

router.post('/wall/delete', async (req, res) => {
  const { postId, telegramId } = req.body;
  if (!postId || !telegramId)
    return res.status(400).json({ error: 'postId and telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const post = await Post.findOneAndDelete({ _id: postId, owner: telegramId });
  if (!post) return res.status(404).json({ error: 'post not found' });
  res.json({ success: true });
});

router.post('/wall/trending', async (req, res) => {
  const limit = Math.max(1, Math.min(Number(req.body.limit) || 20, 50));
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const posts = await Post.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $addFields: { likesCount: { $size: '$likes' } } },
    { $sort: { likesCount: -1, createdAt: -1 } },
    { $limit: limit }
  ]);
  res.json(posts);
});

router.post('/wall/pin', async (req, res) => {
  const { postId, telegramId, pinned } = req.body;
  if (!postId || !telegramId)
    return res.status(400).json({ error: 'postId and telegramId required' });
  if (!requireMatchingTelegram(req, res, telegramId)) return;
  const post = await Post.findOne({ _id: postId, owner: telegramId });
  if (!post) return res.status(404).json({ error: 'post not found' });
  post.pinned = !!pinned;
  await post.save();
  res.json(post);
});

export default router;
