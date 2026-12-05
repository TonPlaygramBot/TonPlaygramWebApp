import mongoose from 'mongoose';
import { parseWelcomePreflightOptions, readExistingWelcomePreflight } from '../utils/welcomeExistingPreflight.js';

async function main() {
  const options = parseWelcomePreflightOptions();
  const uri = process.env.WELCOME_PREFLIGHT_READONLY_MONGO_URI;
  const name = process.env.WELCOME_PREFLIGHT_DB;
  if (!uri || !name || !/^[A-Za-z0-9_-]{1,64}$/.test(name)) {
    throw new Error('preflight requires dedicated read-only connection settings');
  }
  const client = new mongoose.mongo.MongoClient(uri, {
    appName:'welcome-existing-read-preflight', maxPoolSize:1,
    serverSelectionTimeoutMS:7000, connectTimeoutMS:5000, socketTimeoutMS:10000
  });
  let session;
  try {
    await client.connect();
    session = client.startSession({ snapshot:true });
    const result = await readExistingWelcomePreflight({ ...options, db:client.db(name), session });
    process.stdout.write(JSON.stringify(result,null,2)+'\n');
    if (!result.scanComplete || result.budgetCheck !== 'covers_existing_only' || result.balanceReview > 0) {
      process.exitCode = 2;
    }
  } finally {
    if (session) await session.endSession();
    await client.close();
  }
}
main().catch(() => {
  // Do not print connection errors, member URLs, tokens, or individual records.
  console.error('Welcome preflight unavailable. Check required UTC start/cap, read-only DB access, and snapshot support.');
  process.exitCode = 1;
});
