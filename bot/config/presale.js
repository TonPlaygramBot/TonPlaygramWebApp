// The offline checklist and the public status share IDs only. Private review
// files and their verification results must never enter a web response.
export const PRESALE_EVIDENCE = Object.freeze({
  reviews: Object.freeze(['legal', 'security', 'economics', 'platform']),
  eligibility: Object.freeze(['eligibility']),
  contract: Object.freeze(['contract']),
  terms: Object.freeze(['terms', 'customerRights']),
  settlement: Object.freeze(['settlement'])
});

export const PRESALE_STATUS = Object.freeze({
  version: 1,
  status: 'closed',
  purchasesEnabled: false,
  checks: Object.freeze(Object.keys(PRESALE_EVIDENCE).map(
    id => Object.freeze({ id, status: 'pending' })
  ))
});
