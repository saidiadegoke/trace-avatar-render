/**
 * Auto-blur (websites/docs/TRACE_AVATAR_STUDIO_V3.md §3): personal data is blurred in the page before frames are
 * taken, so no unblurred frame exists. Code finds contact details and account numbers by pattern; exact texts (names,
 * addresses an AI picked from the page) are blurred wherever they show. The page is watched, so rows that load later
 * are blurred as they appear.
 */

export interface BlurSpec {
  /** Exact texts to blur wherever an element's own text holds one (names, addresses). */
  texts?: string[];
  /** Blur e-mails, phone numbers and long account-like numbers: true for all of them, or a list of the kinds. */
  patterns?: boolean | BlurKind[];
  /**
   * Blur people's names, learnt from the app's own data as it loads (its JSON answers, embedded JSON and saved
   * session): values called first_name, buyer_name, reviewer.name … No AI, and nothing is sent anywhere.
   */
  names?: boolean;
  /** How strongly, in pixels of blur: 2 (light) to 24 (strong). Default 8. */
  strength?: number;
}

export type BlurKind = 'email' | 'phone' | 'account';
export const BLUR_KINDS: BlurKind[] = ['email', 'phone', 'account'];
export const BLUR_STRENGTH = { min: 2, max: 24, default: 8 };

/** The strength used: a number clamped to 2–24, else the default 8. */
export function blurStrength(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(BLUR_STRENGTH.max, Math.max(BLUR_STRENGTH.min, Math.round(n))) : BLUR_STRENGTH.default;
}

/** The pattern kinds a spec turns on. */
export function blurKinds(patterns: BlurSpec['patterns']): BlurKind[] {
  if (patterns === true) return [...BLUR_KINDS];
  return Array.isArray(patterns) ? BLUR_KINDS.filter((k) => patterns.includes(k)) : [];
}

/**
 * The patterns, as sources (they also run in the page). Phone numbers: Nigerian forms (080…, +234 80…) and any
 * number written with a leading +. Account-like: 10–19 digits in a row, or a card's groups of four. Order numbers,
 * dates and prices don't match: they're shorter runs, or broken by other characters.
 */
