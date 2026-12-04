// Builds a realistic persisted `lingo.state` for App Store screenshots: ~60 days of Spanish study
// simulated through the app's own FSRS scheduler. Usage (from the repo root):
// npx tsx --tsconfig tsconfig.json store-assets/tools/gen-demo.ts <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { dayKey, record, type ActivityLog } from '@/lib/activity';
import { newSrs, schedule } from '@/lib/srs';
import type { Grade, KnownWord, ReviewEntry, SrsState } from '@/lib/types';

const out = process.argv[2];
const dict = JSON.parse(readFileSync(join(__dirname, '../../src/data/generated/es.json'), 'utf8')) as {
  entries: [string, string, string, string[]?][];
};

// Deterministic randomness so reruns give the same screenshots.
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const grade = (stability: number): Grade => {
  const r = rand();
  const pAgain = stability < 2 ? 0.14 : 0.06;
  if (r < pAgain) return 'again';
  if (r < pAgain + 0.1) return 'hard';
  if (r < 0.95) return 'good';
  return 'easy';
};

const DAY = 86_400_000;
const now = Date.now();
// Day 61 is today; sessions run in the morning so today's already happened when screenshots are taken.
const start = new Date(now - 61 * DAY);
start.setHours(8, 30, 0, 0);

// Short clean glosses read better in screenshots than full Wiktionary strings.
const clean = (g: string) => g.split(';')[0].replace(/\(.*?\)/g, '').trim();
// The frequency list comes from film subtitles: keep violent and crude words out of the store shots.
const BLOCK = /^(?:asesin|matar|muert|morir|muerte|sangre|arma|pistola|culo|mierda|puta|joder|cabr|maldit|idiota|estúpid|diablo|infierno|cadáver|disparar|disparo|bala|polic|crimen|asesinato|cárcel|prisión|maric|coño|carajo|bastard|demonio|droga|sexo|tonto|imbécil|veneno|matan|mata|muer|dios|cuerpo|guerra|ataque|víctima|robo|ladrón|violencia|herida|dolor|miedo|enfermo|perra|loco)/i;
const BLOCK_GLOSS = /\b(?:kill|murder|death|dead|die|blood|gun|weapon|ass|shit|whore|fuck|damn|idiot|stupid|devil|hell|corpse|shoot|bullet|police|crime|prison|jail|bastard|drug|sex|fool|poison|god|war|attack|victim|thief|steal|violence|wound|pain|fear|sick|bitch|crazy)(?:s|es|ed|ing|er|ers)?\b/i;
const pool = dict.entries.filter(
  ([w, g]) => (w.length > 1 || 'yaoeu'.includes(w)) && !/[A-Z]/.test(w[0]) && g.length > 1 && !BLOCK.test(w) && !BLOCK_GLOSS.test(g),
);
// Today's new words: friendly ones the reading text and chat also use.
const TODAY = [
  ['mercado', 'market'],
  ['manzana', 'apple'],
  ['naranja', 'orange'],
  ['abuela', 'grandmother'],
];

const words: KnownWord[] = [];
let activity: ActivityLog = {};
const reviewLog: Record<string, ReviewEntry[]> = {};
let next = 0;

for (let d = 0; d < 62; d++) {
  if (start.getTime() + d * DAY > now) break;
  const dayStart = start.getTime() + d * DAY;
  const isToday = d === 61;
  // A couple of missed days early on make the history look real; the current streak is unbroken.
  if (d === 6 || d === 13) continue;
  let t = dayStart + rand() * 3_600_000;

  // Today: partway through, so the home screen shows progress and cards still due.
  const newToday = isToday ? TODAY.length : 6 + Math.floor(rand() * 8);
  for (let i = 0; i < newToday && next < pool.length; i++) {
    const [w, g] = isToday ? TODAY[i] : pool[next++];
    if (!isToday && TODAY.some(([t]) => t === w)) continue;
    const card = newSrs(t);
    words.push({ id: `w${words.length + 1}`, lang: 'es', word: w, gloss: clean(g), addedAt: t, srs: card });
    activity = record(activity, 'es', t, { added: 1 });
  }

  let reviewsToday = 0;
  const cap = isToday ? 12 : 400;
  for (const w of words) {
    for (const dir of ['srs', 'produce'] as const) {
      const card = w[dir] as SrsState | undefined;
      if (!card || card.due > t || reviewsToday >= cap) continue;
      const g = grade(card.stability);
      const wasNew = card.state === 'new';
      const updated = schedule(card, g, t);
      w[dir] = updated;
      t += 8_000 + rand() * 20_000;
      reviewsToday++;
      activity = record(activity, 'es', t, { reviews: 1, again: g === 'again' ? 1 : 0 });
      const entry: ReviewEntry = [t, `es:${w.word}`, dir === 'srs' ? 0 : 1, { again: 1, hard: 2, good: 3, easy: 4 }[g], wasNew ? 1 : 0];
      (reviewLog[dayKey(t)] ??= []).push(entry);
      // Production cards start once recognition is solid.
      if (dir === 'srs' && !w.produce && updated.state === 'review' && updated.reps >= 2) w.produce = newSrs(t);
    }
  }
}

