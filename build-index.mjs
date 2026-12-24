#!/usr/bin/env node
// يبني library.json من ملفات الـPDF في المستودع.
// التصنيف بثلاث حزم: السنة (والترم) + المصدر + النوع.
// الأولوية: meta.json ← ملف JSON جنب الـPDF ← مسار الفولدر ← اسم الملف.
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git', 'node_modules', '.github', 'scripts', '.vscode']);
// محتوى المشاريع بيتقرأ لوحده تحت (projectList) ومش بيتحسب كتب
const SKIP_PATHS = new Set([join(ROOT, 'files', 'projects')]);

const SITE = {
  title: 'ملفاتي',
  subtitle: 'كل الكتب والمذكرات في مكان واحد',
  repo: process.env.GITHUB_REPOSITORY || ''
};

const GRADES = [
  { id: 'projects', name: 'مشاريع', aliases: ['projects', 'project', 'مشاريع', 'مشروع'] },
  { id: 'p4',    name: 'رابعة ابتدائي',  aliases: ['p4', 'grade4', 'رابعة', 'رابعة ابتدائي', 'رابعة إبتدائي'] },
  { id: 'p5',    name: 'خامسة ابتدائي',  aliases: ['p5', 'grade5', 'خامسة', 'خامسة ابتدائي'] },
  { id: 'p6',    name: 'سادسة ابتدائي',  aliases: ['p6', 'grade6', 'سادسة', 'سادسة ابتدائي'] },
  { id: 'prep1', name: 'أولى إعدادي',    aliases: ['prep1', 'prep-1', 'grade7', 'اولى اعدادي', 'أولى إعدادي', 'اولي اعدادي', 'أولي إعدادي'] },
  { id: 'prep2', name: 'تانية إعدادي',   aliases: ['prep2', 'prep-2', 'grade8', 'تانية اعدادي', 'ثانية إعدادي', 'تانيه اعدادي'] },
  { id: 'prep3', name: 'تالتة إعدادي',   aliases: ['prep3', 'prep-3', 'grade9', 'تالتة اعدادي', 'ثالثة إعدادي'] },
  { id: 'sec1',  name: 'أولى ثانوي',     aliases: ['sec1', 'sec-1', 'grade10', 'اولى ثانوي', 'أولى ثانوي'] },
  { id: 'sec2',  name: 'تانية ثانوي',    aliases: ['sec2', 'sec-2', 'grade11', 'تانية ثانوي', 'ثانية ثانوي'] },
  { id: 'bac1',  name: 'أولى بكالوريا',  aliases: ['bac1', 'bac-1', 'اولى بكالوريا', 'أولى بكالوريا'] },
  { id: 'bac2',  name: 'تانية بكالوريا', aliases: ['bac2', 'bac-2', 'تانية بكالوريا', 'ثانية بكالوريا'] },
  { id: 'tracker', name: 'مشروع منصة التتبع', aliases: ['tracker', 'traccar', 'تتبع', 'منصة التتبع', 'مشروع منصة التتبع', 'tracking', 'tracker-project'] },
  { id: 'other', name: 'ملفات عامة',     aliases: ['other', 'misc', 'عام', 'عامة'] }
];

const SOURCES = [
  { id: 'ministry', name: 'كتاب الوزارة', aliases: ['ministry', 'وزارة', 'كتاب الوزارة', 'الوزارة'] },
  { id: 'external', name: 'كتاب خارجي',   aliases: ['external', 'pony', 'خارجي', 'كتاب خارجي', 'خارجى'] },
  { id: 'mine',     name: 'مذكرات مستر كريم', aliases: ['mine', 'karim', 'مذكرات', 'مذكرات مستر كريم', 'مستر كريم'] },
  { id: 'other',    name: 'مصادر تانية',  aliases: ['other', 'اخرى', 'أخرى'] }
];

const KINDS = [
  { id: 'sharh',     name: 'شرح',          aliases: ['sharh', 'شرح', 'explain', 'book'] },
  { id: 'karasa',    name: 'كراسة حصة',    aliases: ['karasa', 'كراسه', 'كراسة', 'كراسة حصة', 'كراسه حصه', 'workbook', 'classwork'] },
  { id: 'morag3a',   name: 'مراجعة',       aliases: ['morag3a', 'moragaa', 'مراجعة', 'revision', 'review', 'gazette'] },
  { id: 'taqyimat',  name: 'تقييمات',      aliases: ['taqyimat', 'تقييمات', 'امتحانات', 'exams', 'tests', 'assessment'] },
  { id: 'holool',    name: 'حلول',         aliases: ['holool', 'حل', 'حلول', 'اجابات', 'إجابات', 'solutions', 'answers', 'solved'] },
  { id: 'molakhas',  name: 'ملخصات',       aliases: ['molakhas', 'ملخص', 'ملخصات', 'summary'] },
  { id: 'tamarin',   name: 'تمارين',       aliases: ['tamarin', 'تمارين', 'exercises'] },
  { id: 'tracker',   name: 'مشروع التراكر', aliases: ['tracker', 'traccar', 'التراكر', 'مشروع التراكر', 'tracking'] },
  { id: 'bahth',     name: 'ملفات بحث',    aliases: ['bahth', 'ملفات بحث'] },
  { id: 'other',     name: 'ملفات تانية',  aliases: ['other', 'متنوع'] }
];

