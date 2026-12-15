# Handover

Everything needed to own and run the website. Fill in the blanks before sending this on, and
send passwords **separately** — never in the same document, email or chat message.

## The website

| | |
| --- | --- |
| Live address | `https://________________` |
| Content Manager | `https://________________/admin` |
| Handed over on | ____________ |
| Version | v0.1 |

## Accounts this website depends on

The site runs on four services. Each one should be in the owner's name, with the developer
added as a collaborator where ongoing work is expected — not the other way around.

| Service | What it does | Account holder | Login email | Plan / cost | Renews |
| --- | --- | --- | --- | --- | --- |
| Domain registrar | Owns the web address | ________ | ________ | ________ | ________ |
| Vercel | Runs the website | ________ | ________ | ________ | ________ |
| MongoDB Atlas | Stores articles, pages and images | ________ | ________ | ________ | ________ |
| Email / contact address | Receives enquiries | ________ | ________ | ________ | ________ |

**Content Manager sign-in:** username `________` — password sent separately.

## Handing over ownership

- [ ] Domain registrar account transferred or its login handed over
- [ ] Vercel project transferred to the owner's account, or the owner added as an owner
- [ ] MongoDB Atlas organisation transferred, or the owner added as an organisation owner
- [ ] Content Manager password changed by the owner after first sign-in
- [ ] Developer's personal access removed, or kept deliberately with the owner's agreement
- [ ] Backups confirmed switched on — see [Backup and recovery](BACKUP-AND-RECOVERY.md)
- [ ] Owner has read the [Everyday Guide](USER-GUIDE.md)

## Keeping the credentials safe

- Store every password in a password manager, not in a document, spreadsheet or notes app.
- The Content Manager password should be known only to the owner. If a developer needs access
  later, create a separate login rather than sharing one.
- The database connection string is as sensitive as a password — anyone holding it can read and
  delete all content. It lives only in the hosting settings, never in the website's code.
- If any credential is ever sent by email or chat, change it afterwards.

## Settings held on the host, not in the code

Three settings are configured in Vercel rather than in the website's files. Their names are
below; their values are secrets.

| Name | What it is |
| --- | --- |
| `MONGODB_URI` | The address of the database, including its password |
| `SESSION_SECRET` | The key that keeps admin sign-ins secure |
| `NEXT_PUBLIC_SITE_URL` | The public web address of the site |

If the site ever shows "We could not load this page", these are the first thing to check —
see [Operations](OPERATIONS.md).

## Who to contact

| | |
| --- | --- |
| Developer | ____________ |
| Email | ____________ |
| Support arrangement | see [Support](SUPPORT.md) |
