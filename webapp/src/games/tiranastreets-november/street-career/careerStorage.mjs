import { STREET_SAVE_KEY } from './campaignCore.mjs';

// A local save selector is never proof of a wallet identity. Grants additionally
// require the matching account ID from the signed inventory response.
export function selectedCareerAccount(storage) {
  try {
    return storage?.getItem('accountId') || undefined;
  } catch {
    return undefined;
  }
}

export function matchesCareerAccount(storage, owner, accountId) {
  return (
    !!owner && owner === accountId && owner === selectedCareerAccount(storage)
  );
}

// Bind once per runtime. Disposing an old session after an account switch
// must flush to the original key. Settings, radio and guest saves stay put.
export function careerStorage(storage, owner) {
  if (!storage || !owner) return storage;
  const key = STREET_SAVE_KEY + ':account:' + owner;
  const migration = STREET_SAVE_KEY + ':legacy-owner';
  let importing = false;
  return {
    getItem(name) {
      if (name !== STREET_SAVE_KEY) return storage.getItem(name);
      const current = storage.getItem(key);
      if (current !== null) return current;
      const previous = storage.getItem(migration);
      if (previous && previous !== owner) return null;
      const legacy = storage.getItem(STREET_SAVE_KEY);
      importing = !!legacy && !previous;
      return legacy;
    },
    setItem(name, value) {
      if (name !== STREET_SAVE_KEY) return storage.setItem(name, value);
      // Only the first signed profile inherits pre-wallet progress. Leave
      // the guest copy intact, including when a scoped write runs out of space.
      if (importing) {
        const previous = storage.getItem(migration);
        if (previous && previous !== owner)
          throw Error('Career progress belongs to another account.');
        storage.setItem(migration, owner);
        importing = false;
      }
      storage.setItem(key, value);
    }
  };
}
