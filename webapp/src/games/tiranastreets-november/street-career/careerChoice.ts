import {careerCharacter, type CareerCharacter} from './careerCast';

// Only the public role ID follows a player back to the lobby or out of
// a city club. A personal head remains private to the profile loader.
function tabKey() {
  const owner = localStorage.getItem('accountId');
  return 'tirana27:career:return-character:' + (owner ? 'account:' + owner : 'guest');
}

export function lastCareerChoice() {
  try { return careerCharacter(sessionStorage.getItem(tabKey())); }
  catch { return undefined; }
}

export function rememberCareerChoice(character?:CareerCharacter) {
  try {
    if (character) sessionStorage.setItem(tabKey(),character.id);
    else sessionStorage.removeItem(tabKey());
  } catch { /* Private browsing can still use the explicit lobby link. */ }
}
