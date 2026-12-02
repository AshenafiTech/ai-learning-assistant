#!/usr/bin/env node
/**
 * Load library/content/*.json into the database (upsert by slug).
 *
 *   node --env-file=.env.local scripts/library/seed.mjs [--dry-run]
 *
 * Topics are ordered as in library/catalog.json; topics removed from the catalog are unpublished.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import LibraryItem from '../../models/LibraryItem.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const catalog = JSON.parse(readFileSync(path.join(backendRoot, 'library/catalog.json'), 'utf8'));
const contentDir = path.join(backendRoot, 'library/content');
const dryRun = process.argv.includes('--dry-run');

const order = new Map(catalog.topics.map((t, i) => [t.slug, i]));
const files = readdirSync(contentDir).filter(f => f.endsWith('.json'));

const items = files.map(file => JSON.parse(readFileSync(path.join(contentDir, file), 'utf8')))
    .filter(item => order.has(item.slug));

for (const item of items) {
    const problems = [];
    if (!item.notes?.en || !item.notes?.am) problems.push('notes');
    if ((item.cards?.en || []).length < 8) problems.push('cards');
    if ((item.quiz?.en || []).some(q => !q.options?.includes(q.correctAnswer))) problems.push('quiz answers');
    if (!item.source?.url || !item.source?.license) problems.push('attribution');
    if (problems.length) throw new Error(`${item.slug}: invalid ${problems.join(', ')}`);
}
console.log(`${items.length} topics validated`);
if (dryRun) process.exit(0);

await mongoose.connect(process.env.MONGODB_URI);
await LibraryItem.syncIndexes();
for (const item of items) {
    const { generated, ...fields } = item;
    await LibraryItem.updateOne(
        { slug: item.slug },
        { $set: { ...fields, order: order.get(item.slug), published: true } },
        { upsert: true }
    );
}
const unpublished = await LibraryItem.updateMany(
    { slug: { $nin: items.map(i => i.slug) } },
    { $set: { published: false } }
);
console.log(`Seeded ${items.length} topics; unpublished ${unpublished.modifiedCount}`);
await mongoose.disconnect();
