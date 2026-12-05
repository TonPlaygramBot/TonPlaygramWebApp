import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {gameplayBetaAllowsBackgroundWrites} from '../bot/utils/gameplayBetaBackgroundPolicy.js';
test('API background writes are preserved unless the established opt-in is exactly true',()=>{
 assert.equal(gameplayBetaAllowsBackgroundWrites({}),true);
 for(const v of ['1','false',''])assert.equal(gameplayBetaAllowsBackgroundWrites({TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD:v}),true);
 assert.equal(gameplayBetaAllowsBackgroundWrites({TONPLAYGRAM_GAMEPLAY_BETA_FINANCE_GUARD:'true'}),false);
});
test('normal server launch and recovery registration consult the shared startup decision',()=>{
 const s=readFileSync(new URL('../bot/server.js',import.meta.url),'utf8');
 assert.match(s,/const backgroundWritesAllowed = gameplayBetaAllowsBackgroundWrites\(\);/);
 assert.match(s,/if \(backgroundWritesAllowed\) \{\s+setInterval\(\(\) => \{[^}]*bowlingStake\.recoverExpired\(\)[^}]*kartStake\.recoverExpired\(\)[^}]*blackwaterStake\.recoverExpired\(\)/);
 assert.match(s,/const telegramBotEnabled =\s+backgroundWritesAllowed &&/);
 assert.match(s,/const telegramWebhook = telegramBotEnabled \? getTelegramWebhookConfig\(\) : null;/);
 assert.match(s,/if \(telegramBotEnabled\) launchBotWithDelay\(\);/);
});