const TERMS = [
  { id: 't1', name: 'ترم أول',  aliases: ['t1', 'term1', 'term-1', 'ترم اول', 'ترم أول', 'الترم الاول', 'الترم الأول', 'first'] },
  { id: 't2', name: 'ترم ثاني', aliases: ['t2', 'term2', 'term-2', 'ترم تاني', 'ترم ثاني', 'الترم الثاني', 'second'] }
];

const norm = s => String(s).toLowerCase()
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[\s_\-.,()[\]]+/g, ' ').trim();

const index = (list) => {
  const m = new Map();
  list.forEach((item, i) => item.aliases.forEach(a => m.set(norm(a), { ...item, order: i })));
  return m;
};
const gradeIndex = index(GRADES);
const sourceIndex = index(SOURCES);
const kindIndex = index(KINDS);
const termIndex = index(TERMS);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (SKIP_PATHS.has(full)) continue;
    if (entry.isDirectory()) walk(full, out);
    else if (extname(entry.name).toLowerCase() === '.pdf') out.push(full);
  }
  return out;
}

function lastCommitDates() {
  const map = new Map();
  try {
    const log = execFileSync('git', ['log', '--pretty=format:__%ad', '--date=short', '--name-only'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
    let date = null;
    for (const line of log.split('\n')) {
      if (line.startsWith('__')) { date = line.slice(2).trim(); continue; }
      const p = line.trim();
      if (p && date && !map.has(p)) map.set(p, date);
    }
  } catch { /* not a git checkout */ }
  return map;
}

function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36).padStart(6, '0').slice(-6);
}

const tidy = s => String(s).replace(/[_.\-]+/g, ' ').replace(/\s{2,}/g, ' ').trim();

function sidecarFor(file) {
  const jsonPath = file.replace(/\.pdf$/i, '.json');
  if (existsSync(jsonPath)) {
    try { return JSON.parse(readFileSync(jsonPath, 'utf8')); } catch { return {}; }
  }
  return {};
}

function loadMeta() {
  const p = join(ROOT, 'meta.json');
  if (!existsSync(p)) return {};
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    return data.files || data || {};
  } catch { return {}; }
}

const dates = lastCommitDates();
const meta = loadMeta();
const files = walk(ROOT).sort();
const books = [];

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const segments = rel.split('/');
  const namePart = segments.pop().replace(/\.pdf$/i, '');
  const deSuffix = p => p.replace(/ \(\d+\)(\.[^./]+)$/, '$2');
  const m = { ...sidecarFor(file), ...(meta[rel] || meta[deSuffix(rel)] || {}) };

  let grade = null, source = null, kind = null, term = null;
  for (const seg of segments) {
    const key = norm(seg);
    if (!grade && gradeIndex.has(key)) { grade = gradeIndex.get(key); continue; }
    if (!source && sourceIndex.has(key)) { source = sourceIndex.get(key); continue; }
    if (!kind && kindIndex.has(key)) { kind = kindIndex.get(key); continue; }
    if (!term && termIndex.has(key)) term = termIndex.get(key);
  }
  for (const token of namePart.split(/[\s_\-.]+/)) {
    const key = norm(token);
    if (!grade && gradeIndex.has(key)) grade = gradeIndex.get(key);
    if (!source && sourceIndex.has(key)) source = sourceIndex.get(key);
    if (!kind && kindIndex.has(key)) kind = kindIndex.get(key);
    if (!term && termIndex.has(key)) term = termIndex.get(key);
  }
  if (m.grade) grade = gradeIndex.get(norm(m.grade)) || grade;
  if (m.source) source = sourceIndex.get(norm(m.source)) || source;
  if (m.kind) kind = kindIndex.get(norm(m.kind)) || kind;
  if (m.term) term = termIndex.get(norm(m.term)) || term;

  grade = grade || GRADES[GRADES.length - 1];
  source = source || SOURCES[SOURCES.length - 1];
  kind = kind || KINDS[KINDS.length - 1];
  term = term || TERMS[0];
  if (grade.id === 'projects') term = { id: 'none', name: '' };

  const stat = statSync(file);
  const title = (m.title || tidy(namePart)).trim() || namePart;

  books.push({
    id: `${grade.id}-${kind.id}-${hash(rel)}`,
    title,
    desc: m.desc || '',
    tags: Array.isArray(m.tags) ? m.tags : [],
    pages: m.pages || null,
    grade: grade.id, gradeName: grade.name,
    source: source.id, sourceName: source.name,
    kind: kind.id, kindName: kind.name,
    term: term.id, termName: term.name,
    file: rel,
    bytes: stat.size,
    date: m.date || dates.get(rel) || stat.mtime.toISOString().slice(0, 10)
  });
}

