/**
 * Exam prep tracks (for now: the driver's license theory test).
 *
 * Each track lives in prep/<id>/: track.json (units → skills, mock exam format, daily goal) and
 * questions.json (the bank, in English and Amharic). In the bank the FIRST option is the correct
 * one; options are shuffled when a quiz is made. `image` names a picture the app draws (road signs).
 * Questions are drafts until a qualified reviewer has checked them (track.review).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const LANGS = ['en', 'am'];

// Pictures the app can draw (frontend: src/components/prep/RoadSign.jsx)
export const IMAGES = new Set([
    'no-entry', 'stop', 'give-way', 'warn-bend-right', 'warn-pedestrian-crossing', 'warn-roundabout',
    'warn-crossroads', 'warn-road-narrows', 'no-overtaking', 'speed-limit-60', 'no-parking', 'no-stopping',
    'keep-right', 'ahead-only', 'one-way', 'hospital', 'light-amber', 'light-red', 'marking-solid',
    'marking-zebra', 'warning-triangle',
]);

const read = (track, file) => JSON.parse(readFileSync(path.join(here, track, file), 'utf8'));
const hasText = (value) => LANGS.every((lang) => typeof value?.[lang] === 'string' && value[lang].trim());

/** Throws with every problem found, so a bad edit to the content fails fast (and in tests). */
export const validateTrack = (track, questions) => {
    const problems = [];
    const units = new Map(track.units.map((u) => [u.id, new Set(u.skills.map((s) => s.id))]));
    const ids = new Set();
    for (const q of questions) {
        const where = q.id || '(no id)';
        if (ids.has(q.id)) problems.push(`${where}: duplicate id`);
        ids.add(q.id);
        if (!units.has(q.unit)) problems.push(`${where}: unknown unit ${q.unit}`);
        else if (!units.get(q.unit).has(q.skill)) problems.push(`${where}: unknown skill ${q.skill}`);
        if (!hasText(q.question)) problems.push(`${where}: question needs en and am`);
        if (!hasText(q.explanation)) problems.push(`${where}: explanation needs en and am`);
        if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(hasText)) {
            problems.push(`${where}: needs 4 options in en and am`);
        } else {
            for (const lang of LANGS) {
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

export const TRACKS = { driving: load('driving') };

export const getTrack = (id) => TRACKS[id] || null;

export const pick = (field, lang) => field?.[lang] || field?.en || '';
export const languageOf = (value) => (value === 'am' ? 'am' : 'en');
