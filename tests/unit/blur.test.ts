import { chromium } from 'playwright';
import { describe, expect, it } from 'vitest';
import { blurKinds, blurScript, blurStrength, blurTexts, namesFrom, patternsIn } from '../../src/blur';
import { checkTimes, inTitle, isBlank } from '../../src/check';
import { runQa } from '../../src/ai';

describe('blur patterns', () => {
  it('find contact details and account numbers', () => {
    expect(patternsIn('Bisi Ogunleye · 08142257790')).toEqual(['phone', 'account']);
    expect(patternsIn('call +234 803 123 4567')).toEqual(['phone']);
    expect(patternsIn('+44 20 7946 0958')).toEqual(['phone']);
    expect(patternsIn('demo-1795266527567@demo.smartstore.local')).toContain('email');
    expect(patternsIn('Account 0123456789')).toEqual(['account']);
    expect(patternsIn('Card 4111 1111 1111 1111')).toEqual(['account']);
  });

  it('leave order numbers, dates, prices and amounts alone', () => {
    for (const t of ['ORD-20261121-0005', '11/21/2026', '₦199,800', '₦42,000', '6 Total Orders', 'SAVE10', 'Used 0 times', '2026-11-21 14:05']) {
      expect(patternsIn(t), t).toEqual([]);
    }
  });

  it('texts are trimmed, distinct and of a useful length', () => {
    expect(blurTexts(['  Amaka  Nwosu ', 'Amaka Nwosu', 'ab', 7, ''])).toEqual(['Amaka Nwosu']);
    expect(blurScript({})).toBeNull();
    expect(blurScript({ texts: ['x'] })).toBeNull();
    expect(blurScript({ patterns: true })).toContain('data-trace-blur');
  });

  it('kinds and strength can be tuned; strength stays within 2–24', () => {
    expect(blurKinds(true)).toEqual(['email', 'phone', 'account']);
    expect(blurKinds(['phone', 'nope' as never])).toEqual(['phone']);
    expect(blurKinds(false)).toEqual([]);
    expect(blurScript({ patterns: [] })).toBeNull();
    const s = blurScript({ patterns: ['email'], strength: 14 })!;
    expect(s).toContain('"strength":14');
    expect(s).toContain('"email"');
    expect(s).not.toContain('"phone"');
    expect([blurStrength(1), blurStrength(40), blurStrength('x'), blurStrength(5.6)]).toEqual([2, 24, 8, 6]);
  });
});

describe('blur in the page', () => {
  it('marks names and contact details as they show, rows added later too, and nothing else', async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext();
      await context.addInitScript({ content: blurScript({ texts: ['Amaka Nwosu'], patterns: true, strength: 12 })! });
      const page = await context.newPage();
      const html = `<!doctype html><h1>Adaeze's Closet</h1><ul id="l"><li><b>Amaka Nwosu</b> <span>ORD-20261121-0005</span></li></ul>
        <p>₦42,000</p><input id="phone" value="08031186624"><input id="note" value="Gift wrap">`;
      await page.route('http://app.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
      await page.goto('http://app.test/orders');
      await page.evaluate(() => {
        const li = document.createElement('li');
        li.innerHTML = '<b>Chioma Eze</b> <i>chioma@example.com</i>';
        document.getElementById('l')!.append(li);
      });
      await page.waitForTimeout(50);
      const marked = await page.evaluate(() => Array.from(document.querySelectorAll("[data-trace-blur]")).map((e) => e.textContent || (e as HTMLInputElement).value));
      expect(marked.sort()).toEqual(['08031186624', 'Amaka Nwosu', 'chioma@example.com']);
      const filter = await page.evaluate(() => getComputedStyle(document.querySelector('[data-trace-blur]')!).filter);
      expect(filter).toBe('blur(12px)');
    } finally {
      await browser.close();
    }
  }, 30_000);
});

