# What was delivered

Version v0.1. Use this to confirm the work against what was asked, and as the record of what was
checked before handover.

## The website

| Page | Contents |
| --- | --- |
| Home | Banner with name and status wording, featured story, journal rail, philosophy band, About block, footer |
| About Me | Introduction, body text and alternating image sections |
| My Views | Introduction and viewpoint cards |
| Journal | Every article, filterable by category |
| Article page | Title band, full-width photograph, article, share links, previous/next |
| Journey | Every photograph in the Media Library that is not used elsewhere on the site, searchable, each one opening full screen over a frosted backdrop |
| Contact | Contact form, writing to the Content Manager |

Navigation is exactly: About Me · My Views · Journal · Journey · Contact.
(The Journey page is at `/journey`; `/media` and `/gallery` both redirect to it, so no link breaks.)

Also included: search across the journal, page titles and descriptions for search engines,
Open Graph tags for link previews, a sitemap and a robots file.

## The Content Manager

- Journal articles — unlimited, published or draft, with an editable date per article
- Categories — add, rename, remove
- Media library — bulk upload with cropping, search, filtering, titles and descriptions, and
  reuse of any image anywhere through **Choose from Media Library**
- Journey — every photograph in the Media Library that is not used elsewhere is on the page
  automatically; the library's Title field is the caption, and deleting an image there — or
  using it on a page — takes it off the page
- Status — the homepage banner image and the wording over it
- Featured story — pick one, or follow the newest published article
- Website pages — every page except the homepage, each stored in and read from the database
- Settings — site name, About block, footer, social links, images, password
- Messages — contact form enquiries

Every image slot is editable, and each is cropped to a fixed size so the layout cannot be broken
by an odd-shaped photograph.

## Checked before handover

| Area | What was verified |
| --- | --- |
| Sign-in | Correct and incorrect passwords, protected pages redirect when signed out |
| Articles | Create, edit, publish, draft, delete; article date appears on the site |
| Pages | Each page edited from the Content Manager and confirmed on the site |
| Status | Banner image and wording changed and confirmed on the homepage |
| Images | Photographs from 1 MB to 20 MB uploaded, cropped and saved at the exact sizes |
| Crop window | 24 checks — locked shapes, zoom, rotate, skip, re-crop, batches, phone use |
| Layout | Homepage and journal at 390, 768, 1024 and 1440 px — no sideways scrolling |
| Images on screen | Every frame matches the shape of the stored photograph, so nothing is cut off |
| Media library | Search, purpose filter, grid and list views, title and description saved, address copied |
| Reuse | **Choose from Media Library** on the banner, About, footer, article, page header and page sections; the chosen image is pointed at, not copied |
| Protection | An image used by a page, an article or a site setting cannot be deleted — in the screen and on the server |
| Duplicates | Uploading the same photograph twice reuses the first one instead of storing it again |
| Journey (CMS) | Uploading any image puts it on the page with no further step, as long as it is not used elsewhere; the library's Title is its caption; deleting removes it |
| Journey page | Search, 18 per page with paging, full-screen view over a frosted backdrop with keyboard arrows and Escape, checked at 390/768/1024/1440 px with portrait and landscape photographs |
| Old addresses | `/media` and `/gallery` redirect permanently to `/journey`; the sitemap lists `/journey` |

Testing was done in Chrome on macOS, at the four widths above, against a local copy of the
database. It was manual: there is no automated test suite.

## Not included

These were not part of the work. Each can be added later.

- Email notification when the contact form is used — messages are collected in the Content
  Manager and need checking there
- Website analytics
- A favicon (the small icon in the browser tab)
- Amazon S3 image storage — the code is written and switched off; switching it on needs an AWS
  bucket to be created and reviewed first, see [S3-SETUP.md](S3-SETUP.md)
- Multiple sign-ins or roles — there is one Content Manager account
- Automated tests
- Backups, which depend on the MongoDB Atlas plan chosen — see
  [BACKUP-AND-RECOVERY.md](BACKUP-AND-RECOVERY.md)

## Sign-off

| | |
| --- | --- |
| Delivered by | ____________ |
| Accepted by | ____________ |
| Date | ____________ |
