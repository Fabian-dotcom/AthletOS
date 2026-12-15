/**
 * Zentrale App-Version.
 *
 * REGEL: Mit jedem Patch `patch` um 1 erhöhen (semantisch: major.minor.patch).
 * Die Version wird in den Einstellungen (Profil) angezeigt.
 * `build` wird von EAS befüllt, falls vorhanden (Native-Builds).
 */
export const APP_VERSION = {
  major: 1,
  minor: 1,
  patch: 0,
  get version() { return `${this.major}.${this.minor}.${this.patch}`; },
  get label() { return `ATHLETIC OS v${this.version}`; },
};
