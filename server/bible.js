// Offline-first Bible quotation engine with instant reference parsing + online fallback cache.
import fs from "node:fs";
import path from "node:path";

const BOOK_ALIASES = {
  gen: "Genesis", genesis: "Genesis",
  ex: "Exodus", exod: "Exodus", exodus: "Exodus",
  ps: "Psalm", psa: "Psalm", psalm: "Psalm", psalms: "Psalm",
  prov: "Proverbs", pro: "Proverbs", proverbs: "Proverbs",
  isa: "Isaiah", is: "Isaiah", isaiah: "Isaiah",
  jer: "Jeremiah", jeremiah: "Jeremiah",
  matt: "Matthew", mat: "Matthew", mt: "Matthew", matthew: "Matthew",
  mk: "Mark", mrk: "Mark", mark: "Mark",
  lk: "Luke", luk: "Luke", luke: "Luke",
  jn: "John", joh: "John", john: "John",
  acts: "Acts", act: "Acts",
  rom: "Romans", ro: "Romans", romans: "Romans",
  "1cor": "1 Corinthians", "1 cor": "1 Corinthians", "1 corinthians": "1 Corinthians",
  "2cor": "2 Corinthians", "2 cor": "2 Corinthians", "2 corinthians": "2 Corinthians",
  gal: "Galatians", galatians: "Galatians",
  eph: "Ephesians", ephesians: "Ephesians",
  phil: "Philippians", php: "Philippians", philippians: "Philippians",
  col: "Colossians", colossians: "Colossians",
  "1thess": "1 Thessalonians", "1 thess": "1 Thessalonians", "1 thessalonians": "1 Thessalonians",
  "1tim": "1 Timothy", "1 tim": "1 Timothy", "1 timothy": "1 Timothy",
  "2tim": "2 Timothy", "2 tim": "2 Timothy", "2 timothy": "2 Timothy",
  heb: "Hebrews", hebrews: "Hebrews",
  jas: "James", jam: "James", james: "James",
  "1pet": "1 Peter", "1 pet": "1 Peter", "1 peter": "1 Peter",
  "1jn": "1 John", "1 john": "1 John",
  rev: "Revelation", revelation: "Revelation"
};

