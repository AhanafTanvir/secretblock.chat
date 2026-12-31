export type FilterResult = { ok: true } | { ok: false; reason: 'BLOCKED_LINK' | 'PROFANITY' };

/** Invisible characters used to split words or URLs past a filter. */
const INVISIBLE = /[\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u2064\uFEFF]/g;

/** Shorteners, chat-app invites and other hosts that are nearly always spam here. */
const BLOCKED_HOSTS = [
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'v.gd', 'ow.ly', 'buff.ly',
  'cutt.ly', 'shorturl.at', 'rb.gy', 'rebrand.ly', 't.ly', 'tiny.cc', 'adf.ly',
  'shorte.st', 'ouo.io', 'linktr.ee', 't.me', 'telegram.me', 'wa.me',
  'chat.whatsapp.com', 'discord.gg', 'grabify.link', 'iplogger.org', 'iplogger.com',
  'onlyfans.com',
];

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LINK_PATTERNS: RegExp[] = [
  new RegExp(`(?<![\\w.-])(?:[\\w-]+\\.)*(?:${BLOCKED_HOSTS.map(escapeRegExp).join('|')})(?![\\w-]|\\.\\w)`),
  // Throwaway TLDs heavily used by spam campaigns
  /(?<![\w@])(?:[a-z0-9-]+\.)+(?:tk|ml|ga|cf|gq|xyz|top|click|icu|cyou|buzz|loan|rest|monster|quest|sbs|cfd|zip|mov)(?![\w-]|\.\w)/,
  // Raw IP address URLs
  /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/,
  // Punycode look-alike domains
  /(?<![\w-])(?:[a-z0-9-]+\.)*xn--[a-z0-9-]+\./,
  // Credentials in the URL: https://facebook.com@evil.example
  /https?:\/\/[^\s/?#]*@/,
  // Dangerous schemes
  /(?:javascript|vbscript):\S|data:text\/html/,
  // Phishing wording in a link that is not a plain site address
  /https?:\/\/\S*(?:free-?(?:gift|money|nitro|robux|recharge)|claim-?(?:prize|reward|bonus)|verify-?(?:account|login|bkash|nagad)|(?:bkash|nagad)-?(?:offer|bonus|login|gift))/,
];

const PROFANITY_PATTERNS: RegExp[] = [
  // English
  /^(?:mother)?f+u+c+k+(?:s|ed|er|ers|ing|in|off|face|boy)?$/,
  /^(?:bull)?s+h+i+t+(?:s|ty|head|ting)?$/,
  /^b+i+t+c+h+(?:es|y|ing)?$/,
  /^ass+h+o+l+e+s?$/,
  /^c+u+n+t+s?$/,
  /^d+i+c+k+(?:s|head|heads|pic|pics)?$/,
  /^cock(?:s|sucker|suckers)?$/,
  /^puss(?:y|ies)$/,
  /^wh+o+r+e+s?$/,
  /^slut+(?:s|ty)?$/,
  /^bastards?$/,
  /^nigg(?:a|as|er|ers)$/,
  /^fag(?:s|got|gots)?$/,
  /^rap(?:e|ed|ist|ists)$/,
  // Banglish
  /^(?:boka|bok)?ch(?:o|u)d(?:a|i|e|na|ani|anir|ar|bo|te)?$/,
  /^m(?:a|e)da?r(?:e|i)?ch(?:o|u)d(?:e|er)?$/,
  /^(?:bain|bhain|behen|ban|bon)ch(?:o|u)d(?:e|er)?$/,
  /^kh?an(?:k|g)i(?:r|rpola)?$/,
  /^mag(?:i|ir|ee)$/,
  /^bes(?:s)?h(?:y)?a$/,
  /^(?:shu|su)(?:o|w)?r(?:er)?bac+h+a$/,
  /^kut+a?rbac+h+a$/,
  // Bangla script
  /^(?:বোকা|মাদার|বাইন|বান)?(?:চোদ|চুদ)/,
  /^(?:খানকি|খানকির|মাগি|মাগী|মাগির|বেশ্যা)$/,
];

const LEET: Record<string, string> = {
  '@': 'a', '4': 'a', $: 's', '5': 's', '0': 'o', '1': 'i', '!': 'i', '3': 'e', '7': 't',
};

function normalize(text: string): string {
  return text.normalize('NFKC').replace(INVISIBLE, '').toLowerCase();
}

function hasBlockedLink(text: string): boolean {
  // Undo common ways of disguising a link: hxxp://, "bit[.]ly", "bit (dot) ly"
  const undisguised = text
    .replace(/\bhxxp/g, 'http')
    .replace(/\s*[[({]\s*(?:\.|dot)\s*[\])}]\s*/g, '.')
    .replace(/\s+dot\s+/g, '.');
  // "bit . ly": collapsed only for the known-host check, so prose is unaffected
  const collapsed = undisguised.replace(/\s+\.\s*/g, '.');
  return LINK_PATTERNS.some((p) => p.test(undisguised)) || LINK_PATTERNS[0]!.test(collapsed);
}

function tokenize(text: string): string[] {
  // \p{M} keeps Bangla vowel signs attached to their letters
  return text.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

function candidateWords(tokens: string[]): string[] {
  const words = [...tokens];
  // Two-word insults: "kuttar baccha", "mother fucker"
  for (let i = 0; i + 1 < tokens.length; i++) {
    if (/^bac+h+a$/.test(tokens[i + 1]!)) words.push(tokens[i]! + tokens[i + 1]!);
  }
  // Letters spaced out: "f u c k"
  let run = '';
  for (const token of [...tokens, '--']) {
    if (token.length === 1) {
      run += token;
    } else {
      if (run.length >= 3) words.push(run);
      run = '';
    }
  }
  return words;
}

function hasProfanity(text: string): boolean {
  // Check the plain text and a de-leeted copy: "fuck!" must not become "fucki"
  const deLeeted = text.replace(/[@4$501!37]/g, (char) => LEET[char] ?? char);
  const words = new Set([
    ...candidateWords(tokenize(text)),
    ...candidateWords(tokenize(deLeeted)),
  ]);
  for (const word of words) {
    if (PROFANITY_PATTERNS.some((pattern) => pattern.test(word))) return true;
  }
  return false;
}

export function checkContent(rawText: string): FilterResult {
  const text = normalize(rawText);
  if (hasBlockedLink(text)) return { ok: false, reason: 'BLOCKED_LINK' };
  if (hasProfanity(text)) return { ok: false, reason: 'PROFANITY' };
  return { ok: true };
}
