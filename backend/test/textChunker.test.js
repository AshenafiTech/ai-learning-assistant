import { describe, it, expect } from 'vitest';
import { chunkText, findRelevantChunks } from '../utils/textChunker.js';
import { dayKey, isValidTimezone } from '../utils/day.js';

const words = (word, n) => Array(n).fill(word).join(' ');
const text = [
    `Intro to programming. ${words('filler', 80)}`,
    `Python lists are mutable sequences. ${words('lorem', 200)}`,
    `Recursion is when a function calls itself. ${words('ipsum', 300)}`,
    `Dictionaries map keys to values. ${words('dolor', 250)}`,
].join('\n\n');

describe('textChunker', () => {
    const chunks = chunkText(text, 500, 50);

    it('splits text into bounded chunks', () => {
        expect(chunks.length).toBeGreaterThan(1);
        for (const c of chunks) expect(c.content.split(/\s+/).length).toBeLessThanOrEqual(560);
    });

    it('ranks the chunk that mentions the query first', () => {
        const [best] = findRelevantChunks(chunks, 'What is recursion?', 2);
        expect(best.content).toMatch(/Recursion is when/);
    });

    it("doesn't crash on regex characters and falls back when nothing matches", () => {
        expect(findRelevantChunks(chunks, 'c++ (pointers) [x]*', 2)).toHaveLength(2);
        expect(findRelevantChunks(chunks, 'quantum chromodynamics', 2)).toHaveLength(2);
    });
});

describe('day helpers', () => {
    it('validates time zones and formats days in them', () => {
        expect(isValidTimezone('Africa/Addis_Ababa')).toBe(true);
        expect(isValidTimezone('Mars/Olympus')).toBe(false);
        const instant = new Date('2026-01-01T22:30:00Z');
        expect(dayKey('UTC', instant)).toBe('2026-01-01');
        expect(dayKey('Africa/Addis_Ababa', instant)).toBe('2026-01-02'); // UTC+3
        expect(dayKey('Not/AZone', instant)).toBe('2026-01-01');
    });
});
