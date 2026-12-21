#!/usr/bin/env node
// يبني library.json من ملفات الـPDF الموجودة في المستودع.
// مفيش أي قايمة تتحرر بالإيد: مكان الملف هو اللي بيحدد سنته وقسمه.
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git', 'node_modules', '.github', 'scripts', '.vscode']);

const SITE = {
  title: 'ملفاتي',
  subtitle: 'كل الكتب والمذكرات في مكان واحد',
  repo: process.env.GITHUB_REPOSITORY || ''
};

const GRADES = [
  { id: 'p4',    name: 'رابعة ابتدائي',  aliases: ['p4', 'grade4', 'رابعة', 'رابعة ابتدائي', 'رابعة إبتدائي'] },
  { id: 'p5',    name: 'خامسة ابتدائي',  aliases: ['p5', 'grade5', 'خامسة', 'خامسة ابتدائي'] },
  { id: 'p6',    name: 'سادسة ابتدائي',  aliases: ['p6', 'grade6', 'سادسة', 'سادسة ابتدائي'] },
  { id: 'prep1', name: 'أولى إعدادي',    aliases: ['prep1', 'prep-1', 'grade7', 'اولى اعدادي', 'أولى إعدادي', 'اولي اعدادي', 'أولي إعدادي'] },
  { id: 'prep2', name: 'تانية إعدادي',   aliases: ['prep2', 'prep-2', 'grade8', 'تانية اعدادي', 'ثانية إعدادي', 'تانيه اعدادي'] },
  { id: 'prep3', name: 'تالتة إعدادي',   aliases: ['prep3', 'prep-3', 'grade9', 'تالتة اعدادي', 'ثالثة إعدادي'] },
  { id: 'sec1',  name: 'أولى ثانوي',     aliases: ['sec1', 'sec-1', 'grade10', 'اولى ثانوي', 'أولى ثانوي'] },
  { id: 'sec2',  name: 'تانية ثانوي',    aliases: ['sec2', 'sec-2', 'grade11', 'تانية ثانوي', 'ثانية ثانوي'] },
  { id: 'bac1',  name: 'أولى بكالوريا',  aliases: ['bac1', 'bac-1', 'اولى بكالوريا', 'أولى بكالوريا', 'بكالوريا 1'] },
  { id: 'bac2',  name: 'تانية بكالوريا', aliases: ['bac2', 'bac-2', 'تانية بكالوريا', 'ثانية بكالوريا', 'بكالوريا 2'] },
  { id: 'other', name: 'ملفات عامة',     aliases: ['other', 'misc', 'عام', 'عامة', 'ملفات'] }
];

const SECTIONS = [
  { id: 'sharh',     name: 'شرح',              aliases: ['sharh', 'شرح', 'explain', 'book'] },
  { id: 'karasa',    name: 'كراسة الحصة',      aliases: ['karasa', 'كراسه', 'كراسة', 'كراسة الحصة', 'كراسه الحصه', 'workbook', 'classwork'] },
  { id: 'hal',       name: 'حل وإجابات',       aliases: ['hal', 'حل', 'اجابات', 'إجابات', 'solutions', 'answers'] },
  { id: 'morag3a',   name: 'مراجعة',           aliases: ['morag3a', 'moragaa', 'مراجعة', 'revision', 'review'] },
  { id: 'emtehanat', name: 'امتحانات وتقييمات', aliases: ['emtehanat', 'امتحانات', 'تقييمات', 'exams', 'tests'] },
  { id: 'molakhas',  name: 'ملخصات',           aliases: ['molakhas', 'ملخص', 'ملخصات', 'summary', 'summaries'] },
  { id: 'tamarin',   name: 'تمارين',           aliases: ['tamarin', 'تمارين', 'exercises', 'practice'] },
  { id: 'other',     name: 'ملفات تانية',      aliases: ['other', 'متنوع', 'اخرى', 'أخرى'] }
];

const norm = s => String(s).toLowerCase()
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[\s_\-.,()[\]]+/g, ' ').trim();

const gradeIndex = new Map();
GRADES.forEach(g => g.aliases.forEach(a => gradeIndex.set(norm(a), g)));
const sectionIndex = new Map();
SECTIONS.forEach(s => s.aliases.forEach(a => sectionIndex.set(norm(a), s)));

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== '_demo') walk(full, out); }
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

const GENERIC = new Set(['book','books','file','files','pdf','solutions','solution','answers','summary','summaries','revision','review','exams','exam','tests','sharh','hal','morag3a','molakhas','شرح','حل','مراجعة','ملخص','ملف','ملفات','اجابات','امتحانات']);

