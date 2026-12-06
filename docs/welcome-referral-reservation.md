# Welcome Bonus reserve decision (offline)
 
The exercised current worker uses one shared pool. If the cap fits a signup award but not its eligible referral, the signup posts, the inviter does not, and an unchanged retry does not move funds. The decision aid in `bot/utils/welcomeReservationPlan.js` evaluates a **proposed separate reserve** without wiring it to settlement.

Supply approved per-claim TPG amounts and a total cap explicitly (there are no defaults), planned base and referral reserves, a bound for unpaid existing users, a bound for new signups, and a bound for distinct eligible inviters. An eligible referral requires a verified new signup; multiple referrals by the same inviter are not multiple expected claims. Reserve coverage is conditional on the supplied bounds, not on any production census or funds. Base capacity includes both existing and new cohorts; the calculation does not choose between them if the reserve falls short.

Recommended before a guaranteed referral announcement: choose and fund a separate reserve, verify safe accounting, and keep the signup allowance from consuming it. Options that need explicit approval are base-first with a disclosed limit, a separate reserve with approved caps per class, or delaying both grants where the required pair cannot fit. Increasing the combined cap alone does not make an independently reserved referral promise.

Nothing in this tool initiates or authorizes settlement, changes amounts, or writes configuration. A real rollout still requires reward denomination, campaign cap, approved liability bounds and verified onboarding/Wallet controls. Run the offline examples with `node --test test/welcomeReservationPlan.test.mjs`.
