# December welcome campaign

WebApp TPG only. Register through 21 December local time (exclusive cutoff 21 December 23:00 UTC). Eligible accounts can complete the Earn Tour after the signup cutoff while the campaign remains configured.

The Home card links to Earn, which explains Tasks and Mining and lets members share an invite. The first signed app session attempts to credit 5,000 TPG. The first-party Earn Tour asks three onboarding questions, verified by the server; success credits another 5,000 TPG and 5,000 TPG to the recorded eligible inviter. It works for either account provider without requiring paid social engagement. The quiz is an onboarding exercise, not a defense against multi-account abuse. No unlimited referral mining multiplier is issued by this campaign. Future boosts would need a finite duration or separate issuance cap. Existing mining and referral systems are unchanged.

Default disabled. Require TPG_WELCOME_ENABLED, TPG_WELCOME_STARTS_AT and TPG_WELCOME_CAP. The cap reserves both reward steps and any inviter amount against the same budget, so milestones cannot exceed reserved capacity. Proposed 15M TPG is not configured; no production credits or wallet transfers were made. Verify signed mobile onboarding and invite continuation, production transaction support, and prevent old wallet writers from overwriting campaign credits before activation.

Four policy tests, JSX transforms and local MongoDB replica-set fixtures passed, including wrong answer rejection, Google-shaped and Telegram-shaped account rows, six concurrent requests per referred signup and milestone, exactly one referral at completion, and direct-budget exhaustion. The fixture does not emulate provider sign-in or real mobile navigation.
