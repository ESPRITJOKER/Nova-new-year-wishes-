import crypto from 'node:crypto';

/**
 * SERVER-ONLY WISH RESOLVER & AUTH HELPERS
 * ----------------------------------------------------------------------------
 * NEVER import this file from src/!
 * It lives inside api/_lib/ so Vite never bundles wish copy or alias maps
 * into the public browser JavaScript.
 */
export const MIDNIGHT_2027_WAT_MS = Date.parse('2027-01-01T00:00:00+01:00');
export const PREVIEW_COOKIE_NAME = 'nuit_doree_preview';
export const PREVIEW_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export const SEGMENT_KEYS = [
  'love',
  'best_friend',
  'absence',
  'growth',
  'flirt',
  'mentor',
  'bro',
  'default',
];

export function normalizeName(raw) {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIAS_MAP = {
  // Romance
  gloria: { tier: 'love' },
  zey: { tier: 'love' },
  'gloria zey': { tier: 'love' },

  // Meilleures amies
  abibie: { tier: 'best_friend' },
  gabi: { tier: 'best_friend' },
  gabirrel: { tier: 'best_friend' },
  gabriel: { tier: 'best_friend' },
  stacy: { tier: 'best_friend' },

  // Absence & Pensée
  sophonie: { tier: 'absence' },
  jesica: { tier: 'absence' },
  jessica: { tier: 'absence' },
  favour: { tier: 'absence' },
  erna: { tier: 'absence' },
  hirine: { tier: 'absence' },
  'cutie pie': { tier: 'absence' },
  cutiepie: { tier: 'absence' },
  catherine: { tier: 'absence', variant: 'catherine' },

  // Croissance
  lany: { tier: 'growth' },
  sheryl: { tier: 'growth' },
  melanie: { tier: 'growth' },
  lorna: { tier: 'growth', variant: 'lorna_china' },
  precious: { tier: 'growth' },
  shekina: { tier: 'growth' },

  // Flirt
  glory: { tier: 'flirt' },
  ines: { tier: 'flirt' },
  mia: { tier: 'flirt' },
  sindi: { tier: 'flirt' },
  cindy: { tier: 'flirt' },
  ruth: { tier: 'flirt' },
  hasmine: { tier: 'flirt' },
  cherry: { tier: 'flirt' },
  angle: { tier: 'flirt' },
  angel: { tier: 'flirt' },
  christelle: { tier: 'flirt' },
  sylvia: { tier: 'flirt' },
  bella: { tier: 'flirt' },
  mina: { tier: 'flirt' },
  alice: { tier: 'flirt' },
  celena: { tier: 'flirt' },
  cythia: { tier: 'flirt' },
  cynthia: { tier: 'flirt' },
  daniella: { tier: 'flirt' },
  emilie: { tier: 'flirt' },
  hannou: { tier: 'flirt' },
  fortune: { tier: 'flirt' },
  lizzy: { tier: 'flirt' },
  lizza: { tier: 'flirt' },
  lorien: { tier: 'flirt' },
  shalom: { tier: 'flirt' },
  nael: { tier: 'flirt' },
  renna: { tier: 'flirt' },

  // Mentors
  andy: { tier: 'mentor' },
  jerry: { tier: 'mentor' },

  // Bros (strictly isolated from love/flirt)
  chatsuki: { tier: 'bro' },
  holy: { tier: 'bro' },
  layne: { tier: 'bro' },
  duplex: { tier: 'bro' },
  karl: { tier: 'bro' },
  max: { tier: 'bro' },
  bryan: { tier: 'bro' },
  oracle: { tier: 'bro' },
  kinge: { tier: 'bro' },
  david: { tier: 'bro' },
  frank: { tier: 'bro' },
  franky: { tier: 'bro' },
  calep: { tier: 'bro' },
  caleb: { tier: 'bro' },
  jaque: { tier: 'bro' },
  jacques: { tier: 'bro' },
  jh: { tier: 'bro' },
  honore: { tier: 'bro' },
  anthony: { tier: 'bro' },
};

const WISH_CONTENT = {
  fr: {
    love: {
      badge: 'Amour de ma vie',
      subtitle: 'Un mot gardé sous clé jusqu’aux douze coups de minuit.',
      paragraphs: [
        'Bonne année 2027, mon amour. ❤️✨',
        'Parmi tout ce que 2026 a apporté, tu restes le battement de cœur de mes plus beaux souvenirs. Même dans le bruit et la fatigue, mon cœur te choisit en premier.',
        'Que 2027 t’entoure de paix, de grâce et de tout ce que ton âme mérite — et que j’aie le privilège de t’aimer encore mieux cette année. 🥂🌹',
      ],
    },
    best_friend: {
      badge: 'Meilleure amie',
      subtitle: 'Pour les vrais liens qui rendent la route plus légère.',
      paragraphs: [
        'Bonne année 2027 ! 🥂💛',
        'Les vrais sont rares, et t’avoir à mes côtés a rendu 2026 inoubliable. Merci pour la loyauté, les fous rires et cette sincérité qui ne trahit jamais.',
        'Je te souhaite de grandes victoires, des journées douces et zéro fausse énergie en 2027. ✨',
      ],
    },
    absence: {
      badge: 'Absence & Pensée',
      subtitle: 'Même dans le silence, certaines personnes comptent vraiment.',
      paragraphs: [
        'Bonne année 2027 ! ✨🥂',
        'Je te dois de vraies excuses pour mon absence récente. Ce silence n’a jamais voulu dire que je t’oubliais — tu restes une personne vraiment spéciale à mes yeux.',
        'Je te souhaite la santé, la clarté et une année qui te gâte comme il se doit. En 2027, je veux être plus présent. 🤍',
      ],
    },
    catherine: {
      badge: 'Toujours dans mes pensées',
      subtitle: 'Un message personnel malgré la distance.',
      paragraphs: [
        'Bonne année 2027, Catherine ! ✨🥂',
        'Je sais que j’ai été discret ces derniers temps, et je m’en excuse sincèrement — sache que même dans le silence, je pense à toi.',
        'Que cette nouvelle année t’apporte paix, joie et de magnifiques bénédictions. 💛',
      ],
    },
    growth: {
      badge: 'Croissance & Bienveillance',
      subtitle: 'Se reconstruire en silence pour offrir le meilleur.',
      paragraphs: [
        'Bonne année 2027 ! 🥂✨',
        'Je tiens énormément à toi. Si j’ai été silencieux ces derniers mois, c’est pour me bâtir et devenir quelqu’un de meilleur pour toi.',
        'Que 2027 t’offre protection, douceur et toutes les réussites que tu mérites profondément. ❤️',
      ],
    },
    lorna_china: {
      badge: 'Loin des yeux, près du cœur',
      subtitle: 'De Douala jusqu’en Chine, la pensée reste intacte.',
      paragraphs: [
        'Bonne année 2027, Lorna ! 🏮🥂✨',
        'Même à des milliers de kilomètres en Chine, tu gardes une place à part. Je tiens profondément à toi, et ma saison de silence visait à devenir meilleur pour toi.',
        'Je te souhaite sécurité, percées et chaleur à chaque kilomètre cette année. ❤️',
      ],
    },
    flirt: {
      badge: 'Appréciation spéciale',
      subtitle: 'Une étincelle subtile pour ouvrir la nouvelle année.',
      paragraphs: [
        'Bonne année 2027 ! ✨🥂',
        'Je voulais que minuit te rappelle à quel point je suis reconnaissant pour ton énergie, ta présence et nos moments partagés en 2026.',
        'Je te souhaite une année douce, vibrante et franchement inoubliable. ❤️',
      ],
    },
    mentor: {
      badge: 'Mentor & Repère',
      subtitle: 'Gratitude profonde pour la sagesse et le cap.',
      paragraphs: [
        'Bonne année 2027 ! 🙏🥂',
        'Merci pour votre mentorat, votre patience et votre sagesse tout au long de 2026. Vos conseils ont orienté mes décisions bien plus que vous ne l’imaginez.',
        'Je vous souhaite force, santé, honneur et un impact encore plus grand en 2027. 🤝✨',
      ],
    },
    bro: {
      badge: 'Fraternité',
      subtitle: 'Loyauté, focus et grandes victoires pour la team.',
      paragraphs: [
        'Bonne année 2027, frérot ! 🥂🔥',
        'Respect pour avoir tenu bon à travers le chaos de 2026. La vraie fraternité ne faiblit jamais.',
        'Santé, focus aiguisé, grosses victoires et abondance en 2027. On verrouille les objectifs. 🤝🚀',
      ],
    },
    default: [
      [
        'Bonne année 2027 ! 🥂✨',
        'Reconnaissant que nos chemins se soient croisés et que tu fasses partie de mon chapitre 2026.',
        'Je te souhaite paix, santé et des portes qui s’ouvrent grand en ta faveur toute l’année. 🌟',
      ],
      [
        'Bonne année 2027 ! 🎉💛',
        'Merci pour le soutien, les bonnes ondes et chaque moment partagé au fil de l’année écoulée.',
        'Que 2027 t’apporte clarté, joie sincère et des réussites pleinement méritées. ✨',
      ],
      [
        'Cap sur 2027 ! 🥂🔥',
        'Une pensée chaleureuse depuis Douala à l’instant où un nouveau chapitre s’ouvre.',
        'Force, protection et grandes victoires dans tout ce que tu entreprends. 🙌',
      ],
    ],
  },
  en: {
    love: {
      badge: 'Love of My Life',
      subtitle: 'Sealed safely until the twelve strokes of midnight.',
      paragraphs: [
        'Happy New Year 2027, my love. ❤️✨',
        'Out of every chapter in 2026, you remain the heartbeat of my favorite memories. Even when life gets heavy, my heart chooses you first.',
        'May 2027 wrap you in peace, grace, and everything your soul dreams of — and I pray I get to love you even deeper this year. 🥂🌹',
      ],
    },
    best_friend: {
      badge: 'Best Friend Ever',
      subtitle: 'For the rare loyalty that makes every season lighter.',
      paragraphs: [
        'Happy New Year 2027! 🥂💛',
        'Real ones are rare, and having you in my corner made 2026 unforgettable. Thank you for the loyalty, the laughs, and keeping it 100.',
        'Wishing you massive wins, soft days, and zero fake energy in 2027. ✨',
      ],
    },
    absence: {
      badge: 'Special & Missed',
      subtitle: 'Even in quiet seasons, some people truly matter.',
      paragraphs: [
        'Happy New Year 2027! ✨🥂',
        'I owe you a real apology for my absence lately. Going quiet was never about forgetting you — you are genuinely special to me.',
        'Wishing you health, clarity, and a year that spoils you properly. I want to show up better in 2027. 🤍',
      ],
    },
    catherine: {
      badge: 'Always On My Mind',
      subtitle: 'A personal note across the quiet.',
      paragraphs: [
        'Happy New Year 2027, Catherine! ✨🥂',
        'I know I have been quiet lately, and I am sorry for the distance — please know that even in the silence, I still think of you.',
        'Wishing you peace, joy, and big blessings in this new year. 💛',
      ],
    },
    growth: {
      badge: 'Growth & Care',
      subtitle: 'Building in silence to show up even stronger.',
      paragraphs: [
        'Happy New Year 2027! 🥂✨',
        'I love and care for you deeply. My silence lately has been about building myself up so I can become someone even better for you.',
        'May 2027 bring you protection, softness, and every win you deserve. ❤️',
      ],
    },
    lorna_china: {
      badge: 'Miles Apart, Still Close',
      subtitle: 'From Douala to China, still holding a special place.',
      paragraphs: [
        'Happy New Year 2027, Lorna! 🏮🥂✨',
        'Even all the way out in China, you stay so special to me. I care for you deeply, and my quiet season has been about leveling up to become someone better for you.',
        'Wishing you safety, breakthroughs, and warmth across every mile this year. ❤️',
      ],
    },
    flirt: {
      badge: 'Special Appreciation',
      subtitle: 'A subtle spark to open the new year right.',
      paragraphs: [
        'Happy New Year 2027! ✨🥂',
        'Just wanted midnight to remind you how genuinely grateful I am for your energy, your presence, and the moments we shared in 2026.',
        'Wishing you a soft, exciting, unforgettable year ahead. ❤️',
      ],
    },
    mentor: {
      badge: 'Mentor & Guide',
      subtitle: 'Deep gratitude for wisdom and direction.',
      paragraphs: [
        'Happy New Year 2027! 🙏🥂',
        'Thank you for your mentorship, patience, and wisdom in 2026. Your guidance helped shape my decisions more than you know.',
        'Wishing you strength, honor, health, and continued impact in 2027. 🤝✨',
      ],
    },
    bro: {
      badge: 'Brotherhood',
      subtitle: 'Loyalty, sharp focus, and bigger wins ahead.',
      paragraphs: [
        'Happy New Year 2027, bro! 🥂🔥',
        'Salute for holding it down through the chaos of 2026. Real brotherhood never fades.',
        'Wishing you health, sharper focus, bigger wins, and heavy paper in 2027. Let’s lock in. 🤝🚀',
      ],
    },
    default: [
      [
        'Happy New Year 2027! 🥂✨',
        'Grateful that our paths crossed and that you were part of my 2026 timeline.',
        'Wishing you peace, good health, and doors opening in your favor all year long. 🌟',
      ],
      [
        'Happy New Year 2027! 🎉💛',
        'Thank you for the support, good vibes, and shared moments over the past year.',
        'May this new year bring you clarity, joy, and well-deserved breakthroughs. ✨',
      ],
      [
        'Cheers to 2027! 🥂🔥',
        'Sending warm gratitude from Douala as a new chapter begins.',
        'Wishing you strength, protection, and big wins in everything you touch. 🙌',
      ],
    ],
  },
};

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function resolveSegmentByName(rawName) {
  const normalized = normalizeName(rawName);
  if (ALIAS_MAP[normalized]) {
    return { normalized, ...ALIAS_MAP[normalized] };
  }
  const tokens = normalized.split(' ').filter(Boolean);
  for (const token of tokens) {
    if (ALIAS_MAP[token]) {
      return { normalized, ...ALIAS_MAP[token] };
    }
  }
  return { normalized, tier: 'default' };
}

export function resolveServerWish(rawName, lang = 'fr', forcedTier = null) {
  const safeLang = lang === 'en' ? 'en' : 'fr';
  const resolved =
    forcedTier && SEGMENT_KEYS.includes(forcedTier)
      ? { normalized: normalizeName(rawName), tier: forcedTier }
      : resolveSegmentByName(rawName);

  const tier = SEGMENT_KEYS.includes(resolved.tier) ? resolved.tier : 'default';
  const localePack = WISH_CONTENT[safeLang];

  if (resolved.variant && localePack[resolved.variant]) {
    return {
      tier,
      variant: resolved.variant,
      normalized: resolved.normalized,
      ...localePack[resolved.variant],
    };
  }

  if (tier === 'default') {
    const pool = localePack.default;
    const idx = resolved.normalized ? hashString(resolved.normalized) % pool.length : 0;
    return {
      tier,
      normalized: resolved.normalized,
      badge: safeLang === 'fr' ? 'Vœu chaleureux' : 'Warm Wish',
      subtitle:
        safeLang === 'fr'
          ? 'Un message sincère pour ouvrir cette nouvelle année.'
          : 'A warm, sincere wish to open the new year.',
      paragraphs: pool[idx],
    };
  }

  return {
    tier,
    normalized: resolved.normalized,
    ...localePack[tier],
  };
}

function getSigningSecret() {
  return process.env.CREATOR_SESSION_SECRET || process.env.CREATOR_PIN || '';
}

export function verifyCreatorPin(candidate) {
  const configured = String(process.env.CREATOR_PIN || '').trim();
  const provided = String(candidate || '').trim();
  if (!configured || !provided) return false;

  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function signPreviewToken() {
  const secret = getSigningSecret();
  if (!secret) return '';
  const payload = Buffer.from(
    JSON.stringify({ role: 'creator', exp: Date.now() + PREVIEW_TTL_MS })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyPreviewToken(token) {
  const secret = getSigningSecret();
  if (!secret || !token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed?.role === 'creator' && Number(parsed?.exp) > Date.now();
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const chunk of String(cookieHeader).split(';')) {
    const idx = chunk.indexOf('=');
    if (idx <= 0) continue;
    const key = chunk.slice(0, idx).trim();
    const val = chunk.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

export function hasCreatorPreviewAccess(req) {
  const auth = req.headers?.authorization || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (verifyPreviewToken(token)) return true;
  }
  const cookies = parseCookies(req.headers?.cookie);
  if (cookies[PREVIEW_COOKIE_NAME] && verifyPreviewToken(cookies[PREVIEW_COOKIE_NAME])) {
    return true;
  }
  return false;
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return {};
  }
}
