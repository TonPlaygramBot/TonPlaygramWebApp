import fs from 'node:fs';

describe('Render canonical host configuration', () => {
  const renderConfig = fs.readFileSync('render.yaml', 'utf8');

  test('deploys the API on the public host used by the profile client', () => {
    expect(renderConfig).toMatch(/name: tonplaygram-bot/);
    expect(renderConfig).toMatch(
      /key: VITE_API_BASE_URL\s+value: https:\/\/tonplaygram-bot\.onrender\.com/
    );
    expect(renderConfig).not.toMatch(/name: tonplaygram-api/);
  });
  test('serves chess on the same host and authenticates inside the bot process', () => {
    expect(renderConfig).toMatch(
      /key: VITE_MATCHMAKING_URL\s+value: wss:\/\/tonplaygram-bot\.onrender\.com\/colyseus\s/
    );
    const server = fs.readFileSync('bot/server.js', 'utf8');
    const gateway = fs.readFileSync('chess-multiplayer-server/src/embedded.ts', 'utf8');
    expect(server).toContain("app.use('/colyseus', chessGateway.handleRequest)");
    expect(server).toContain('accountApiUrl: `http://127.0.0.1:${PORT}`');
    expect(gateway).toContain('process.env.ACCOUNT_API_URL = accountUrl.origin');
    expect(gateway).toContain("process.env.AUTH_REQUIRED = 'true'");
  });
});