function tidy(s) {
  return String(s).replace(/[_\-]+/g, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').trim();
}

// عنوان الكتاب = اسم الملف من غير بادئة السنة/القسم لو البادئة مكررة ومش مفيدة.
function cleanTitle(name, grade, section) {
  const raw = tidy(name.replace(/\.pdf$/i, ''));
  const gid = grade && grade.id, sid = section && section.id;
  const prefixes = [
    gid && sid && `${gid}[\\s_\\-.]*${sid}`, sid && gid && `${sid}[\\s_\\-.]*${gid}`,
    gid, sid
  ].filter(Boolean);
  let out = raw;
  for (let pass = 0; pass < 2; pass++) {
    for (const p of prefixes) {
      const m = out.match(new RegExp('^' + p + '[\\s_\\-.]+', 'i'));
      if (!m) continue;
      const rest = tidy(out.slice(m[0].length));
      if (rest.length >= 4 && !GENERIC.has(rest.toLowerCase())) { out = rest; break; }
    }
  }
  return out || (section && section.name) || 'ملف';
}

function sidecarFor(file) {
  const jsonPath = file.replace(/\.pdf$/i, '.json');
  if (existsSync(jsonPath)) {
    try { return JSON.parse(readFileSync(jsonPath, 'utf8')); } catch { return {}; }
  }
  return {};
}

const dates = lastCommitDates();
const files = walk(ROOT).sort();
const books = [];

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const segments = rel.split('/');
  const namePart = segments.pop().replace(/\.pdf$/i, '');
  const meta = sidecarFor(file);

  let grade = null, section = null;
  for (const seg of segments) {
    const key = norm(seg);
    if (!grade && gradeIndex.has(key)) grade = gradeIndex.get(key);
    else if (!section && sectionIndex.has(key)) section = sectionIndex.get(key);
  }
  for (const token of namePart.split(/[\s_\-.]+/)) {
    const key = norm(token);
    if (!grade && gradeIndex.has(key)) grade = gradeIndex.get(key);
    if (!section && sectionIndex.has(key)) section = sectionIndex.get(key);
  }
  if (meta.grade) grade = gradeIndex.get(norm(meta.grade)) || grade;
  if (meta.section) section = sectionIndex.get(norm(meta.section)) || section;
  if (!grade) grade = GRADES[GRADES.length - 1];
  if (!section) section = SECTIONS[SECTIONS.length - 1];

  const stat = statSync(file);
  const title = (meta.title || cleanTitle(namePart, grade, section)).trim();

  books.push({
    id: `${grade.id}-${section.id}-${hash(rel)}`,
    title,
    desc: meta.desc || '',
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    pages: meta.pages || null,
    grade: grade.id,
    gradeName: grade.name,
    section: section.id,
    sectionName: section.name,
    file: rel,
    bytes: stat.size,
    date: meta.date || dates.get(rel) || stat.mtime.toISOString().slice(0, 10)
  });
}

const collator = new Intl.Collator('ar');
const gradeOrder = new Map(GRADES.map((g, i) => [g.id, i]));
const sectionOrder = new Map(SECTIONS.map((s, i) => [s.id, i]));
books.sort((a, b) =>
  (gradeOrder.get(a.grade) - gradeOrder.get(b.grade)) ||
  (sectionOrder.get(a.section) - sectionOrder.get(b.section)) ||
  collator.compare(a.title, b.title));

const usedGrades = new Set(books.map(b => b.grade));
const usedSections = new Set(books.map(b => b.section));

const payload = {
  generatedAt: new Date().toISOString(),
  site: SITE,
  grades: GRADES.filter(g => usedGrades.has(g.id)).map(g => ({ id: g.id, name: g.name, order: gradeOrder.get(g.id) })),
  sections: SECTIONS.filter(s => usedSections.has(s.id)).map(s => ({ id: s.id, name: s.name, order: sectionOrder.get(s.id) })),
  allGrades: GRADES.map(g => ({ id: g.id, name: g.name })),
  books
};

writeFileSync(join(ROOT, 'library.json'), JSON.stringify(payload, null, 2) + '\n');
console.log(`library.json: ${books.length} ملف`);
if (books.length) {
  console.log('أول ملف:', books[0].grade, books[0].section, '—', books[0].title);
  console.log('آخر ملف:', books[books.length - 1].grade, books[books.length - 1].section, '—', books[books.length - 1].title);
}
