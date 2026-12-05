/** Server-safe part of the intro module (the layout imports this; the hook lives in intro.ts). */

/** sessionStorage: the home page's intro disc was dismissed in this browser session. */
export const INTRO_KEY = "ertegi-intro";

/**
 * Runs in <head> before paint: `<html data-intro="show">` on the first visit of the session, else "seen".
 * CSS hides the hero text / shows the disc from it, so neither flashes before hydration.
 * Blocked storage counts as seen: no disc that would come back on every visit. Never throws.
 */
export const INTRO_INIT_SCRIPT = `(function(){var s="seen";try{if(!sessionStorage.getItem("${INTRO_KEY}"))s="show"}catch(e){}document.documentElement.dataset.intro=s})();`;
