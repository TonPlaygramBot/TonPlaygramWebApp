// Same ledger item wire shape as the shared Storefront, including its JSON
// string array. Call with the server-priced catalog result, never request data.
export function makeTiranaWalletStoreReceipt({transactionId,date,priceTPG,type,optionId,syntheticReserve=false}){
 return {
  transactionId,amount:-priceTPG,type:'storefront',token:'TPG',status:'delivered',date,
  detail:syntheticReserve?'Tirana Streets Store purchase (synthetic reserve test)':'Tirana Streets Store purchase',
  // Do not set a game activity field: Wallet classifies a row with game as a
  // match transaction, and Store transactions do not belong in game feeds.
  items:[JSON.stringify({slug:'tiranastreets',type,optionId,price:priceTPG})]
 };
}
