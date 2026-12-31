# Aam · عام

**A year by the sun, a year by the moon · عامٌ للشمس وعامٌ للقمر**

Everyone's age and birthday in the Gregorian and the Hijri calendar, in English
and Arabic. Free, no account, works without internet, and the family stays on
your own device. The name is the Arabic word for "year". A family has two of them, and
everybody has a birthday in each.

<p dir="rtl">يعرض تطبيق «عام» عمر كل فرد من العائلة وعيد ميلاده بالتقويمين الميلادي والهجري، بالعربية والإنجليزية. وهو مجاني، ولا يحتاج إلى حساب، ويعمل دون إنترنت، وتبقى بيانات العائلة على جهازك. وللعائلة فيه عامان: عامٌ للشمس وعامٌ للقمر، ولكل فرد عيد ميلاد في كلٍّ منهما.</p>

**Open the app · افتح التطبيق: [al-mr.github.io/birthdays](https://al-mr.github.io/birthdays/)**

- Add people with a Gregorian or a Hijri birth date, and see both ages side by side.
- Know whose birthday is next, in both calendars or only in the one you celebrate by, and
  send a greeting in either language.
- Get reminders from your own calendar app.
- Print a calendar of the year for the wall, with a QR code of the family if you like.
- Share the family with a link or a QR code. The names and dates are inside the
  link itself, not on a server.
- See how old everyone was when somebody was born, or on any other date.

Changes in each release are in [CHANGELOG.md](CHANGELOG.md), privacy and security
in [SECURITY.md](SECURITY.md), and the reasons behind the design in
[UX-NOTES.md](UX-NOTES.md).

## Work on it

The app is plain HTML, CSS and JavaScript with no build step: **the files in
`dist/` are the app**. You need [Node.js](https://nodejs.org) 22.12 or later.

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the tools, once |
| `npm run dev` | Serves the app while you edit it, at the address it shows |
| `npm start` | Serves the finished app at `http://127.0.0.1:4173/kin/`, including offline use |
| `npm run release:stamp` | Records that files in `dist/` changed. Run it after every change |
| `npm test` | Checks dates, links, saved copies, translations, offline files and security rules |
| `npx playwright install chromium firefox webkit` | Installs the test browsers, once |
| `npm run test:browser` | Uses the app like a person would, in three browsers and at phone size |

The browser tests are about a thousand, two at a time, and take a while. GitHub runs all
of them again before a new version goes online. To go on working at a Linux computer in the
meantime, let them have only what no other program needs:

```sh
systemd-run --user --scope -p CPUWeight=idle -p CPUQuota=200% -p MemoryHigh=3G npm run test:browser
```

To only look at the app, Python is enough: run
`python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open
`http://127.0.0.1:8080/`. Use another number than `npm start`, because the browser
keeps an offline copy for each address.

To run the browser tests against a site that is already online, set
`KIN_BASE_URL` to its full address, with the slash at the end.

### Publish a new version

1. Change the files in `dist/`.
2. Write the new version number in `package.json`, `dist/sw.js` and
   `dist/help.js`, run `npm install --package-lock-only`, and describe the change
   in `CHANGELOG.md`.
3. Run `npm run release:stamp`, `npm test` and `npm run test:browser`.
4. Push to `main`. GitHub repeats every check and publishes `dist/` only if all of
   them pass. People see "A new version is ready" and choose when to update.
   After a red cross the site stays as it was. Open the run under **Actions** to see
   which check failed. If it was the connection or a single browser test, **Re-run
   failed jobs** is worth a try first.

A new copy of this repository needs **Settings → Pages → Source → GitHub
Actions**. Any other static web host with HTTPS works too: change the address of
the preview picture (`og:image`) in `dist/index.html`, run `npm run release:stamp`,
and upload `dist/` with `sw.js` last. That file tells every device that the new
version is complete.

### Where things are

| Files in `dist/` | Purpose |
| --- | --- |
| `index.html`, `style.css`, `icons.js`, `ui.js` | The page, its look, icons and shared windows |
| `startup.js`, `bootstrap.js`, `app.js`, `state.js` | Starting up and connecting everything |
| `core.js`, `hijri-data.js`, `domain.js` | Calendars, ages, birthdays and the link format |
| `views.js`, `moon.js` | The family list, the birthdays, and tonight's moon |
| `person-page.js`, `person-form.js`, `date-page.js`, `date-fields.js` | Everything about one person, adding and correcting, another date |
| `sharing.js`, `backup.js`, `address.js` | Links, saved copies, and what is added from them |
| `code.js` | The QR code: which kind a link needs, and how it is drawn |
| `calendar-export.js`, `birthdays.js`, `documents.js`, `document-ui.js` | Reminders, printing and greetings |
| `family-store.js`, `device.js`, `settings.js`, `platform.js`, `install.js` | What is saved on the device, and installing |
| `i18n.js`, `arabic.js`, `help.js` | Language, plurals, translations and help |
| `sw.js`, `offline.js`, `manifest*.webmanifest` | Offline use, updates and the installed app |

Every English text is written in the code where it is used, and `arabic.js` holds
its Arabic. `npm test` fails when one is missing.

## Rules that protect people's data

The app was first called Kin, at m7snlibya-lab.github.io/kin. Some internal names still
say so **on purpose**. Changing them would lose saved families or break links people
have kept:

| Keep | Why |
| --- | --- |
| The address of the site, once people use it | Their saved family belongs to it, and every shared link and printed QR code starts with it |
| `#k1` at the start of the link data | Marks the link format |
| `kin.family.v1:`, `kin.device.v1:`, `kin.language`, `kin.digits` | Where the browser keeps the family and settings |
| `"format":"kin-family"` in saved copies | How the app recognises its own files |
| `@kin-birthdays` in calendar files | Lets calendar apps match birthdays added since 2.0.0 |
| `kin-shell-` in `sw.js` | Lets an update remove the previous offline copy |
| `"id"`, `"start_url"` and `"scope"` in the manifests | Identify the installed app |

### The link format

`#k1r…` holds the bytes as they are and `#k1z…` holds them zlib-compressed, when
that is shorter. Both are base64url. The bytes are the number of people, then for
each person: a 6-byte random id, the days since 1 January 1900, the calendar the
date was entered in (0 Gregorian, 1 Hijri), and the name in UTF-8 with its length.
Numbers are unsigned LEB128. A CRC32 of everything comes last, to detect a link
that was cut or changed by accident. Nothing is encrypted or signed.

A link holds up to 150 people, names up to 120 bytes, and birth dates from
1 January 1900. A saved copy is a file with
`{"format":"kin-family","version":1,"data":"#k1…"}`, up to 64 KB.

### Calendars

Hijri dates use the Umm al-Qura calendar for AH 1300–1600, from a table inside the
app, so that every device shows the same date.
`node scripts/make-hijri-data.mjs --check` compares it with your Node release.
Local moon sightings can differ by a day.

An age is whole years, then months, then days. When a month is too short for a
birthday, such as 29 February or the 30th of a Hijri month, the birthday is on
the last day of that month. Days change at midnight on the device.

## Not tested here

Automated tests cannot install the app on a real iPhone or Android phone, scan
the QR code with a real camera (another program reads it instead), import a calendar file into Apple, Google or Outlook,
listen with a screen reader, or print on paper. Try these after a large change. Version
2.0.0 was listened to with Orca on Linux, but not with VoiceOver or TalkBack.

## Third-party parts

All of them are inside `dist/`; the app contacts no other site.
[IBM Plex Sans Arabic](https://github.com/IBM/plex/tree/39276912b05f700ee1dd491950c35d8697214208/packages/plex-sans-arabic)
(SIL OFL), [Lucide icons](https://lucide.dev) (ISC, parts MIT),
[pako](https://github.com/nodeca/pako) (MIT and Zlib),
[pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) and QRCode for JavaScript by
Kazuhiko Arase (MIT). The licences are beside the files in `dist/fonts` and
`dist/vendor`.
