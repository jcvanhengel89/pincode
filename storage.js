import {restoreGame} from './game.js';

export const GAME_KEY = 'pincode_pwa_v1';
const SETTINGS_KEY = 'pincode_settings_v1';
const temporary = 'Opslaan lukt niet. Je kunt verder spelen, maar de laatste wijzigingen staan alleen in dit scherm.';
const conflict = 'Een ander tabblad heeft het spel gewijzigd. Deze partij staat alleen in dit scherm.';

export function gameStorage(getStore = () => localStorage) {
  let original = null, warning = '', damaged = false;
  function write(value, confirmed) {
    if (damaged && !confirmed) return false;
    try {
      const storage = getStore();
      if (storage.getItem(GAME_KEY) !== original) {
        warning = conflict;
        return false;
      }
      if (value === null) storage.removeItem(GAME_KEY);
      else storage.setItem(GAME_KEY,value);
      original = value;
      damaged = false;
      warning = '';
      return true;
    } catch {
      warning = temporary;
      return false;
    }
  }
  return {
    get warning() { return warning; },
    get damaged() { return damaged; },
    load() {
      try { original = getStore().getItem(GAME_KEY); }
      catch { warning = temporary; return null; }
      warning = '';
      damaged = false;
      if (original === null) return null;
      try { return restoreGame(JSON.parse(original)); }
      catch {
        damaged = true;
        warning = 'Het opgeslagen spel kan niet worden geopend. Het blijft bewaard tot je een nieuw spel bevestigt.';
        return null;
      }
    },
    save(game,confirmed = false) { return write(JSON.stringify(game),confirmed); },
    clear() { return write(null,false); }
  };
}

export function readSettings(getStore = () => localStorage) {
  let value;
  try { value = JSON.parse(getStore().getItem(SETTINGS_KEY)); } catch {}
  return {
    theme: ['midnight','light','forest','purple'].includes(value?.theme) ? value.theme : 'midnight',
    keepAwake: value?.keepAwake !== false
  };
}

export function writeSettings(getStore = () => localStorage,settings) {
  try {
    getStore().setItem(SETTINGS_KEY,JSON.stringify(settings));
    return true;
  } catch { return false; }
}
