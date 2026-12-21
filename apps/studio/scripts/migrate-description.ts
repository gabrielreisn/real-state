/**
 * One-off: moves each listing's old structured `description` into the rich-text `body` and the
 * `notes` field. Run from apps/studio with your Sanity login (no token needed):
 *
 *   pnpm exec sanity exec scripts/migrate-description.ts --with-user-token -- --dataset development
 *       dry run: reports what would change
 *   … -- --dataset development --write
 *       step 1: fills `body` and `notes`, keeps `description` (the live website still reads it)
 *   … -- --dataset development --write --unset-legacy
 *       step 2, after the website that reads `body` is deployed: removes `description`
 *
 * Never overwrites a `body` or `notes` an editor already wrote. Drafts are migrated too. Each
 * write run saves the original descriptions to import/.cache/ (git-ignored) first.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getCliClient } from 'sanity/cli';
import { blocksFromLegacy, type LegacyDescription, notesFromList } from '../lib/description-blocks';

const args = process.argv.slice(2);
const dataset = args.includes('--dataset') ? args[args.indexOf('--dataset') + 1] : undefined;
const write = args.includes('--write');
const unsetLegacy = args.includes('--unset-legacy');
if (!dataset) throw new Error('Pass --dataset development or --dataset production.');

// getCliClient ignores a `dataset` option and uses sanity.cli.ts's dataset, so override it here.
const client = getCliClient({ apiVersion: '2025-02-19' }).withConfig({ dataset, perspective: 'raw', useCdn: false });
console.log(`Dataset: ${client.config().dataset}`);

type Row = { _id: string; _rev: string; description: LegacyDescription; hasBody: boolean; hasNotes: boolean };
const rows = await client.fetch<Row[]>(
  `*[_type == "property" && defined(description)]{ _id, _rev, description, "hasBody": count(body) > 0, "hasNotes": defined(notes) && notes != "" }`,
);

const plan = rows.map((row) => {
  const body = row.hasBody ? null : blocksFromLegacy(row.description);
  const notes = row.hasNotes ? null : notesFromList(row.description.disclaimers);
  return { row, body: body?.length ? body : null, notes: notes || null };
});

const fills = plan.filter((item) => item.body || item.notes);
console.log(`${dataset}: ${rows.length} listings still have the old description.`);
console.log(`  ${plan.filter((item) => item.body).length} get a rich-text body, ${plan.filter((item) => item.notes).length} get notes.`);
console.log(`  ${plan.filter((item) => item.row.hasBody).length} already had a body (left as is).`);
if (unsetLegacy) console.log(`  The old description is removed from all ${rows.length}.`);

const sample = fills.find((item) => item.body && item.body.length > 4);
if (sample) {
  console.log(`\nExample, ${sample.row._id}:`);
  for (const block of sample.body!.slice(0, 8)) console.log(`  [${block.listItem ?? block.style}] ${block.children[0].text.slice(0, 90)}`);
  if (sample.notes) console.log(`  [notes] ${sample.notes.slice(0, 90)}`);
}

if (!write) {
  console.log('\nDry run: nothing was written. Add --write to apply.');
} else {
  const backupDir = path.join(import.meta.dirname, '..', 'import', '.cache');
  mkdirSync(backupDir, { recursive: true });
  const backup = path.join(backupDir, `description-backup-${dataset}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(backup, JSON.stringify(rows.map(({ _id, description }) => ({ _id, description })), null, 2));
  console.log(`\nBackup of the old descriptions: ${backup}`);

  const targets = unsetLegacy ? plan : fills;
  for (let start = 0; start < targets.length; start += 50) {
    const transaction = client.transaction();
    for (const { row, body, notes } of targets.slice(start, start + 50)) {
      transaction.patch(row._id, (patch) => {
        let next = patch.ifRevisionId(row._rev);
        if (body) next = next.set({ body });
        if (notes) next = next.set({ notes });
        if (unsetLegacy) next = next.unset(['description']);
        return next;
      });
    }
    await transaction.commit({ visibility: 'async' });
    console.log(`  ${Math.min(start + 50, targets.length)}/${targets.length} saved`);
  }
  console.log('Done.');
}
