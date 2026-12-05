/** Server-safe part of the theme module (the layout imports this; hooks live in theme.ts). */
export const THEME_KEY = "ertegi-theme";

/** Runs in <head> before paint: applies the saved theme (default day), never throws. */
export const THEME_INIT_SCRIPT = `(function(){var t="day";try{if(localStorage.getItem("${THEME_KEY}")==="night")t="night"}catch(e){}document.documentElement.dataset.theme=t})();`;

/**
 * Runs in <head> right after the theme script: on the home page, preloads the poster of the theme just
 * applied. The poster <img>s are lazy (the other theme's one must not download), so without this the
 * largest image of the page would only start loading after layout. Never throws.
 */
export const HOME_POSTER_PRELOAD_SCRIPT = `(function(){try{if(location.pathname!=="/")return;var l=document.createElement("link");l.rel="preload";l.as="image";l.href=document.documentElement.dataset.theme==="night"?"/dala/tun.jpg":"/dala/kunduz.jpg";l.setAttribute("fetchpriority","high");document.head.appendChild(l)}catch(e){}})();`;
