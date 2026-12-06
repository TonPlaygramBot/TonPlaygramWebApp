/** For the offline rehearsal CLI only. A production or remote replica connection is not supported. */
export function parseWelcomeFixtureConnection(env = process.env) {
  const mode = env.WELCOME_PREFLIGHT_FIXTURE_ONLY;
  const name = env.WELCOME_PREFLIGHT_DB;
  const match = /^mongodb:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})\/\?replicaSet=([A-Za-z][A-Za-z0-9_-]{0,49})$/.exec(
    env.WELCOME_PREFLIGHT_READONLY_MONGO_URI || ''
  );
  if (mode !== 'true' || typeof name !== 'string' || !/^welcome_fixture_[a-z0-9_]{1,40}$/.test(name) ||
      !match || Number(match[1]) > 65535) throw new Error('welcome_fixture_connection_required');
  return { uri:match[0], name, directConnection:true };
}
