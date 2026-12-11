/**
 * Where the Kashif API lives — the only variable the PWA reads.
 *
 * Variable name:  window.WALLET_API_BASE
 * Value:          the deployed worker origin, no trailing slash, e.g.
 *                 https://kashif.<workers-subdomain>.workers.dev
 *
 * Leave it empty only when the API is served from the same origin
 * (a Pages Function proxy); otherwise the app shows "set the API URL in config.js".
 * Set it after the worker deploy, then redeploy the site.
 */
window.WALLET_API_BASE = "https://kashif.amr-hamdy-ah93.workers.dev";
