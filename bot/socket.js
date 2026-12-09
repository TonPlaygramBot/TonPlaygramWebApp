import { Server as SocketIOServer } from 'socket.io';
import { Encoder, Decoder } from 'socket.io-parser';
import { redactTelegramAvatarJson } from './utils/telegramAvatarSafety.js';

class SafeEncoder extends Encoder {
  constructor() { super(redactTelegramAvatarJson); }
}

let io = null;

export function initSocket(server, options) {
  io = new SocketIOServer(server, { ...options, parser: { Encoder: SafeEncoder, Decoder } });
  return io;
}

export function getIO() {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
}
