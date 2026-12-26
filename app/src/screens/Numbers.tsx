// The number tool: type any number, price or phone number and see it in Thai, built piece by piece; or turn it round
// and read a Thai price the way it is written on a menu or said at a stall.

import { sp } from '../content/spelling';
import { useMemo, useState } from 'react';
import { thaiDigits, thaiNumber, thaiNumerals, thaiParts, thaiPrice, thaiShort } from '../content/thaiNumbers';
import { Label, Screen, Seg, TopBar } from '../ui/kit';

type Mode = 'number' | 'price' | 'phone';
type Tab = 'say' | 'read';

// the prices a visitor actually meets: street food to a night's stay
const PRICES = [20, 25, 30, 35, 40, 45, 50, 60, 65, 70, 80, 90, 100, 120, 150, 180, 200, 250, 299, 300, 350, 400, 450, 500, 550, 600, 750, 800, 990, 1200, 1500, 1800, 2500];

const fmt = (n: number) => n.toLocaleString('en-GB');

export default function Numbers() {
  const [tab, setTab] = useState<Tab>('say');
  return (
    <Screen top={<TopBar mid="Numbers" parent="/library" />} narrow>
      <div className="page-head" style={{ marginBottom: 16 }}>
        <Label>Any number, any price</Label>
        <h1 className="h-page">Numbers</h1>
      </div>
      <Seg label="Number tool" value={tab} onChange={setTab} options={[{ v: 'say', label: 'Say a number' }, { v: 'read', label: 'Read a price' }]} />
      {tab === 'say' ? <SayIt /> : <ReadIt />}
    </Screen>
  );
}

function SayIt() {
  const [mode, setMode] = useState<Mode>('price');
  const [raw, setRaw] = useState('150');
  const digits = raw.replace(/\D/g, '').slice(0, mode === 'phone' ? 12 : 13);
  const n = digits ? Number(digits) : null;
  const out = useMemo(() => {
    if (n == null) return null;
    if (mode === 'phone') return thaiDigits(digits);
    return mode === 'price' ? thaiPrice(n) : thaiNumber(n);
  }, [n, digits, mode]);
  const parts = mode !== 'phone' && n != null && n > 10 ? thaiParts(n) : [];
  const short = mode !== 'phone' && n != null ? thaiShort(n) : null;

  return (
    <section style={{ marginTop: 16 }}>
      <Seg label="What kind of number" value={mode} onChange={setMode} options={[{ v: 'price', label: 'Price' }, { v: 'number', label: 'Number' }, { v: 'phone', label: 'Phone' }]} />
      <label className="num-input" style={{ marginTop: 12 }}>
        <span className="label">{mode === 'phone' ? 'Digits' : mode === 'price' ? 'Baht' : 'Number'}</span>
        <input inputMode="numeric" value={mode === 'phone' ? raw : digits ? fmt(Number(digits)) : ''} onChange={(e) => setRaw(e.target.value)} placeholder={mode === 'phone' ? '081 234 5678' : '150'} aria-label="Type a number" />
      </label>

      {out && (
        <div className="num-out">
          <div className="thai num-thai" lang="th">{mode === 'phone' || n == null ? out.thai : <Pieces n={n} baht={mode === 'price'} />}</div>
          <div className="num-roman">{out.roman}</div>
          {short && (
            <p className="small" style={{ margin: '10px 0 0' }}>
              Often said without the one: <span className="thai" lang="th">{short.thai}{mode === 'price' ? 'บาท' : ''}</span> {short.roman}{mode === 'price' ? ` ${sp('bàat')}` : ''}.
            </p>
          )}
          {mode === 'phone' && <p className="small" style={{ margin: '10px 0 0' }}>Phone numbers and room numbers are read digit by digit.</p>}
        </div>
      )}

      {parts.length > 1 && (
        <div style={{ marginTop: 18 }}>
          <Label>How it is built</Label>
          <div className="num-parts">
            {parts.map((p, i) => (
              <div key={i} className="num-part">
                <span className="num-part-v">{fmt(p.value)}</span>
                <span className="thai" lang="th">{p.thai}</span>
                <span className="small">{p.roman}</span>
              </div>
            ))}
          </div>
          <p className="small" style={{ marginTop: 10 }}>
            Each place has its word: สิบ ten, ร้อย hundred, พัน thousand, หมื่น ten thousand, แสน hundred thousand, ล้าน million.
            Twenty is ยี่สิบ, and a one at the end after a ten or more is เอ็ด.
          </p>
        </div>
      )}
    </section>
  );
}

/** A number in Thai script, broken only between its place words, so a long price wraps where it reads. */
function Pieces({ n, baht }: { n: number; baht?: boolean }) {
  return <>{thaiParts(n).map((p, i) => <span key={i}>{p.thai}</span>)}{baht && <span>บาท</span>}</>;
}

function pick(not?: number) {
  let p = PRICES[Math.floor(Math.random() * PRICES.length)];
  while (p === not) p = PRICES[Math.floor(Math.random() * PRICES.length)];
  return p;
}

function ReadIt() {
  const [price, setPrice] = useState(() => pick());
  const [guess, setGuess] = useState('');
  const [checked, setChecked] = useState<boolean | null>(null);
  const [showRoman, setShowRoman] = useState(false);
  const [score, setScore] = useState({ right: 0, of: 0 });
  const [written, setWritten] = useState<'words' | 'digits'>('words');
  const t = thaiPrice(price);
  const check = () => {
    const ok = Number(guess.replace(/\D/g, '')) === price;
    setChecked(ok);
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), of: s.of + 1 }));
  };
  const next = () => { setPrice(pick(price)); setGuess(''); setChecked(null); setShowRoman(false); };

  return (
    <section style={{ marginTop: 16 }}>
      <Seg label="How the price is written" value={written} onChange={(w) => { setWritten(w); next(); }} options={[{ v: 'words', label: 'Spelled out' }, { v: 'digits', label: 'Thai digits' }]} />
      <p className="small" style={{ margin: '12px 0 0' }}>How much is it? Type the price in numbers.{score.of > 0 && ` ${score.right} of ${score.of} right.`}</p>
      <div className="num-out">
        <div className="thai num-thai" lang="th">{written === 'digits' ? <><span>{thaiNumerals(price)}</span> <span>บาท</span></> : <Pieces n={price} baht />}</div>
        {showRoman || checked !== null ? <div className="num-roman">{t.roman}</div> : (
          <button type="button" className="pill text small" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => setShowRoman(true)}>Show the romanisation</button>
        )}
      </div>
      <form className="num-guess" onSubmit={(e) => { e.preventDefault(); if (checked === null) { if (guess) check(); } else next(); }}>
        <label className="num-input">
          <span className="label">Baht</span>
          <input inputMode="numeric" value={guess} onChange={(e) => setGuess(e.target.value)} readOnly={checked !== null} aria-label="The price in numbers" autoFocus />
        </label>
        <button type="submit" className="pill solid" disabled={checked === null && !guess}>{checked === null ? 'Check' : 'Next'}</button>
      </form>
      {checked !== null && (
        <p className="body" style={{ marginTop: 12 }}>
          <span className={checked ? 'good' : 'bad'}>{checked ? 'Right.' : 'No.'}</span> {fmt(price)} baht.
        </p>
      )}
    </section>
  );
}