const collator = new Intl.Collator('ar');
// Abjad rank for the 00-x series prefixes (أ ب ج د هـ و ز): the Arabic
// alphabetical collator sorts ز before هـ and و, which would put the fourth
// per-platform file between P1 and P2. Rank the series explicitly instead.
const ABJAD = [['ا', 'أ', 'إ', 'آ'], ['ب'], ['ج'], ['د'], ['ه', 'هـ'], ['و'], ['ز']];
const abjadRank = (title) => {
  const m = /^00-([\u0621-\u064A])/.exec(title);
  if (!m) return -1;
  const i = ABJAD.findIndex((group) => group.includes(m[1]));
  return i < 0 ? -1 : i + 1;
};
const gradeOrder = new Map(GRADES.map((g, i) => [g.id, i]));
const kindOrder = new Map(KINDS.map((k, i) => [k.id, i]));
const sourceOrder = new Map(SOURCES.map((s, i) => [s.id, i]));
books.sort((a, b) =>
  (gradeOrder.get(a.grade) - gradeOrder.get(b.grade)) ||
  (kindOrder.get(a.kind) - kindOrder.get(b.kind)) ||
  (sourceOrder.get(a.source) - sourceOrder.get(b.source)) ||
  ((abjadRank(a.title) > 0 && abjadRank(b.title) > 0)
    ? (abjadRank(a.title) - abjadRank(b.title)) || collator.compare(a.title, b.title)
    : collator.compare(a.title, b.title)));

// المشاريع: فولدر لكل مشروع جوه files/projects/<اسم المشروع>/
// كل ملفات الفولدر بتتحسب مع المشروع، والاسم والوصف من project.json جوه الفولدر لو موجود.
function projectList() {
  const root = join(ROOT, 'files', 'projects');
  if (!existsSync(root)) return [];
  const out = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const dir = join(root, entry.name);
    const found = [];
    (function walkProject(d) {
      for (const f of readdirSync(d, { withFileTypes: true })) {
        if (f.name.startsWith('.')) continue;
        const full = join(d, f.name);
        if (f.isDirectory()) walkProject(full);
        else found.push(full);
      }
    })(dir);
    const rels = found.map(f => relative(ROOT, f).split(sep).join('/')).sort()
      .filter(r => !/(^|\/)project\.json$/.test(r));
    if (!rels.length) continue;
    const metaFile = join(dir, 'project.json');
    let m = {};
    if (existsSync(metaFile)) {
      try { m = JSON.parse(readFileSync(metaFile, 'utf8')); } catch { m = {}; }
    }
    const archives = rels.filter(r => /\.(zip|7z|tar|gz|tgz)$/i.test(r));
    const size = found.reduce((n, f) => n + statSync(f).size, 0);
    const commitDates = rels.map(r => dates.get(r)).filter(Boolean).sort();
    out.push({
      id: entry.name,
      name: entry.name,
      title: m.title || tidy(entry.name),
      desc: m.desc || '',
      tags: Array.isArray(m.tags) ? m.tags : [],
      files: (archives.length ? archives : rels).map(r => ({
        name: r.split('/').pop(),
        path: r,
        bytes: statSync(join(ROOT, r)).size
      })),
      count: rels.length,
      bytes: size,
      date: m.date || commitDates[commitDates.length - 1] || statSync(dir).mtime.toISOString().slice(0, 10)
    });
  }
  return out.sort((a, b) => collator.compare(a.name, b.name));
}

const used = (key) => new Set(books.map(b => b[key]));
const usedGrades = used('grade'), usedSources = used('source'), usedKinds = used('kind'), usedTerms = used('term');

const payload = {
  generatedAt: new Date().toISOString(),
  site: SITE,
  grades: GRADES.filter(g => usedGrades.has(g.id)).map(g => ({ id: g.id, name: g.name, order: gradeOrder.get(g.id) })),
  sources: SOURCES.filter(s => usedSources.has(s.id)).map(s => ({ id: s.id, name: s.name, order: sourceOrder.get(s.id) })),
  kinds: KINDS.filter(k => usedKinds.has(k.id)).map(k => ({ id: k.id, name: k.name, order: kindOrder.get(k.id) })),
  terms: TERMS.filter(t => usedTerms.has(t.id)).map((t, i) => ({ id: t.id, name: t.name, order: i })),
  allGrades: GRADES.map(g => ({ id: g.id, name: g.name })),
  books,
  projects: projectList()
};

// المهارات: skills/meta.json + zip لكل مهارة
try {
  const sp = join(ROOT, 'skills', 'meta.json');
  if (existsSync(sp)) {
    const sm = JSON.parse(readFileSync(sp, 'utf8'));
    payload.skillGroups = sm.groups || [];
    payload.skills = (sm.skills || []).map(x => {
      const abs = join(ROOT, x.file);
      return { ...x, bytes: existsSync(abs) ? statSync(abs).size : 0 };
    }).filter(x => x.bytes > 0);
  }
} catch (e) { console.error('skills:', e.message); }

writeFileSync(join(ROOT, 'library.json'), JSON.stringify(payload, null, 2) + '\n');
console.log(`library.json: ${books.length} ملف`);
for (const b of books) console.log(` ${b.gradeName} | ${b.sourceName} | ${b.kindName} | ${b.title}`);
