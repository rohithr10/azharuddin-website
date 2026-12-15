# Operations

For whoever maintains this site. The client-facing documents are [USER-GUIDE.md](USER-GUIDE.md)
and [HANDOVER.md](HANDOVER.md).

## What it is built from

| | |
| --- | --- |
| Framework | Next.js 15 (App Router), React 19 |
| Database | MongoDB with Mongoose 8 |
| Images | sharp on the server, canvas + react-easy-crop in the browser |
| Editor | TipTap, sanitised with sanitize-html |
| Auth | Signed JWT cookie (`jose`), passwords hashed with bcryptjs |
| Hosting | Vercel |

Routes are split into `app/(site)` for the public pages and `app/admin/(dashboard)` for the
Content Manager. Shared data access is in `lib/data.ts`, the schemas in `lib/models.ts`, and all
server actions in `app/admin/actions.ts`.

## Running it locally

```
npm install
cp .env.example .env.local      # then fill in the three values below
npm run seed                    # creates the admin user, categories, pages and demo articles
npm run dev
```

`npm run seed` creates the sign-in `admin` / `admin123` unless `ADMIN_USERNAME` and
`ADMIN_PASSWORD` are set. Change it before any site goes live.

**Point local development at a local database.** The seed and any cleanup script will happily
write to whatever `MONGODB_URI` names, including production:

```
MONGODB_URI="mongodb://localhost:27017/azharuddin_next"
```

**Never run `next build` while `next dev` is running.** They share the `.next` folder and the
dev server fails with module-not-found errors. Stop dev, `rm -rf .next`, then build.

## Environment variables

Required in every environment, local and hosted:

| Name | Notes |
| --- | --- |
| `MONGODB_URI` | Full connection string including credentials |
| `SESSION_SECRET` | Long random string; changing it signs everyone out |
| `NEXT_PUBLIC_SITE_URL` | Public origin, used for canonical URLs, sitemap and share links |

These are **not** read from `.env.local` in production — that file is never deployed. Set them in
the Vercel project settings for Production, Preview and Development.

## Checking a deployment

`GET /api/health` reports which variables are set, which database host it reached, how long the
connection took, and the collection counts. It hides credentials. It is the fastest way to
diagnose "Something went wrong — we could not load this page", which almost always means
`MONGODB_URI` is missing or the database is refusing the connection.

## MongoDB Atlas

- **Network access:** Vercel has no fixed outbound IPs, so the allow-list needs `0.0.0.0/0`.
  Security rests on the credentials, not the IP range.
- **Database user:** `readWrite` on the one database is enough.
- **Backups:** not available on the free tier. See [BACKUP-AND-RECOVERY.md](BACKUP-AND-RECOVERY.md).

## Deploying

Pushing to the connected branch builds and deploys automatically. `main` publishes to
production; other branches get preview URLs, which are protected by Vercel's own access check.

To roll back, promote the previous deployment from the Vercel dashboard — it is instant and does
not touch the database. Remember that a rollback restores *code*, not content.

## How images work

`lib/image-specs.ts` is the single source of truth for every size. Change a size there and the
upload pipeline, the crop frame and the on-screen guidance all follow.

The path a photo takes:

1. The browser crops it against the locked frame, at full resolution, and compresses it to stay
   under 4 MB — Vercel rejects request bodies above about 4.5 MB.
2. `lib/upload.ts` resizes with sharp (`cover`, attention-based crop for fixed sizes), sharpens
   lightly, then encodes WebP, stepping the quality down until the result is under 2 MB.
3. A 480 px thumbnail is generated alongside it, served from the same address with
   `?size=thumb`, and used by the CMS grids and the gallery cards.
4. A sha256 checksum is stored with the record. Uploading the same image twice for the same
   purpose reuses the existing asset instead of storing it again.
5. The bytes are stored in the `media` collection and served from `/api/media/<id>.webp` with a
   one-year immutable cache header.

Storing images in the database rather than on disk is deliberate: Vercel's filesystem is
read-only at runtime, so uploaded files would not survive a deployment.

**Amazon S3 is supported and dormant.** Setting `AWS_S3_BUCKET_NAME` and `AWS_REGION` switches
new uploads to the bucket; everything else stays the same, because `/api/media/<id>.webp`
remains the address of every image and the app streams the object itself from a private bucket.
`lib/storage.ts` holds the whole integration, `npm run migrate:media` moves existing images,
and `docs/S3-SETUP.md` has the bucket policy, the IAM policy and the review checklist. Nothing
in AWS is created by this repository. `/api/health` reports which storage is live.

**The Journey page is the unused part of the media library.** `getJourneyPhotos()` reads the
`media` collection directly — newest first, 18 a page — so there is no gallery model, no sync
and nothing to keep in step. A record is included when it is active, its URL is served by
`/api/media`, its bytes still exist (`storage: 's3'` or a `data` field), and its URL is **not**
among the keys of `getMediaUsage()` — the same set that draws the library's "In use" badge, so
a banner, an article picture or a page section never also appears in the gallery. The exclusion
is part of the query (`url: { $nin: usedUrls }`), so the count and the paging agree with the
tiles. Legacy `/uploads/...` rows and records that lost their bytes are skipped rather than
rendered as broken frames, and the grid drops any tile whose image still fails to load. The
caption is `Media.title`. Deleting an image in the library — or placing it somewhere — is what
takes it off the page, so the Journey page is deliberately *not* itself counted as usage in
`getMediaUsage()`; the page is `force-dynamic`, so a change of usage shows at once without a
revalidation call. The page is `/journey`; `/media` and `/gallery` redirect to it.
An earlier design stored a `galleryitems` collection; `npm run migrate:page-key` copies any
captions out of it, after which it can be dropped.

**Reuse.** `GET /api/admin/media` (admin session required) backs the Media Picker, which is
mounted by `components/admin/ImageField.tsx` and so appears on every image field in the CMS.
Reuse stores the same `/api/media/<id>.webp` URL in a second place — images are never copied.
`getMediaUsage()` scans articles, settings, pages and gallery entries, and
`deleteMediaAction` refuses to delete anything it finds there.

## Security

- `middleware.ts` guards every `/admin` route at the edge and redirects to the sign-in page.
- The session is a signed JWT in the `az_admin_session` cookie — httpOnly, sameSite, secure in
  production.
- Passwords are bcrypt hashes (cost 12). Repeated failed sign-ins are throttled.
- Article and page HTML is sanitised on save, so a pasted script cannot reach the public site.
- Uploads are restricted to JPG, PNG and WebP, and re-encoded by sharp rather than stored as sent.

## Known gaps

- No favicon, so browsers log a 404 for `/favicon.ico`. Add `app/icon.png` to fix.
- The contact form stores messages but sends no email notification.
- No analytics are installed.
- There is no automated test suite; verification so far has been manual.