// Blocked words as common as the ones learned are realistically known too: add them as long-known
// cards that aren't due for months, so Learn targets genuinely new words and Review never shows them.
const cutoff = dict.entries.indexOf(pool[next - 1]);
const known = new Set(words.map((w) => w.word));
for (const [w, g] of dict.entries.slice(0, cutoff + 1)) {
  if (known.has(w) || /[A-Z]/.test(w[0])) continue;
  const settled: SrsState = {
    state: 'review',
    stability: 150,
    difficulty: 4,
    reps: 5,
    lapses: 0,
    due: now + 90 * DAY,
    lastReview: now - 30 * DAY,
    firstReview: start.getTime(),
  };
  words.unshift({ id: `k${words.length + 1}`, lang: 'es', word: w, gloss: clean(g), addedAt: start.getTime(), srs: settled, produce: { ...settled } });
}

const story = `Cada domingo, Lucía va al mercado con su abuela. Las dos salen temprano, cuando la ciudad todavía está tranquila.

En el mercado hay frutas de todos los colores. Lucía quiere comprar naranjas, pero su abuela prefiere las manzanas verdes.

—¿Por qué siempre manzanas? —pregunta Lucía.

—Porque me recuerdan a mi casa en el pueblo —dice la abuela, y sonríe.

Después, compran pan y un poco de queso. Antes de volver a casa, se sientan en un café pequeño. La abuela pide un café con leche y Lucía, un chocolate caliente.

—El próximo domingo —dice Lucía—, yo elijo la fruta.

—Muy bien —responde la abuela—. Pero las manzanas vienen con nosotras.`;

const texts = [
  { id: 't1', lang: 'es', title: 'Un domingo en el mercado', body: story, source: 'ai', createdAt: now - 2 * DAY },
  {
    id: 't2',
    lang: 'es',
    title: 'Mi primer día en Madrid',
    body: 'Llegué a Madrid un lunes por la mañana. El hotel estaba cerca de la plaza mayor, y desde mi ventana podía ver a la gente pasar.',
    source: 'user',
    createdAt: now - 9 * DAY,
  },
];

const chats = {
  es: [
    { role: 'assistant', text: '¡Hola! ¿Qué hiciste ayer?' },
    {
      role: 'user',
      text: 'Fui al mercado con mi amiga. Compramos mucha fruta.',
    },
    {
      role: 'assistant',
      text: '¡Qué bien! Me encanta el mercado. ¿Qué fruta compraron? Yo siempre compro fresas cuando es la temporada.',
      glosses: { fresas: 'strawberries', temporada: 'season' },
    },
    {
      role: 'user',
      text: 'Compramos naranjas y manzanas. Después tomamos un café en la plaza.',
      corrections: [],
    },
    {
      role: 'assistant',
      text: '¡Perfecto! ¿Te gusta más el café o el té por la mañana?',
    },
  ],
};

const state = {
  state: {
    settings: {
      activeLang: 'es',
      nativeLang: 'English',
      reviewDirection: 'mixed',
      speechRate: 'normal',
      autoSpeak: false,
      reviewStyle: 'flip',
      listening: true,
      retention: 0.9,
      dailyNewLimit: 20,
      dailyGoal: 20,
      reminder: { hour: 19, minute: 0 },
      speaking: true,
      chatAutoSpeak: false,
      fsrsWeights: null,
      fsrsFit: null,
      transcriptionEngine: 'openai',
      localModel: null,
    },
    customLanguages: [],
    words,
    userDicts: [],
    recentSentences: {},
    extraSentences: {},
    chats,
    chatScenarios: {},
    texts,
    podcasts: [],
    activity,
    reviewLog,
    celebrated: {},
    weeklySeen: {},
  },
  version: 3,
};

writeFileSync(out, JSON.stringify(state));
const due = words.filter((w) => w.srs.due <= now).length;
const days = Object.keys(activity.es ?? {}).length;
console.log({ words: words.length, dueNow: due, activeDays: days, reviews: Object.values(reviewLog).flat().length });
