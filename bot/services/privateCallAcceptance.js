// Require the existing signed Social session; never allow a device ID from the client.
export function registerFriendCallAccept(socket, {
  privateCalls, requireSocialSocket, emitSocialEvent, bindPrivateCallRecipientSocket = false
}) {
  socket.on('friendCall:accept', async ({ roomId } = {}, cb) => {
    try {
      const user = await requireSocialSocket(socket);
      const accepted = privateCalls.acceptFromSocket(roomId, user.accountId, socket.id);
      const call = accepted?.call;
      if (!call) return cb?.({ success: false, error: 'Call unavailable' });
      if (!bindPrivateCallRecipientSocket || accepted.changed) {
        emitSocialEvent([call.fromAccountId, call.toAccountId], 'friendCall:accepted', { roomId: call.roomId });
      }
      cb?.({ success: true, call });
    } catch { cb?.({ success: false, error: 'reauthentication_required' }); }
  });
}
