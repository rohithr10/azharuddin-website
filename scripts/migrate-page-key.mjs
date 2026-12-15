/**
 * Brings the editable page behind /journey up to date.
 *
 *   1. Renames the page stored under the old key `media` to `journey`.
 *   2. Replaces the old "Features, talks and appearances" wording with the
 *      Journey wording — but only where it is still the original text, so any
 *      wording written in the CMS is left alone.
 *   3. Clears the two leftover Media text sections, which the Journey page no
 *      longer renders.
 *   4. Copies any caption written on the old gallery records into the media
 *      library, which is where captions live now.
 *
 * Nothing is written without --apply.
 *
 *   npm run migrate:page-key            # report what would change
 *   npm run migrate:page-key -- --apply
 */
import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/azharuddin_next';
const APPLY = process.argv.includes('--apply');

const OLD_KEY = 'media';
const NEW_KEY = 'journey';

/** The wording this script is allowed to overwrite. */
const LEGACY = {
  eyebrow: ['Media', 'Gallery'],
  title: ['Features, talks and appearances'],
  intro: ['Selected coverage, conversations and public appearances.'],
};

const JOURNEY = {
  eyebrow: 'Journey',
  title: 'Moments along the way',
  intro: 'A photographic record of the people, places and occasions that have shaped the work.',
};

const loose = { strict: false, timestamps: true };
const Page = mongoose.model('Page', new mongoose.Schema({}, loose));
const Media = mongoose.model('Media', new mongoose.Schema({}, loose));
const GalleryItem = mongoose.model('GalleryItem', new mongoose.Schema({}, loose));

/**
 * Captions used to live on gallery records. The Journey page now reads them
 * from the media library, so anything already written is copied across — but
 * never over a caption that the library already has.
 */
async function moveCaptionsIntoTheLibrary() {
  const items = await GalleryItem.find({
    $or: [{ title: { $nin: ['', null] } }, { description: { $nin: ['', null] } }],
  }).lean();
  if (items.length === 0) return 0;

  let moved = 0;
  for (const item of items) {
    const media = await Media.findById(item.media);
    if (!media) continue;

    const update = {};
    if (item.title && !media.get('title')) update.title = item.title;
    if (item.description && !media.get('alt')) update.alt = item.description;
    if (Object.keys(update).length === 0) continue;

    console.log(
      `  caption "${update.title ?? item.title}" → media library record ${media._id}` +
        (APPLY ? '' : ' (dry run)')
    );
    if (APPLY) await Media.updateOne({ _id: media._id }, { $set: update });
    moved += 1;
  }
  return moved;
}

async function run() {
  await mongoose.connect(MONGODB_URI);
  const host = MONGODB_URI.replace(/^[a-z+]+:\/\//i, '').replace(/^[^@/]*@/, '').split('/')[0];
  console.log(`Connected to ${host}\n`);

  const newPage = await Page.findOne({ key: NEW_KEY });
  const oldPage = await Page.findOne({ key: OLD_KEY });
  const target = newPage ?? oldPage;

  if (!target) {
    console.log(`No page is stored under "${OLD_KEY}" or "${NEW_KEY}".`);
    console.log('Nothing to do — the Journey page is using its built-in wording.');
    return;
  }

  if (newPage && oldPage) {
    console.log(
      `Both a "${OLD_KEY}" and a "${NEW_KEY}" page exist. The "${NEW_KEY}" one is what the site\n` +
        'uses; the old record is left untouched so no content is lost.\n'
    );
  }

  const changes = {};
  if (target.get('key') !== NEW_KEY) changes.key = NEW_KEY;

  for (const [field, replaceable] of Object.entries(LEGACY)) {
    const current = (target.get(field) ?? '').trim();
    if (current === JOURNEY[field]) continue;
    if (!current || replaceable.includes(current)) {
      changes[field] = JOURNEY[field];
    } else {
      console.log(`Keeping your own ${field}: "${current}"`);
    }
  }

  const sections = target.get('sections') ?? [];
  const clearSections = sections.length > 0 && sections.every((s) => !s?.image);
  if (clearSections) changes.sections = [];

  if (Object.keys(changes).length === 0) {
    console.log('The page is already up to date.');
    return;
  }

  console.log('\nWould change:');
  for (const [field, value] of Object.entries(changes)) {
    const before = field === 'sections' ? `${sections.length} text section(s)` : target.get(field) || '(empty)';
    const after = field === 'sections' ? 'none' : value;
    console.log(`  ${field}: "${before}" → "${after}"`);
  }

  if (!APPLY) {
    console.log('\nDry run. Re-run with --apply to write these changes.');
    return;
  }

  await Page.updateOne({ _id: target._id }, { $set: changes });
  console.log('\nDone. Reload /journey to see the new wording.');
}

async function main() {
  await run();

  const moved = await moveCaptionsIntoTheLibrary();
  if (moved > 0) {
    console.log(
      `\n${moved} caption(s) ${APPLY ? 'copied into' : 'would be copied into'} the media library.`
    );
    console.log(
      'The old `galleryitems` collection is no longer read by the site. Nothing is deleted\n' +
        'here; drop it yourself once you are happy the captions came across.'
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
