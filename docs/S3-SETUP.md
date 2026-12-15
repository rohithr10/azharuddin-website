# Amazon S3 storage — configuration for review

**Status: nothing has been created or changed in AWS.** This document is the
proposal. Everything below is for the AWS account owner to read, adjust and
apply. The website works today without any of it.

---

## 1. What the code does today

Uploaded images are stored in MongoDB and served by the website at
`/api/media/<id>.webp`. That is the URL saved in every page, article and
setting.

S3 support is now built in but **dormant**. It switches on only when both
`AWS_S3_BUCKET_NAME` and `AWS_REGION` are present in the environment. Until
then every upload continues to go to the database exactly as before.

When S3 is switched on:

- New uploads are written to the bucket; the database keeps only the metadata.
- Assets already in the database keep serving from the database. Nothing
  breaks, and no existing URL changes.
- `/api/media/<id>.webp` stays the canonical URL for **both** kinds of asset.
  The website reads the object from the bucket and streams it to the visitor.

That last point is the main design decision, and it is worth being explicit
about: **the bucket stays private and is never addressed directly by the
browser.** The alternative — public objects, or signed URLs — would mean every
stored reference had to change, every page would need URLs re-signed on each
request, and the bucket would be publicly listable or publicly readable. Keeping
the app in front of the bucket avoids all three. The trade-off is that image
requests pass through the website's server; responses carry
`cache-control: public, max-age=31536000, immutable`, so each image is fetched
once per visitor and then served from their browser cache and the CDN.

### Current deployment

The site is deployed on **Vercel**, not on AWS. That matters for one choice
below: Vercel cannot assume an IAM role, so it needs static access keys stored
as environment variables. If the site is ever moved to EC2, ECS, App Runner or
Lambda, delete those two variables and attach the IAM policy to the instance or
task role instead — the code already prefers the role when no keys are set.

---

## 2. Bucket to create

| Setting | Value |
| --- | --- |
| Name | `azharuddin-cms-media` (any name; it goes in `AWS_S3_BUCKET_NAME`) |
| Region | the region nearest the audience, e.g. `ap-south-1` (Mumbai) |
| Block Public Access | **All four settings ON** — the bucket must not be public |
| Bucket versioning | **Enabled** (recommended: an overwritten or deleted image can be restored) |
| Default encryption | SSE-S3 (`AES256`), or SSE-KMS if the account requires it |
| Object Ownership | Bucket owner enforced (ACLs disabled) |

Objects are laid out as:

```
cms-media/
├── gallery/        photographs shown on the Journey page
├── banners/        hero and footer background images
├── thumbnails/     article and featured images, plus every asset's thumbnail
├── pages/          images used inside page sections
├── categories/     category images
└── general/        anything uploaded without a specific purpose
```

Keys are generated from the asset's database id (`cms-media/gallery/<id>.webp`),
never from the uploaded filename, so no user-supplied text ever reaches a key. A
guard in `lib/storage.ts` rejects any key containing `..`, a leading `/`, a
double slash, or a character outside `[A-Za-z0-9_./-]`.

### Lifecycle rule (optional)

If versioning is enabled, add a rule to expire non-current versions after 90
days so old versions do not accumulate cost.

---

## 3. Bucket policy

A bucket policy is **not required** for the app to work — the IAM policy in the
next section is enough. The one below is worth applying anyway: it refuses any
request that is not encrypted in transit, which is a common audit requirement.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureTransport",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::azharuddin-cms-media",
        "arn:aws:s3:::azharuddin-cms-media/*"
      ],
      "Condition": { "Bool": { "aws:SecureTransport": "false" } }
    }
  ]
}
```

**Do not** add a statement granting `s3:GetObject` to `Principal: "*"`. The
website does not need it, and it would make every image publicly downloadable
and the prefix enumerable.

---

## 4. IAM permissions

Create a policy with exactly these permissions and nothing more. Replace the
bucket name in both ARNs.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadWriteCmsMediaObjects",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::azharuddin-cms-media/cms-media/*"
    },
    {
      "Sid": "ListCmsMediaPrefix",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::azharuddin-cms-media",
      "Condition": { "StringLike": { "s3:prefix": "cms-media/*" } }
    }
  ]
}
```

Notes on what is deliberately absent:

- No `s3:PutBucketPolicy`, `s3:CreateBucket`, `s3:PutBucketAcl` or any other
  bucket-configuration action. The application cannot alter the bucket's
  settings, and the migration script cannot create a bucket.
