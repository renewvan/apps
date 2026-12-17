/**
 * Whether this page is the kiosk: the only client served at `http://localhost` (hub
 * `plugins/kiosk`), as everyone else comes through Caddy.
 * shortcut: `vp dev` is localhost too, so open it at 127.0.0.1 to see what other clients see.
 */
export const isKiosk = typeof location !== 'undefined' && location.hostname === 'localhost'