export const BLUR_PATTERNS: Record<BlurKind, string> = {
  email: String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`,
  phone: String.raw`(?:\+234[\s-]?|\b0)[789][01]\d(?:[\s-]?\d){7}\b|\+\d{1,3}[\s-]?\d(?:[\s-]?\d){6,12}\b`,
  account: String.raw`\b\d{10,19}\b|\b\d{4}(?:[\s-]\d{4}){2,4}\b`,
};

/** Which kinds of personal data a text holds, by pattern. */
export function patternsIn(text: string): Array<keyof typeof BLUR_PATTERNS> {
  return (Object.keys(BLUR_PATTERNS) as Array<keyof typeof BLUR_PATTERNS>).filter((k) => new RegExp(BLUR_PATTERNS[k]).test(text));
}

/** The texts kept: trimmed, 3–120 characters, distinct, at most 300. */
export function blurTexts(texts: unknown): string[] {
  if (!Array.isArray(texts)) return [];
  return [...new Set(texts.filter((t): t is string => typeof t === 'string').map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t.length >= 3 && t.length <= 120))].slice(0, 300);
}

/** Greetings before a first name ("Hi Adaeze"). */
const GREETINGS = 'hi|hello|hey|welcome|welcome back|good morning|good afternoon|good evening';

/** The people's names in texts a check read, which may list several ("Bisi Ogunleye, Amaka Nwosu", "Ada Obi / Hi Ada"). */
export function namesFrom(texts: readonly string[]): string[] {
  const NAME = /^\p{Lu}[\p{L}\p{M}'’-]+(?:\s+\p{Lu}[\p{L}\p{M}'’.-]*){0,3}$/u;
  const hello = new RegExp(`^(?:${GREETINGS})\\s*,?\\s+`, 'i');
  const out = new Set<string>();
  for (const t of texts) for (const part of t.split(/\s*(?:[,;/|·•&\n]|\band\b)\s*/)) {
    const name = part.trim().replace(/[.!?]+$/, '').replace(hello, '').trim();
    if (name.length >= 3 && NAME.test(name)) out.add(name);
  }
  return [...out];
}

/** Runs in the page (serialised with its spec): marks what to blur with [data-trace-blur], and keeps watching. */
export function blurInPage(spec: { texts: string[]; patterns: Record<string, string> | null; strength: number; names?: string[]; learn?: boolean; greetings?: string }) {
  if ((window as unknown as { __taBlur?: boolean }).__taBlur) return;
  (window as unknown as { __taBlur?: boolean }).__taBlur = true;
  const res = spec.patterns ? Object.values(spec.patterns).map((p) => new RegExp(p)) : [];
  const texts = spec.texts;
  // People's names: whole ("bisi ogunleye", and "bisi o" for "Bisi O."), and one word of one ("adaeze"), which counts
  // only alone or after a greeting, so a shop called Adaeze's Closet or a Grace Dress stays readable.
  const whole = new Set<string>();
  const single = new Set<string>();
  const greeting = new Set((spec.greetings ?? '').split('|').flatMap((g) => g.split(' ')).filter(Boolean));
  const wordsOf = (t: string) => t.toLowerCase().match(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu) ?? [];
  const learnName = (name: string) => {
    const w = wordsOf(name);
    if (!w.length || w.length > 5 || whole.size > 4000) return false;
    const before = whole.size + single.size;
    if (w.length > 1) { whole.add(w.join(' ')); whole.add(`${w[0]} ${w[w.length - 1][0]}`); }
    for (const x of w) if (x.length >= 3 && !greeting.has(x)) single.add(x);
    return whole.size + single.size > before;
  };
  const named = (t: string) => {
    if (!single.size || t.length > 2000) return false;
    const w = wordsOf(t);
    for (let i = 0; i < w.length; i += 1) {
      if (!single.has(w[i])) continue;
      for (let n = 2; n <= 5 && i + n <= w.length; n += 1) if (whole.has(w.slice(i, i + n).join(' '))) return true;
      if (i > 0 && greeting.has(w[i - 1])) return true;
    }
    return w.length === 1 && single.has(w[0]) && !/\d/.test(t);
  };
  for (const n of spec.names ?? []) learnName(n);
  const personal = (t: string) => !!t && (res.some((r) => r.test(t)) || texts.some((x) => t.includes(x)) || named(t));
  const mark = (el: Element | null) => { if (el && !el.hasAttribute('data-trace-blur')) el.setAttribute('data-trace-blur', ''); };
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
  const visit = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE) {
      if (personal(root.textContent ?? '')) mark(root.parentElement);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || SKIP.has((root as Element).tagName)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n: Node | null = root; n; n = walker.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) { if (personal(n.textContent ?? '')) mark(n.parentElement); continue; }
      const el = n as Element;
      // A field's value (a pre-filled phone or e-mail), and labels kept in attributes.
      if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && personal((el as HTMLInputElement).value)) mark(el);
      else if (personal(el.getAttribute('title') ?? '') || personal(el.getAttribute('aria-label') ?? '')) mark(el);
    }
  };
  if (spec.learn) {
    const PERSON = /^(user|customer|buyer|reviewer|author|owner|member|seller|merchant|contact|recipient|sender|assignee|staff|employee|profile|person|people|client|guest|patient|student|teacher|tenant|agent|driver|participant|attendee|subscriber|payer|payee|beneficiary)s?$/;
    const NAME_KEY = /^(first|last|middle|full|sur|given|family|display|legal|user|customer|buyer|reviewer|author|owner|member|seller|contact|recipient|sender|account|accountholder|cardholder|beneficiary|payer|staff|employee|client|guest)name$|^(accountholder|cardholder|surname)$/;
    const BUSINESS = /^(store|shop|site|business|company|brand|organi[sz]ation|org|product|merchant|app)name$/;
    const flat = (k: string) => k.replace(/[^a-z]/gi, '').toLowerCase();
    const WRAPS = /^(data|items|results|rows|records|list|edges|nodes?|content|payload|docs)$/;
    // Every name in some JSON, by what its fields are called; `about` says whose record it is ("customers").
    const collect = (v: unknown, about: string, found: Set<string>, firms: Set<string>, depth: number): void => {
      if (depth > 12 || v === null || v === undefined || found.size > 1000) return;
      if (typeof v === 'string') {
        // Saved state is often JSON kept as text inside JSON.
        if (/^\s*[[{]/.test(v) && v.length < 2_000_000) { try { collect(JSON.parse(v), about, found, firms, depth + 1); } catch { /* not JSON */ } }
        return;
      }
      if (typeof v !== 'object') return;
      if (Array.isArray(v)) { for (const x of v.slice(0, 500)) if (x && typeof x === 'object') collect(x, about, found, firms, depth + 1); return; }
      const o = v as Record<string, unknown>;
      let first = ''; let last = '';
      for (const [key, x] of Object.entries(o)) {
        const k = flat(key);
        if (typeof x === 'string' && x.length >= 2 && x.length <= 80 && !/[@\d]|:\/\//.test(x) && !/^\s*[[{]/.test(x)) {
          if (BUSINESS.test(k)) firms.add(x.trim());
          else if (NAME_KEY.test(k) || (k === 'name' && PERSON.test(about))) found.add(x.trim());
          if (k === 'firstname' || k === 'givenname') first = x.trim();
          if (k === 'lastname' || k === 'familyname' || k === 'surname') last = x.trim();
        } else collect(x, WRAPS.test(k) || /^\d*$/.test(k) ? about : k, found, firms, depth + 1);
      }
      if (first && last) { found.add(`${first} ${last}`); found.add(`${last} ${first}`); }
    };
    const learn = (v: unknown, from = '') => {
      try {
        // What an address lists: /sites/12/customers?page=1 → customers.
        const about = from ? new URL(from, location.href).pathname.split('/').map(flat).filter((x) => x.length > 2).pop() ?? '' : '';
        const found = new Set<string>(); const firms = new Set<string>();
        collect(v, about, found, firms, 0);
        let more = false;
        for (const n of found) if (!firms.has(n) && learnName(n)) more = true;
        if (more && document.body) visit(document.body);
      } catch { /* the page goes on as it would */ }
    };
    const learnText = (t: string, from: string) => { if (t.length < 2_000_000 && /^\s*[[{]/.test(t)) { try { learn(JSON.parse(t), from); } catch { /* not JSON */ } } };
    // Learnt before the app gets the answer, so a name is known before it shows.
    const { json, text } = Response.prototype;
    Response.prototype.json = function (this: Response) { return json.call(this).then((v: unknown) => { learn(v, this.url); return v; }); };
    Response.prototype.text = function (this: Response) { return text.call(this).then((t: string) => { learnText(t, this.url); return t; }); };
    const { send } = XMLHttpRequest.prototype;
    XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, ...a: Parameters<typeof send>) {
      let done = false;
      const read = () => {
        if (this.readyState !== 4 || done) return;
        done = true;
        try {
          if (this.responseType === 'json') learn(this.response, this.responseURL);
          else if (this.responseType === '' || this.responseType === 'text') learnText(this.responseText, this.responseURL);
        } catch { /* the page goes on as it would */ }
      };
      // First in line where it can be: some apps read the answer at readystatechange.
      const own = this.onreadystatechange;
      if (own) this.onreadystatechange = function (e) { read(); return own.call(this, e); };
      this.addEventListener('readystatechange', read);
      return send.apply(this, a);
    };
    const saved = () => {
      for (const box of ['localStorage', 'sessionStorage'] as const) {
        try { const s = window[box]; for (let i = 0; i < s.length; i += 1) learnText(s.getItem(s.key(i)!) ?? '', ''); } catch { /* no storage here */ }
      }
    };
    saved();
    // Data written into the page itself (Next's __NEXT_DATA__ and the like).
    document.addEventListener('DOMContentLoaded', () => { saved(); document.querySelectorAll('script[type="application/json"]').forEach((s) => learnText(s.textContent ?? '', '')); });
  }
  const start = () => {
    const style = document.createElement('style');
    style.setAttribute('data-trace-blur-style', '');
    // Doubled for weight over capture's own [data-trace-blur] rule, so the strength set here wins.
    style.textContent = `[data-trace-blur][data-trace-blur]{filter:blur(${spec.strength}px)!important}`;
    (document.head || document.documentElement).append(style);
    if (document.body) visit(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') visit(m.target);
        else m.addedNodes.forEach((n) => visit(n));
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    // Typed values: a field is re-checked as it changes.
    document.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t && personal(t.value)) mark(t); }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}

/** The init script for a spec, or null when there's nothing to blur. */
export function blurScript(spec: BlurSpec | undefined): string | null {
  const texts = blurTexts(spec?.texts);
  const kinds = blurKinds(spec?.patterns);
  if (!texts.length && !kinds.length && !spec?.names) return null;
  const patterns = kinds.length ? Object.fromEntries(kinds.map((k) => [k, BLUR_PATTERNS[k]])) : null;
  return `(${blurInPage.toString()})(${JSON.stringify({ texts, patterns, strength: blurStrength(spec?.strength), names: namesFrom(texts), learn: spec?.names === true, greetings: GREETINGS })});`;
}
