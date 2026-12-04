/** Server-safe part of the theme module (the layout imports this; hooks live in theme.ts). */
export const THEME_KEY = "ertegi-theme";

/** Runs in <head> before paint: applies the saved theme (default day), never throws. */
export const THEME_INIT_SCRIPT = `(function(){var t="day";try{if(localStorage.getItem("${THEME_KEY}")==="night")t="night"}catch(e){}document.documentElement.dataset.theme=t})();`;