describe('names', () => {
  it('are read out of texts that list several, and nothing that isn\'t a name', () => {
    expect(namesFrom(['Bisi Ogunleye, Amaka Nwosu', 'Adaeze Okafor / Hi Adaeze', 'Chioma Eze · 27 Dec'])).toEqual(['Bisi Ogunleye', 'Amaka Nwosu', 'Adaeze Okafor', 'Adaeze', 'Chioma Eze']);
    expect(namesFrom(['12 Allen Avenue', 'bisi@example.com', '0803 118 6624'])).toEqual([]);
  });

  it('learnt from the app\'s own data are blurred as they first show; the shop, products and labels stay readable', async () => {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext();
      await context.addInitScript({ content: blurScript({ names: true, patterns: true })! });
      const page = await context.newPage();
      const json: Record<string, unknown> = {
        '/api/me': { data: { firstName: 'Adaeze', lastName: 'Okafor', store_name: "Adaeze's Closet" } },
        '/api/orders': { data: [{ id: 1, buyer_name: 'Bisi Ogunleye', items: [{ name: 'Grace Dress' }] }, { id: 2, buyer_name: 'Grace Eze', items: [{ name: 'Gift Box' }] }] },
        '/api/sites/12/customers': { data: { items: [{ name: 'Gift Nwosu' }] } },
        '/api/reviews': { data: [{ reviewer_name: 'Ngozi Obi', text: 'Lovely' }] },
      };
      await page.route('http://app.test/**', (r) => {
        const j = json[new URL(r.request().url()).pathname];
        return j ? r.fulfill({ json: j }) : r.fulfill({ contentType: 'text/html', body: `<!doctype html><script>localStorage.setItem('s', JSON.stringify({ auth: JSON.stringify({ user: { name: 'Tunde Bello' } }) }))</script><main></main>` });
      });
      await page.goto('http://app.test/');
      await page.reload();
      const marked = await page.evaluate(async () => {
        const main = document.querySelector('main')!;
        const add = (...parts: string[]) => { const p = document.createElement('p'); parts.forEach((x) => p.append(document.createTextNode(x))); main.append(p); };
        await (await fetch('/api/me')).json();
        JSON.parse(await (await fetch('/api/orders')).text());
        await (await fetch('/api/sites/12/customers')).json();
        await new Promise<void>((ok) => { const x = new XMLHttpRequest(); x.open('GET', '/api/reviews'); x.onreadystatechange = () => { if (x.readyState === 4) { add('Ngozi O.'); ok(); } }; x.send(); });
        add('Hi ', 'Adaeze'); add('Hi Adaeze'); add('ADAEZE OKAFOR'); add('Bisi Ogunleye · 27 Dec'); add('Tunde Bello'); add('Gift Nwosu');
        add("Adaeze's Closet"); add('Grace Dress'); add('Gift Box'); add('Recent orders'); add('Lovely');
        await new Promise((ok) => { setTimeout(ok, 50); });
        return Array.from(main.children).map((e) => [e.textContent, e.hasAttribute('data-trace-blur')]);
      });
      expect(marked).toEqual([
        ['Ngozi O.', true], ['Hi Adaeze', true], ['Hi Adaeze', true], ['ADAEZE OKAFOR', true], ['Bisi Ogunleye · 27 Dec', true], ['Tunde Bello', true], ['Gift Nwosu', true],
        ["Adaeze's Closet", false], ['Grace Dress', false], ['Gift Box', false], ['Recent orders', false], ['Lovely', false],
      ]);
    } finally {
      await browser.close();
    }
  }, 30_000);
});

describe('the check', () => {
  it('the title card changing to the page isn\'t a blank screen; white later is', () => {
    expect([inTitle(1.43, 1500), inTitle(1.6, 1500), inTitle(2.1, 1500), inTitle(0.2)]).toEqual([true, true, false, false]);
  });

  it('frames are spread through the video; one-colour frames are blank', () => {
    expect(checkTimes(10, 4)).toEqual([1.25, 3.75, 6.25, 8.75]);
    expect(isBlank(new Uint8Array(576).fill(255))).toBe(true);
    expect(isBlank(Uint8Array.from({ length: 576 }, (_, i) => (i % 7) * 30))).toBe(false);
  });

  it('personal data comes back with the text seen; other kinds carry none', async () => {
    const png = new Uint8Array([0x89, 0x50]);
    const ai = async () => ({ flags: [
      { frame: 1, kind: 'personal-data', note: 'a name', text: '  Bisi  Ogunleye ' },
      { frame: 2, kind: 'line-mismatch', note: 'says Save; shows the list', text: 'ignored' },
    ] });
    const flags = await runQa(ai as never, [{ at: 0, label: 'a', png }, { at: 1000, label: 'b', png }], { steps: [] });
    expect(flags).toEqual([
      { at: 0, kind: 'personal-data', note: 'a name', text: 'Bisi Ogunleye' },
      { at: 1000, kind: 'line-mismatch', note: 'says Save; shows the list' },
    ]);
  });
});
