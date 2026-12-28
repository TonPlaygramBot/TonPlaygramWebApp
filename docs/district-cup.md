# Kupa e Lagjeve

The Games tab hosts a free weekend pilot. Each Saturday and Sunday in Europe/Tirane, each signed player gets one answer per challenge. On weekdays the tab shows the latest scores and allows team registration. The server sets dates using Tirana calendar days so daylight saving changes preserve the weekend boundaries.

| Venue | Cup rules challenge |
| --- | --- |
| Pazari i Ri | Domino players choose a tile that fits an open end. |
| Pazari i Ri | Murlan players choose a combination that beats a pair. |
| Bllok | Nine-ball players pick the legal winning outcome from three preset shots. |

The Cup scores rule decisions only. It does not verify live matches, reconstruct pool physics or accept game clients' reported scores. It has no entry fee, currency award or wallet integration.

Players create a team for either district or join through the team's private code. Each account represents one team throughout the pilot. All three challenges score for the team's chosen district, regardless of venue. The first correct answer earns the team a badge for the calendar year of the Cup Saturday.

The server requires verified Telegram or Google credentials. Each deal belongs to one account and Saturday. A conditional MongoDB write records the choice and its point together. Retries return the original result. Team codes remain visible only to signed members. Standings show totals without names or account identifiers.

The return metric counts distinct teams with at least one accepted answer in both the previous and current weekend, divided by teams that answered in the previous weekend. An incorrect answer counts as participation. Opening the tab, registering or requesting a deal alone does not. A weekend in progress has provisional totals.

Run `node --test bot/tests/districtCup.test.js` for rules and credential tests. Set `MONGOMS_SYSTEM_BINARY` to a local mongod executable to include the isolated database test. Run `npm --prefix webapp run test:navigation -- DistrictCup` for the UI.
