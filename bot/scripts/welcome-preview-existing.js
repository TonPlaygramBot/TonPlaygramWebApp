import mongoose from 'mongoose';
import { parseWelcomeFixtureConnection } from '../utils/welcomeFixtureConnection.js';
import { parseWelcomePreflightOptions, readExistingWelcomePreflight } from '../utils/welcomeExistingPreflight.js';

async function main() {
  const { uri, name, directConnection } = parseWelcomeFixtureConnection();
  const options = parseWelcomePreflightOptions();
  const client = new mongoose.mongo.MongoClient(uri, {
    directConnection,
    appName:'welcome-existing-read-preflight', maxPoolSize:1,
    serverSelectionTimeoutMS:7000, connectTimeoutMS:5000, socketTimeoutMS:10000
  });
  let session;
  try {
    await client.connect();
    session = client.startSession({ snapshot:true });
    const result = await readExistingWelcomePreflight({ ...options, db:client.db(name), session });
    process.stdout.write(JSON.stringify({ ...result, fixtureOnly:true, releaseReady:false },null,2)+'\n');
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
  console.error('Welcome preflight unavailable. Check fixture-only mode, loopback replica set, reserved database name, and required UTC start/cap.');
  process.exitCode = 1;
});
