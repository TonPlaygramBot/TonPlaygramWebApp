const key = (account) => 'tpg.gameTool.v1.' + account;
export function selectedGear(account) {
  try {
    return account ? localStorage.getItem(key(account)) : null;
  } catch {
    return null;
  }
}

export function equipGear(account, id) {
  if (!account) return false;
  try {
    if (id) localStorage.setItem(key(account), id);
    else localStorage.removeItem(key(account));
  } catch {
    return false;
  }
  window.dispatchEvent(new CustomEvent('tpg:gear', { detail: { accountId: account } }));
  return true;
}