// Built-in offline KJV library of popular church scriptures so it works even with no internet.
export const OFFLINE_VERSES = [
  { reference: "Genesis 1:1", translation: "KJV", text: "In the beginning God created the heaven and the earth." },
  { reference: "Joshua 1:9", translation: "KJV", text: "Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest." },
  { reference: "Psalm 23:1", translation: "KJV", text: "The LORD is my shepherd; I shall not want." },
  { reference: "Psalm 23:1-3", translation: "KJV", text: "The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake." },
  { reference: "Psalm 27:1", translation: "KJV", text: "The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?" },
  { reference: "Psalm 46:1", translation: "KJV", text: "God is our refuge and strength, a very present help in trouble." },
  { reference: "Psalm 46:10", translation: "KJV", text: "Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth." },
  { reference: "Psalm 91:1-2", translation: "KJV", text: "He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty. I will say of the LORD, He is my refuge and my fortress: my God; in him will I trust." },
  { reference: "Psalm 100:4", translation: "KJV", text: "Enter into his gates with thanksgiving, and into his courts with praise: be thankful unto him, and bless his name." },
  { reference: "Psalm 118:24", translation: "KJV", text: "This is the day which the LORD hath made; we will rejoice and be glad in it." },
  { reference: "Psalm 119:105", translation: "KJV", text: "Thy word is a lamp unto my feet, and a light unto my path." },
  { reference: "Psalm 121:1-2", translation: "KJV", text: "I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD, which made heaven and earth." },
  { reference: "Proverbs 3:5-6", translation: "KJV", text: "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths." },
  { reference: "Isaiah 40:31", translation: "KJV", text: "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint." },
  { reference: "Isaiah 41:10", translation: "KJV", text: "Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness." },
  { reference: "Isaiah 53:5", translation: "KJV", text: "But he was wounded for our transgressions, he was bruised for our iniquities: the chastisement of our peace was upon him; and with his stripes we are healed." },
  { reference: "Jeremiah 29:11", translation: "KJV", text: "For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end." },
  { reference: "Matthew 6:33", translation: "KJV", text: "But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you." },
  { reference: "Matthew 11:28", translation: "KJV", text: "Come unto me, all ye that labour and are heavy laden, and I will give you rest." },
  { reference: "Matthew 28:19-20", translation: "KJV", text: "Go ye therefore, and teach all nations, baptizing them in the name of the Father, and of the Son, and of the Holy Ghost: Teaching them to observe all things whatsoever I have commanded you: and, lo, I am with you alway, even unto the end of the world. Amen." },
  { reference: "John 1:1", translation: "KJV", text: "In the beginning was the Word, and the Word was with God, and the Word was God." },
  { reference: "John 3:16", translation: "KJV", text: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." },
  { reference: "John 10:10", translation: "KJV", text: "The thief cometh not, but for to steal, and to kill, and to destroy: I am come that they might have life, and that they might have it more abundantly." },
  { reference: "John 14:6", translation: "KJV", text: "Jesus saith unto him, I am the way, the truth, and the life: no man cometh unto the Father, but by me." },
  { reference: "Acts 1:8", translation: "KJV", text: "But ye shall receive power, after that the Holy Ghost is come upon you: and ye shall be witnesses unto me both in Jerusalem, and in all Judaea, and in Samaria, and unto the uttermost part of the earth." },
  { reference: "Romans 8:1", translation: "KJV", text: "There is therefore now no condemnation to them which are in Christ Jesus, who walk not after the flesh, but after the Spirit." },
  { reference: "Romans 8:28", translation: "KJV", text: "And we know that all things work together for good to them that love God, to them who are the called according to his purpose." },
  { reference: "Romans 10:9", translation: "KJV", text: "That if thou shalt confess with thy mouth the Lord Jesus, and shalt believe in thine heart that God hath raised him from the dead, thou shalt be saved." },
  { reference: "Romans 12:2", translation: "KJV", text: "And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God." },
  { reference: "1 Corinthians 13:4-7", translation: "KJV", text: "Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up, Doth not behave itself unseemly, seeketh not her own, is not easily provoked, thinketh no evil; Rejoiceth not in iniquity, but rejoiceth in the truth; Beareth all things, believeth all things, hopeth all things, endureth all things." },
  { reference: "2 Corinthians 5:17", translation: "KJV", text: "Therefore if any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new." },
  { reference: "2 Corinthians 12:9", translation: "KJV", text: "And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness." },
  { reference: "Galatians 5:22-23", translation: "KJV", text: "But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such there is no law." },
  { reference: "Ephesians 2:8-9", translation: "KJV", text: "For by grace are ye saved through faith; and that not of yourselves: it is the gift of God: Not of works, lest any man should boast." },
  { reference: "Ephesians 3:20", translation: "KJV", text: "Now unto him that is able to do exceeding abundantly above all that we ask or think, according to the power that worketh in us." },
  { reference: "Philippians 4:6-7", translation: "KJV", text: "Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus." },
  { reference: "Philippians 4:13", translation: "KJV", text: "I can do all things through Christ which strengtheneth me." },
  { reference: "Philippians 4:19", translation: "KJV", text: "But my God shall supply all your need according to his riches in glory by Christ Jesus." },
  { reference: "2 Timothy 1:7", translation: "KJV", text: "For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind." },
  { reference: "Hebrews 11:1", translation: "KJV", text: "Now faith is the substance of things hoped for, the evidence of things not seen." },
  { reference: "Hebrews 13:8", translation: "KJV", text: "Jesus Christ the same yesterday, and to day, and for ever." },
  { reference: "James 1:5", translation: "KJV", text: "If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him." },
  { reference: "1 Peter 5:7", translation: "KJV", text: "Casting all your care upon him; for he careth for you." },
  { reference: "1 John 4:8", translation: "KJV", text: "He that loveth not knoweth not God; for God is love." },
  { reference: "Revelation 21:4", translation: "KJV", text: "And God shall wipe away all tears from their eyes; and there shall be no more death, neither sorrow, nor crying, neither shall there be any more pain: for the former things are passed away." }
];

const NORMALIZE_CACHE = new Map();
const OFFLINE_BY_REF = new Map();
const OFFLINE_INDEX = OFFLINE_VERSES.map((v) => {
  const refLower = v.reference.toLowerCase();
  OFFLINE_BY_REF.set(refLower, Object.freeze({ ...v, source: "offline" }));
  return { verse: v, refLower, textLower: v.text.toLowerCase() };
});
const OFFLINE_SEARCH_CACHE = new Map();

export function normalizeReference(input) {
  const raw = String(input || "");
  const cached = NORMALIZE_CACHE.get(raw);
  if (cached !== undefined) return cached;
  const clean = raw.trim().replace(/\s+/g, " ");
  const m = clean.match(/^([1-3]?\s*[a-zA-Z]+)\s+(\d+)(?::(\d+(?:-\d+)?))?$/);
  let out = clean;
  if (m) {
    const rawBook = m[1].toLowerCase().replace(/\s+/g, " ").trim();
    const compactBook = rawBook.replace(/\s+/g, "");
    const book = BOOK_ALIASES[rawBook] || BOOK_ALIASES[compactBook] || (m[1][0].toUpperCase() + m[1].slice(1));
    out = m[3] ? `${book} ${m[2]}:${m[3]}` : `${book} ${m[2]}`;
  }
  if (NORMALIZE_CACHE.size >= 512) NORMALIZE_CACHE.clear();
  NORMALIZE_CACHE.set(raw, out);
  return out;
}

export class BibleService {
  constructor(dataDir) {
    this.cacheFile = path.join(dataDir, "bible-cache.json");
    this.cache = this.loadCache();
  }

  loadCache() {
    try {
      return JSON.parse(fs.readFileSync(this.cacheFile, "utf8"));
    } catch {
      return {};
    }
  }

  saveCache() {
    try {
      const keys = Object.keys(this.cache);
      const MAX_CACHE = 500;
      if (keys.length > MAX_CACHE) {
        for (const k of keys.slice(0, keys.length - MAX_CACHE)) {
          delete this.cache[k];
        }
      }
      const dir = path.dirname(this.cacheFile);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.cacheFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.cache, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, this.cacheFile);
    } catch { /* ignore */ }
  }

  listOffline(filter = "") {
    const q = String(filter || "").trim().toLowerCase();
    if (!q) return OFFLINE_VERSES;
    const cached = OFFLINE_SEARCH_CACHE.get(q);
    if (cached !== undefined) return cached;
    const out = [];
    for (let i = 0; i < OFFLINE_INDEX.length; i++) {
      const entry = OFFLINE_INDEX[i];
      if (entry.refLower.includes(q) || entry.textLower.includes(q)) {
        out.push(entry.verse);
      }
    }
    if (OFFLINE_SEARCH_CACHE.size >= 256) OFFLINE_SEARCH_CACHE.clear();
    OFFLINE_SEARCH_CACHE.set(q, out);
    return out;
  }

  async lookup(query, translation = "kjv") {
    const norm = normalizeReference(query);
    const normLower = norm.toLowerCase();
    const trans = String(translation || "kjv").toLowerCase();

    // 1. Exact O(1) offline match for KJV
    if (trans === "kjv") {
      const exact = OFFLINE_BY_REF.get(normLower);
      if (exact) return { ...exact };
    }

    const cacheKey = `${normLower}|${trans}`;

    // 2. Local disk cache
    if (this.cache[cacheKey]) {
      return { ...this.cache[cacheKey], source: "cache" };
    }

    // 3. Online lookup via bible-api.com (free, no key needed) + cache locally
    try {
      const url = `https://bible-api.com/${encodeURIComponent(norm)}?translation=${encodeURIComponent(trans)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const data = await res.json();
        if (data && data.text) {
          const result = {
            reference: data.reference || norm,
            translation: (data.translation_id || trans).toUpperCase(),
            text: String(data.text).replace(/\s+/g, " ").trim()
          };
          this.cache[cacheKey] = result;
          this.saveCache();
          return { ...result, source: "online" };
        }
      }
    } catch {
      // Fall through to offline keyword search
    }

    // 4. Fallback: fuzzy offline match
    const matches = this.listOffline(query);
    if (matches.length > 0) {
      return { ...matches[0], source: "offline-match" };
    }

    return null;
  }
}
