// Per-site permission policy (pure functions; unit-tested). Decides allow / ask / block for a URL.
// Inputs: user settings (sites.allow/sites.block), "always allowed" hosts, and the org policy from
// chrome.storage.managed (disabled, allowedSites, blockedSites).

// Sensitive categories: always ask each run, never remembered as "always allow".
const SENSITIVE = [
  /(^|\.)(paypal|stripe|wise|venmo|revolut|coinbase|binance|kraken|robinhood|etrade|fidelity|schwab|vanguard)\./,
  /(^|[.-])(bank|banking|creditunion|credit-union|netbanking)([.-]|$)/,
  /(^|\.)(chase|bankofamerica|wellsfargo|citi|hsbc|barclays|lloyds|natwest|santander|capitalone|americanexpress|amex)\./,
  /(^|[.-])(mychart|patientportal|myhealth|health|medical|clinic|pharmacy)([.-]|$)/,
  /(^|\.)(irs\.gov|ssa\.gov|login\.gov|id\.me|gov\.uk|incometax\.gov\.in)$/,
];

export function hostOf(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase() : ""; } catch { return ""; }
}

/** "example.com" matches itself and subdomains; "*.corp.com" matches subdomains (and corp.com). */
export function matchHost(host, pattern) {
  let p = String(pattern).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!p) return false;
  if (p.startsWith("*.")) p = p.slice(2);
  return host === p || host.endsWith("." + p);
}
const any = (host, list = []) => list.some((p) => matchHost(host, p));

export function isSensitive(host) { return SENSITIVE.some((re) => re.test(host)); }

/**
 * @returns {{action:"allow"|"ask"|"block", sensitive:boolean, host:string, reason:string}}
 */
export function siteDecision(url, { settings = {}, managed = {}, always = [] } = {}) {
  const host = hostOf(url);
  if (!host) return { action: "block", sensitive: false, host, reason: "Browser pages and non-web URLs are off-limits." };
  if (managed.disabled) return { action: "block", sensitive: false, host, reason: "Disabled by your organization." };
  if (any(host, managed.blockedSites)) return { action: "block", sensitive: false, host, reason: "Blocked by your organization." };
  if (any(host, settings.sites?.block)) return { action: "block", sensitive: false, host, reason: "On your block list." };

  const orgAllowed = any(host, managed.allowedSites);
  if ((managed.allowedSites?.length || managed.defaultSitePolicy === "block") && !orgAllowed)
    return { action: "block", sensitive: false, host, reason: "Not on your organization's allowed sites." };

  const sensitive = isSensitive(host);
  if (sensitive && !orgAllowed) return { action: "ask", sensitive, host, reason: "Financial, health or identity site: asks every run." };
  if (orgAllowed || any(host, settings.sites?.allow) || any(host, always)) return { action: "allow", sensitive, host, reason: "Allowed." };
  return { action: "ask", sensitive, host, reason: "First visit to this site." };
}