- No wildcard resource. Access is confined to the `cms-media/` prefix.
- `s3:ListBucket` is granted only because the migration script lists one key
  under `cms-media/` to confirm the bucket is reachable before it writes
  anything, and the condition confines even that to the prefix. It can be
  dropped after the migration if preferred; the website itself never lists the
  bucket.

Attach the policy to **either**:

- an IAM **role** — if the site runs on AWS compute. Nothing else to configure;
  the SDK finds the role automatically. This is the preferred option.
- an IAM **user** with programmatic access only — for Vercel, which is the
  current host. Generate one access key, store it as described below, and set a
  reminder to rotate it (90 days is a common policy).

---

## 5. CORS

**No CORS configuration is needed.** The browser never contacts the bucket: it
requests `/api/media/<id>.webp` from the website's own origin, and uploads go to
`/api/admin/upload` on that same origin. CORS applies only to cross-origin
browser requests, and there are none.

If a later change serves objects directly from the bucket or from a CloudFront
distribution, the minimum rule would be — with the real domains, not `*`:

```json
[
  {
    "AllowedOrigins": [
      "https://azharuddin.example.com",
      "https://www.azharuddin.example.com"
    ],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["Content-Length", "Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 6. Environment variables

Add these to the hosting platform's environment-variable settings (Vercel →
Project → Settings → Environment Variables). They are **never** committed to the
repository, and none of them is prefixed `NEXT_PUBLIC_`, so none is readable by
the browser.

| Variable | Required | Value |
| --- | --- | --- |
| `AWS_S3_BUCKET_NAME` | yes, to enable S3 | the bucket name |
| `AWS_REGION` | yes, to enable S3 | the bucket's region, e.g. `ap-south-1` |
| `AWS_ACCESS_KEY_ID` | only off AWS | the IAM user's access key id |
| `AWS_SECRET_ACCESS_KEY` | only off AWS | the IAM user's secret key |
| `AWS_S3_BASE_URL` | no | reserved for a future CDN domain; currently unused, because objects are streamed by the app rather than linked directly |

Setting only one of the bucket and the region leaves S3 **off** — a half-set
configuration silently falling back to the database is safer than a site that
cannot serve images.

Verify after deploying: open `/api/health`. The `mediaStorage` check reports
either `database`, or `S3` with the bucket, the region, and whether static keys
or an IAM role is in use. It never prints a key.

---

## 7. Migrating the existing images

Once the bucket exists and the variables are set, move the images already in
MongoDB:

```bash
npm run migrate:media                          # report only, writes nothing
npm run migrate:media -- --apply --keep-db-copy # upload, keep the database copy
# verify the site, then:
npm run migrate:media -- --apply                # clear the database copies
```

What the script guarantees:

- It **never creates or reconfigures a bucket**. If the bucket is unreachable it
  stops and says so.
- Each object is uploaded and its size read back from S3 before the database row
  is touched.
- `--keep-db-copy` leaves the bytes in MongoDB as a rollback. Running the script
  again without that flag clears them, but only for assets whose object is
  confirmed present in the bucket.
- If an upload fails the row is left unchanged and that image keeps serving from
  the database. Re-running retries only what is still pending.
- No URL changes, so no page, article or setting needs editing.

To roll back before the database copies are cleared: remove
`AWS_S3_BUCKET_NAME` and `AWS_REGION` from the environment and run
`db.media.updateMany({storage:'s3'}, {$set:{storage:'db'}})`. Every asset serves
from MongoDB again.

---

## 8. Cost

For a site of this size the storage itself is negligible — a few hundred
megabytes is cents a month. The cost that matters is request and transfer
volume, and because images are served through the app with a one-year immutable
cache header, each object is read from S3 rarely.

---

## 9. Checklist for the AWS account owner

- [ ] Bucket created, in the chosen region, with **all** public access blocked
- [ ] Versioning enabled; lifecycle rule for non-current versions (optional)
- [ ] Default encryption enabled
- [ ] `DenyInsecureTransport` bucket policy applied (optional but recommended)
- [ ] IAM policy created from §4, attached to a role (on AWS) or a user (Vercel)
- [ ] Access key generated and stored only in the hosting platform's environment
- [ ] Environment variables set, site redeployed
- [ ] `/api/health` reports `mediaStorage: S3` with the expected bucket
- [ ] One test upload in the CMS, visible on the site
- [ ] Migration run with `--keep-db-copy`, site verified, then finalised
