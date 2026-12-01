export const THEME_STORAGE_KEY = "spotaya-theme";

/**
 * Exact inline blocking script rendered by `<ThemeInitScript />` in `<head>`.
 * Shared across client (`ThemeProvider`) and server (`security.ts`) so the CSP SHA-256 hash matches byte-for-byte.
 */
export const THEME_INIT_SCRIPT_CODE = `(function(){try{var r=document.documentElement;var def=r.dataset.defaultTheme==='light'?'light':'dark';var t=localStorage.getItem('${THEME_STORAGE_KEY}');var d=t?(t==='dark'):(def==='dark');r.classList.toggle('dark',d);r.dataset.theme=d?'dark':'light';}catch(e){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';}})();`;
