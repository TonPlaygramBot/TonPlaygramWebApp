export const TIRANA_SANDBOX_CHECKOUT_PATH='/api/store/tirana-streets/checkout';

/** Expose the real signed router through the normal server only in test mode.
 * The lazy router has its own mandatory loopback + test database guard.
 * There is intentionally no production configuration for this mount. */
export function mountTiranaSandboxCheckout(app, {
 env=process.env,
 loadRouter=()=>import('../routes/tiranaStore.js')
}={}) {
 if (env.NODE_ENV!=='test'||env.TIRANA_TPG_SANDBOX_ENABLED!=='true') return false;
 let routerPromise;
 app.use(TIRANA_SANDBOX_CHECKOUT_PATH,(req,res,next)=>{
  routerPromise??=loadRouter().then(module=>{
   if (typeof module.default!=='function') throw new Error('Invalid Tirana sandbox router');
   return module.default;
  }).catch(error=>{routerPromise=undefined;throw error;});
  return routerPromise.then(router=>router(req,res,next)).catch(next);
 });
 return true;
}
