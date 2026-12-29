/** The person's settings in the browser's storage. A browser that refuses it must not stop the game. */
import type { Settings } from '../core/contracts';
import { readSettings, SETTINGS_KEY, writeSettings } from '../core/settings';

export function loadSettings(): Settings {
  try {
    return readSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return readSettings(null);
  }
}

export function storeSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, writeSettings(settings));
  } catch {
    // Refused or full: the settings hold until the page is closed.
  }
}
