/**
 * Exam prep tracks: the driver's license theory test and university exit exams by department.
 *
 * Each track lives in prep/<id>/: track.json (units → skills, mock exam format, daily goal) and
 * questions.json (the bank). Every folder with a track.json is loaded. In the bank the FIRST option
 * is the correct one; options are shuffled when a quiz is made. `image` names a picture the app draws
 * (road signs). Questions are drafts until a qualified reviewer has checked them (track.review).
 *
 * track.exam is "driving" or "exit"; exit tracks name their department (the key saved on the
 * profile, frontend src/lib/departments.js) and use the id exit-<department>. track.languages lists
 * the languages the questions are written in: the exit exam is sat in English, so its banks are
 * English only (titles are always in English and Amharic, since they are part of the app's UI).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const LANGS = ['en', 'am'];
export const EXAMS = ['driving', 'exit'];

// Pictures the app can draw (frontend: src/components/prep/RoadSign.jsx)
export const IMAGES = new Set([
    'no-entry', 'stop', 'give-way', 'warn-bend-right', 'warn-pedestrian-crossing', 'warn-roundabout',
    'warn-crossroads', 'warn-road-narrows', 'no-overtaking', 'speed-limit-60', 'no-parking', 'no-stopping',
    'keep-right', 'ahead-only', 'one-way', 'hospital', 'light-amber', 'light-red', 'marking-solid',
    'marking-zebra', 'warning-triangle',
]);

const read = (track, file) => JSON.parse(readFileSync(path.join(here, track, file), 'utf8'));
const hasText = (value, langs = LANGS) => langs.every((lang) => typeof value?.[lang] === 'string' && value[lang].trim());

/** The languages a track's questions are written in. */
export const trackLanguages = (track) => (Array.isArray(track.languages) && track.languages.length ? track.languages : LANGS);

/** Throws with every problem found, so a bad edit to the content fails fast (and in tests). */
export const validateTrack = (track, questions) => {
    const problems = [];
    const langs = trackLanguages(track);
    if (!langs.every((lang) => LANGS.includes(lang)) || !langs.includes('en')) problems.push(`languages must include en (and only en, am)`);
    if (!EXAMS.includes(track.exam)) problems.push(`exam must be one of ${EXAMS.join(', ')}`);
    if (track.exam === 'exit' && (!track.department || track.id !== `exit-${track.department}`)) {
        problems.push('exit tracks need a department and the id exit-<department>');
    }
    if (!hasText(track.title) || !hasText(track.subtitle)) problems.push('track title and subtitle need en and am');
    for (const unit of track.units) {
        if (!hasText(unit.title)) problems.push(`${unit.id}: unit title needs en and am`);
        for (const skill of unit.skills) if (!hasText(skill.title)) problems.push(`${unit.id}/${skill.id}: skill title needs en and am`);
    }
    if (!(track.mock?.questions > 0) || !(track.mock?.minutes > 0)) problems.push('mock needs questions and minutes');
    if (track.mock?.passMark != null && !(track.mock.passMark > 0 && track.mock.passMark <= 100)) problems.push('mock passMark must be 1-100 or null');
    const units = new Map(track.units.map((u) => [u.id, new Set(u.skills.map((s) => s.id))]));
    const ids = new Set();
    for (const q of questions) {
        const where = q.id || '(no id)';
        if (ids.has(q.id)) problems.push(`${where}: duplicate id`);
        ids.add(q.id);
        if (!units.has(q.unit)) problems.push(`${where}: unknown unit ${q.unit}`);
        else if (!units.get(q.unit).has(q.skill)) problems.push(`${where}: unknown skill ${q.skill}`);
        if (!hasText(q.question, langs)) problems.push(`${where}: question needs ${langs.join(' and ')}`);
        if (!hasText(q.explanation, langs)) problems.push(`${where}: explanation needs ${langs.join(' and ')}`);
        if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every((o) => hasText(o, langs))) {
            problems.push(`${where}: needs 4 options in ${langs.join(' and ')}`);
        } else {
            for (const lang of langs) {
                if (new Set(q.options.map((o) => o[lang].trim())).size !== 4) problems.push(`${where}: duplicate ${lang} options`);
            }
        }
        if (q.image && !IMAGES.has(q.image)) problems.push(`${where}: unknown image ${q.image}`);
        if (!['easy', 'medium', 'hard'].includes(q.difficulty)) problems.push(`${where}: bad difficulty`);
    }
    for (const [unit, skills] of units) {
        for (const skill of skills) {
            if (!questions.some((q) => q.unit === unit && q.skill === skill)) problems.push(`${unit}/${skill}: no questions`);
        }
    }
    if (problems.length) throw new Error(`Prep track ${track.id} is invalid:\n${problems.join('\n')}`);
};

const load = (id) => {
    const track = read(id, 'track.json');
    const questions = read(id, 'questions.json');
    validateTrack(track, questions);
    const byId = new Map(questions.map((q) => [q.id, q]));
    return { ...track, questions, byId };
};

export const TRACKS = Object.fromEntries(
    readdirSync(here, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && existsSync(path.join(here, entry.name, 'track.json')))
        .map((entry) => {
            const track = load(entry.name);
            if (track.id !== entry.name) throw new Error(`Prep track in prep/${entry.name} has id ${track.id}`);
            return [track.id, track];
        })
);

/** The exit exam track for a department, if one has been written. */
export const exitTrackFor = (department) => (department ? TRACKS[`exit-${department}`] || null : null);

export const getTrack = (id) => TRACKS[id] || null;

export const pick = (field, lang) => field?.[lang] || field?.en || '';
export const languageOf = (value) => (value === 'am' ? 'am' : 'en');
