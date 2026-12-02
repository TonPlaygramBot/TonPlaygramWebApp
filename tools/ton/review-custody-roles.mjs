import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { reviewTonCustodyRoles } from './custody-role-config.mjs';

const MAX_CONFIG_BYTES = 16_384;

function parseUniqueJson(text) {
  // Validate JSON syntax first, then detect duplicate decoded keys that
  // JSON.parse would otherwise silently overwrite.
  const result = JSON.parse(text);
  const tokens = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^"{}[\],:\s]+/gs;
  let current;
  const next = () => { current = tokens.exec(text)?.[0]; };
  const value = (depth) => {
    if (depth > 32) throw Error('config nesting exceeds 32 levels');
    if (current === '{') {
      const names = new Set();
      next();
      if (current !== '}') for (;;) {
        const name = JSON.parse(current);
        if (names.has(name)) throw Error('config contains duplicate JSON fields');
        names.add(name);
        next(); // colon, already validated
        next();
        value(depth + 1);
        if (current !== ',') break;
        next();
      }
    } else if (current === '[') {
      next();
      if (current !== ']') for (;;) {
        value(depth + 1);
        if (current !== ',') break;
        next();
      }
    }
    next();
  };
  next();
  value(0);
  return result;
}

try {
  if (process.argv.length !== 3) throw Error('usage: node review-custody-roles.mjs <private-config.json>');
  let text;
  try {
    const f = await open(process.argv[2], constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      const stat = await f.stat();
      if (!stat.isFile() || stat.size > MAX_CONFIG_BYTES) throw Error();
      const buffer = Buffer.alloc(MAX_CONFIG_BYTES + 1);
      let total = 0;
      while (total < buffer.length) {
        const { bytesRead } = await f.read(buffer, total, buffer.length - total, total);
        if (!bytesRead) break;
        total += bytesRead;
      }
      if (total > MAX_CONFIG_BYTES) throw Error();
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, total));
    } finally {
      await f.close();
    }
  } catch {
    throw Error('could not read a regular UTF-8 config of at most 16 KiB');
  }
  let source;
  try {
    source = parseUniqueJson(text);
  } catch (error) {
    throw Error(error instanceof SyntaxError ? 'invalid JSON config' : error.message);
  }
  console.log(JSON.stringify(reviewTonCustodyRoles(source), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
