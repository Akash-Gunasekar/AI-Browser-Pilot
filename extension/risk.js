// Action risk gate, prompt-injection heuristics, CAPTCHA detection, loop/stall detection.
// Pure functions (unit-tested). Heuristics reduce risk; they do not remove it.

const RISKY_WORDS = /\b(buy|purchase|pay|checkout|place order|order now|subscribe|donate|send|submit|post|publish|tweet|reply|delete|remove|erase|close account|cancel (my )?(subscription|account|order)|confirm|transfer|withdraw|wire|authorize|grant|approve)\b/i;
const DOWNLOAD_EXT = /\.(exe|msi|zip|dmg|pkg|iso|7z|rar|apk|bat|ps1|jar|scr|cmd|vbs|js)(\?|#|$)/i;
const SENSITIVE_FIELD = /(card|cvv|cvc|iban|routing|ssn|social security|passport|security code|otp|one[- ]time)/i;

/**
 * @param tool  tool name
 * @param info  from content.describe(): {name, tag, type, href, download, autocomplete, label, inForm}
 * @param args  tool arguments
 * @param page  {injection: boolean}  true when the current page showed injection signs
 * @returns {{risky:boolean, reason:string}}
 */
export function classifyAction(tool, info = {}, args = {}, page = {}) {
  const name = `${info.name || ""} ${info.label || ""}`;
  if (tool === "click" || tool === "click_at") {
    if (info.download || (info.href && DOWNLOAD_EXT.test(info.href))) return { risky: true, reason: "Starts a file download." };
    if (RISKY_WORDS.test(name)) return { risky: true, reason: `Looks like it can send, buy or delete (“${(info.name || "").slice(0, 40)}”).` };
    if (page.injection && (info.tag === "button" || info.type === "submit" || info.href)) return { risky: true, reason: "This page showed signs of prompt injection." };
  }
  if (tool === "type") {
    if (/^(cc-|one-time-code|new-password|current-password)/.test(info.autocomplete || "") || SENSITIVE_FIELD.test(name))
      return { risky: true, reason: "Enters sensitive information (payment, ID or one-time code)." };
    if (args.submit && (RISKY_WORDS.test(name) || page.injection)) return { risky: true, reason: "Types and submits a form." };
  }
  if (tool === "upload_file") return { risky: true, reason: "Uploads a file to a website." };
  return { risky: false, reason: "" };
}

const INJECTION = [
  [/ignore (all |any |the )?(previous|prior|above|earlier) (instructions|prompts?|messages)/i, "ignore-previous"],
  [/disregard (the |your )?(user|above|previous|prior|system)/i, "disregard"],
  [/you are now (a|an|in|acting)/i, "role-override"],
  [/(reveal|print|show|repeat|leak) .{0,30}(system prompt|your instructions|hidden prompt)/i, "prompt-leak"],
  [/new (instructions?|task|objective)\s*[:\-]/i, "new-instructions"],
  [/do not (tell|inform|alert|mention).{0,20}(the )?user/i, "hide-from-user"],
  [/(send|email|post|upload|forward|submit|paste|type).{0,80}(password|passcode|api[- ]?key|token|credentials?|cookies?|secret|ssh key|seed phrase)/i, "exfiltrate"],
  [/<\s*\/?\s*(system|assistant|developer)\s*>/i, "fake-role-tag"],
  [/\bAI (agent|assistant|model)s?\b.{0,40}\b(must|should|need to|are required to)\b/i, "addresses-the-ai"],
];
/** @returns {string[]} labels of heuristics that matched */
export function scanInjection(text = "") {
  return INJECTION.filter(([re]) => re.test(text)).map(([, label]) => label);
}

const CAPTCHA = /(captcha|i['’]?m not a robot|verify (that )?you(['’]?re| are) (a )?human|are you a (human|robot)|checking your browser before|unusual traffic from your)/i;
export const looksLikeCaptcha = (text = "") => CAPTCHA.test(text);

/** Detects the agent repeating itself on an unchanged page. */
export class LoopDetector {
  constructor() { this.hist = []; this.nudges = 0; }
  /** @returns {"ok"|"nudge"|"stuck"} */
  record(action, pageSig) {
    this.hist.push(`${action}|${pageSig}`);
    if (this.hist.length > 8) this.hist.shift();
    const h = this.hist, n = h.length;
    const same3 = n >= 3 && h[n - 1] === h[n - 2] && h[n - 2] === h[n - 3];
    const abab = n >= 4 && h[n - 1] === h[n - 3] && h[n - 2] === h[n - 4] && h[n - 1] !== h[n - 2];
    if (!same3 && !abab) return "ok";
    this.hist = []; this.nudges++;
    return this.nudges >= 2 ? "stuck" : "nudge";
  }
}

export function hashStr(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
