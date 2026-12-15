# Backup and recovery

Read this once, act on the checklist at the end, and you will not need it again.

## Where the content actually lives

Everything you type or upload is stored in **one MongoDB Atlas database**. Nothing of value is
stored in the website's code.

| Stored there | What it holds |
| --- | --- |
| `articles` | Every journal article, published and draft |
| `pages` | About Me, My Views, Gallery, Contact, Journal |
| `settings` | Site name, homepage wording, social links, footer |
| `categories` | The journal filters and the gallery collections |
| `media` | **The image files themselves**, as data |
| `galleryitems` | The Gallery: each photograph's caption, collection, order and whether it is shown |
| `messages` | Contact form enquiries |
| `users` | The Content Manager sign-in |

The detail that matters: **uploaded photographs are stored inside the database, not as files on
a disk.** A database backup therefore contains the images too — and losing the database loses
the images with it. There is no second copy anywhere.

(If the site is later switched to Amazon S3 storage — see `docs/S3-SETUP.md` — the images live
in the bucket instead, and a backup then means *both* a database dump and the bucket. The
`galleryitems` and `media` records still have to be backed up either way, because they hold the
captions, descriptions and ordering.)

## Keep your own originals

The website stores a resized, cropped copy of each photograph — around 2 MB at most. The
original full-resolution file is never kept.

**Keep every original photograph on your own computer or cloud drive**, organised so you can
find it again. If an image is ever lost from the site, re-uploading your original is by far the
quickest fix.

## Switch on database backups

In MongoDB Atlas, open the cluster and check **Backup**.

- On the free (M0) tier there are **no backups at all**. If the content matters — and it does —
  move to a paid tier, where continuous backups and point-in-time restore are included.
- On a paid tier, confirm backups are enabled and note the retention period, so you know how far
  back you can go.
- Record the answer here: **Backups enabled: ______  Retention: ______**

Without this, a mistaken deletion is permanent. There is no undo in the Content Manager, and no
recycle bin.

## Taking your own copy

A monthly copy you hold yourself protects against losing the Atlas account itself. From a
computer with the database tools installed:

```
mongodump --uri "<the MONGODB_URI value>" --out backup-YYYY-MM-DD
```

Keep the folder somewhere safe. To restore it to an empty database:

```
mongorestore --uri "<the MONGODB_URI value>" backup-YYYY-MM-DD
```

Both commands use the connection string, which is a secret — do not paste it into a shared
document or a chat.

## If something is deleted by accident

1. **Stop making changes.** Every further edit shortens what a restore can recover.
2. In Atlas, open **Backup** and restore to a moment just before the deletion. Restore into a
   **new** database first and check the content, rather than overwriting the live one.
3. If backups were not switched on, a recently deleted *image* can sometimes still be recovered
   from the website's own cache if it was viewed recently. Text content cannot.
4. Re-upload from your own originals if recovery is not possible.

## A warning for whoever develops the site

The developer's local settings file can point at the **live** database. When it does, testing on
a laptop changes the real website, and a cleanup script can delete real content.

Local development should use a local database:

```
MONGODB_URI="mongodb://localhost:27017/azharuddin_next"
```

This is not a theoretical risk. It has already caused images to be lost from this site once.

## Checklist

- [ ] Atlas backups switched on, retention noted above
- [ ] Original photographs kept on the owner's own computer or cloud drive
- [ ] One manual copy taken and stored safely
- [ ] Restore tried once, into a new database, so the steps are known to work
- [ ] Local development confirmed to use a local database, not the live one
