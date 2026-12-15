/**
 * Renames the editable page stored under the key `media` to `journey`.
 *
 * The public page and the CMS already fall back to the old key, so running
 * this is optional — it simply removes the fallback path. Nothing is written
 * without --apply.
 *
 *   npm run migrate:page-key           # report only
 *   npm run migrate:page-key -- --apply
 */
import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/azharuddin_next';
const APPLY = process.argv.includes('--apply');

const OLD_KEY = 'media';
const NEW_KEY = 'journey';

const Page = mongoose.model(
  'Page',
  new mongoose.Schema({}, { strict: false, timestamps: true })
);

async function run() {
  await mongoose.connect(MONGODB_URI);
  const host = MONGODB_URI.replace(/^[a-z+]+:\/\//i, '').replace(/^[^@/]*@/, '').split('/')[0];
  console.log(`Connected to ${host}`);

  const oldPage = await Page.findOne({ key: OLD_KEY });
  const newPage = await Page.findOne({ key: NEW_KEY });

  if (!oldPage) {
    console.log(`Nothing to do: no page with key "${OLD_KEY}".`);
    if (newPage) console.log(`The "${NEW_KEY}" page already exists.`);
    return;
  }

  if (newPage) {
    console.log(
      `Both "${OLD_KEY}" and "${NEW_KEY}" pages exist. The "${NEW_KEY}" page is the one the site uses;\n` +
        `the old record is left untouched so no content is lost. Delete it from the CMS if it is not needed.`
    );
    return;
  }

  console.log(`Will rename page "${OLD_KEY}" → "${NEW_KEY}" (title: ${oldPage.get('title') ?? '—'})`);

  if (!APPLY) {
    console.log('\nDry run. Re-run with --apply to write the change.');
    return;
  }

  await Page.updateOne({ _id: oldPage._id }, { $set: { key: NEW_KEY } });
  console.log('Done. The Gallery page now loads its header and introduction from the renamed record.');
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
