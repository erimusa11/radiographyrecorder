# Radiography Recorder

Radiography Recorder by ERI: a mobile app for **Android and iPhone** (one codebase), with Firebase as the backend.

Built with Expo (React Native + TypeScript), Expo Router, Reanimated and the Firebase JS SDK.

## What the app does

A tool for a radiography clinic's staff. Everything in the app is in Albanian. After signing in there are three tabs:

| Tab | What it is for |
| --- | --- |
| **Pacientët** | Every patient record (newest first) with search, and a form to add, change and delete a record. |
| **Raporte** | Seven reports (doctors, summary, exams and films, patients, categories, the daily register, stock), each one downloadable as a PDF, and most of them can be filtered by category. |
| **Stoku** | The store room: products with quantities and low-stock warnings, and a list of what has to be bought. |

The tabs are pages side by side: **swipe left or right** to go from Pacientët to Raporte to Stoku, and on to the buy list
("Lista për t'u blerë", the second table of Stoku). The marker under the tabs follows the finger. On Android the back
button returns to Pacientët before it leaves the app.

Sign-in is by email and password (Firebase Authentication, staff only: there is no sign-up screen). The
**Më mbaj mend** ("Remember me") box keeps a person signed in on that device until they press **Dil** (sign out).

**Status:** the login, the design system, the patient records, the reports (with PDF), the stock tab and the link between
records and stock are done. Nothing has been tested on a real phone yet (the reports, the PDF, the swiping, the date picker
and the stock link were checked in a browser only), and the Firestore security rules still have to be published (see
"Before real use").

## What a record holds

Name and surname, ID card, residence, age, referring doctor, exam type, film type, the **category**, and the **exam date and time**.
The exam date and time are taken automatically when the record is first saved. To add someone who was seen on an earlier day,
tap the **Data dhe ora** field of a new record and pick the day and the time (up to 5 years back, never in the future; "Përdor
kohën e tanishme" goes back to automatic). Once the record is saved they never change, so reports can rely on them.
Referring doctor, exam type and film type are type-or-choose fields: pick a saved value or type a new one (it is remembered when the
record is saved). Their values can be added, renamed and deleted from "Menaxho listën"; saved records keep the text
they were saved with. Required: name and surname (two words), age, exam type, film type and the category.

The **category** ("Kategoria", the third card of the form) is one of three choices: **Me rekomandim**, **Pa rekomandim**
or **Me faturë**. It is saved as `referral`, `noReferral` or `invoice`, shown as a small label on the patient's card in the
list (and found by the search), and it is what the reports are filtered by. A new record cannot be saved without it. Records
saved before the category existed have none: they can still be corrected without choosing one (the form marks it
"opsionale"), and the reports count them as **Pa caktuar**.

## Reports

The **Raporte** tab has seven reports; tap one of the tiles at the top to choose it. Every number is a real count (of
exams, patients or days), never a percentage, on the screen and in the PDF.

| Report | What it shows |
| --- | --- |
| **Mjekët** | How many patients each referring doctor sent, and what they sent as "exam + film" lines (for example "Gjoksi · 24 × 30 cm: 4"), plus totals by exam type and by film type. Different spellings of a doctor ("Dr. Hoxha", "dr hoxha", "Hoxha") count as one, and records with no doctor come last. |
| **Përmbledhje** | Exams, days with exams, average per day and the busiest day; exams per day (or per month for a whole year), per weekday and per hour of the day. |
| **Ekzaminimet** | The exam types and the films used, each with its count, and every exam + film combination with its count. |
| **Pacientët** | Different patients, how many came back, average age, age groups, and where they live (the 8 biggest places, the rest together). |
| **Kategoritë** | How many exams came with a referral, without one and with an invoice, and a table by day (for a month) or by month (for a year) with one column per category and a total row. "Pa caktuar" is added only when some records have no category. |
| **Regjistri** | One day's patients in time order, with their category. The arrows change the day and "Sot" jumps back to today. ID card numbers are left out on purpose. |
| **Stoku** | The products in the store room (out of stock first, then low) and the buy list. |

Mjekët, Përmbledhje, Ekzaminimet, Pacientët and Kategoritë work on a month or on the whole year of that month: tap "Muaji" or "Viti"
to choose; both totals are always visible. The month arrows go back up to 5 years.

**Filter by category.** Under the period controls, Mjekët, Përmbledhje, Ekzaminimet, Pacientët and Regjistri have four
chips: **Të gjitha**, **Me rekomandim**, **Pa rekomandim**, **Me faturë**. A chip narrows the records before anything is
counted, so the two big numbers, the lists and the PDF all agree. The choice stays when another report is picked. The PDF
says which category it is for on its title line ("Nëntor 2026 · Me faturë") and in its file name
(`Regjistri-2026-11-10-me-fature.pdf`). When nothing matches, the message names the category. The category report (which
already shows the three side by side) and the stock have no filter.

**Shkarko PDF** (the button at the bottom) turns the report on the screen into an A4 PDF with the same numbers. On the
phone it makes the file and opens the share sheet (save to Files or Drive, send by WhatsApp or email...); the square
printer button next to it opens the print window, which also has "Save as PDF". In a browser there is one button and it
opens the browser's print window. The PDF is made on the phone; nothing is sent anywhere. The last PDF is kept in the
app's cache until the next export (it holds patient names, so the older ones are deleted each time).

The patient list shows the newest 500 records, 10 at a time ("Ngarko edhe 10"); search looks through all of them.
The reports read every record of the year (up to 10,000), so they are not limited by the list.

## Stock

The **Stoku** tab (after Raporte) has two tables at the top:

- **Stoku**: the products in the store room (films, contrast, gloves...). Each has a name, a quantity, a unit
  (for example "kuti") and a minimum. The round **−** and **+** buttons change the quantity at once. When the quantity
  falls to the minimum the product is marked **Pak**; at 0 it is marked **Mbaroi**, and "Shto në listë" puts it on the
  buy list in one tap. Tap a product to change or delete it; "Produkt i ri" adds one; search finds products.
- **Lista për t'u blerë**: what has to be bought. Type a product with its **Sasia** and **Njësia** (they start as 1 and
  "copë") and press "+" to add it; the pencil on a line changes its name, amount or unit. Tap a line when it has been
  bought (it moves to "Të blera"), and "Pastro" removes the bought ones. The tab shows how many are still to buy.
  "Shto në listë" on a low product adds 1 of its unit.

Products live in `stock`, the buy list in `shopping` (both in `firestore.rules`). The lists load the first time the tab opens.

### Films leave the stock by themselves

When a record is saved, the film written in **Lloji i filmit** is taken out of the matching product, and a note under the
field says so before saving ("Do të zbritet nga stoku: Filma 13×18 (−1). Mbeten 49 copë."). The match is by the **size in
the product's name**, so name the product with its size and count it in pieces, for example "Filma 13×18", unit "copë".

- A film is read by its size, however it is written: `13 x 18 cm`, `13×18`, `18x13` and `13*18` are the same film.
  A single digit in front is a number of sheets: `2× [13×18]` takes 2 sheets, while `13 x 18` is just a size.
  A film with no size ("Dental") is matched to a product with the same name.
- Changing the film of a record gives the old sheet back and takes the new one; deleting a record gives its sheets back;
  saving the same record twice takes nothing twice. The stock never goes below 0: when there are fewer sheets than
  needed, what is there is taken and the red message says so.
- Nothing is taken when the match is not clear: a size that fits several products (the one named exactly like the film
  type wins, then the only one with "film" in its name, so "Filma 24×30" wins over "Kasetë 24×30"; two products that
  both say "film" cannot be told apart), a product counted in boxes (unit "kuti", "pako", "rrotull"...: one exam would
  take a whole box), or no product at all. The note says why, and the record is saved anyway.
- The record is saved first, then the stock is updated, so a problem with the stock never stops a patient from being saved.
  If the second step fails (no connection, rules not published) a red message says "Stoku nuk u përditësua": for a new
  record it adds "Hape Stokun", because the record is then offered on the amber card below; for a record whose film was
  changed it says to put it right by hand. On a slow connection the page waits at most 8 seconds for the stock, then goes
  back to the list with "Stoku po përditësohet…" and the message is completed when the stock is done.
- "+", "−" and the product form always work from the number the database holds **now**, not from the number on the screen
  (which can be older): films taken out on another phone meanwhile are never given back by a tap or a save of the form.
  The screen then shows the real number.
- **Records saved before this existed.** The stock numbers typed in already leave out the films used before the product was
  added, so only the records entered **after a product was added** are counted. When there are such records, the top of
  Stoku shows an amber card, "Regjistrimet e vjetra nuk janë zbritur nga stoku", with a preview for every product (before
  → after, and what is missing if it would run out): **Zbrit nga stoku** takes them out, **Mos i zbrit** marks them as
  settled without taking anything. Either way they are not offered again, and nothing is ever taken twice, even from two
  phones at once. The card looks at the records of the last 180 days (or since the oldest product, if that is later).
  Before writing, the products, the records and the ledger are read again, so a record saved meanwhile is neither missed
  nor taken twice.

How it works: every record that took films has one entry in `stockMoves/{recordId}` (which product, how many sheets were
really taken). Changing or deleting the record first puts exactly those sheets back, so the stock cannot drift even if a
product is renamed. The arithmetic is in `src/utils/filmStock.ts` and `src/utils/stockMoves.ts` (no Firebase, tested
alone), the database part in `src/lib/stockMoves.ts` (one Firestore transaction per change).

Known limits, on purpose:

- Changing a record whose films were never taken out (an old one, before this existed) does not take them by accident;
  the amber card is the only way those are counted. If a delete times out, nobody knows whether it went through, so the
  sheets stay given back, and if the record is still there the amber card offers it again.
- The amber card reads at most the 2000 newest records and the 5000 newest ledger entries of its window. If there were ever
  more, the oldest are the ones left out, never a recent record whose stock update failed.
- The product list of the record form is read when the form opens; the stock itself is always read fresh when a record is saved.

## Run it

```bash
npm install
npx expo start        # then press "a" for Android, "i" for iPhone (needs the Expo Go app), or scan the QR code
```

Firebase settings live in `.env` (copy `.env.example` if it is missing). The sign-in screen needs
**Email/Password** switched on in Firebase console > Authentication > Sign-in method, and at least one user.

While developing you can also sign in with a built-in **demo account**. Its email and password are not in the code: put
`EXPO_PUBLIC_DEMO_EMAIL` and `EXPO_PUBLIC_DEMO_PASSWORD` in your own `.env` (see `.env.example`; `.env` is git-ignored, so
they never reach the repository). Without them there is no demo account. It works without Firebase, only in development
runs (`npm start`, Expo Go, web preview) and never in installed builds. Demo data is stored on that device/browser
only. Real accounts store records in Firestore. Restart `npx expo start` after changing `.env`.

## Checks

```bash
npm run typecheck     # tsc --noEmit
npm run lint
npm test              # the numbers and the PDF page of every report, the date picker and the film-to-stock matching (needs Node 22.18 or newer)
npx expo-doctor
```

Two more test files need the Firestore emulator (and Java), so they are not part of `npm test`; the instructions are at the
top of each file. Run them before publishing new rules: `tests/firestore-rules.test.mjs` (111 checks of the rules) and
`tests/stock-moves.emulator.test.mjs` (30 checks that run the app's own stock code, transactions included, against the
emulator and the real rules).

## Build (cloud, no Mac or Android Studio needed)

```bash
npx eas-cli@latest build --platform android --profile preview     # installable .apk
npx eas-cli@latest build --platform ios --profile production       # needs an Apple Developer account
```

`.env` is git-ignored, so EAS does not see it. The six public `EXPO_PUBLIC_FIREBASE_*` values are therefore also
listed in `eas.json` (`build.base.env`), which both profiles use. If you ever change them in `.env`, change them
there too. Commit `eas.json` and `google-services.json` before building.

The PDF buttons use three native modules (`expo-print`, `expo-sharing`, `expo-file-system`). An app installed from an
older build does not have them, so make a **new build** before using the PDF buttons on a phone.

### iPhone build (Codemagic, no Apple Developer account)

An iPhone app can only be built on a Mac, so `codemagic.yaml` (in the root of the repository) builds it on Codemagic's Macs.
Without a paid Apple Developer account nothing can be signed there, so the result is an **unsigned `.ipa`** that you sign
yourself, on your own iPhone, with a free Apple ID. (TestFlight and the App Store need the paid account and a signed build.)

1. Push to `main` (Codemagic reads the file from there). In Codemagic open the app, press **Start new build**, choose
   branch `main` and the workflow **iPhone build (unsigned .ipa)** (press the refresh icon beside the list if it is not
   there yet), then **Start new build**. The two boxes under the list (SSH/VNC access, Highest priority) are not needed.
   A build takes roughly 20 to 30 minutes of the free Codemagic minutes. Nothing starts by itself on a push.
2. When it is green, open the build and download **RadiographyRecorder-unsigned.ipa** under "Artifacts".
3. Put it on the iPhone with a free tool that signs with your own Apple ID, for example **Sideloadly** (Windows or Mac)
   or **AltStore**: connect the iPhone, add the `.ipa`, sign in with the Apple ID. Then on the iPhone turn on
   Settings > Privacy & Security > **Developer Mode** (iOS 16 and later) and trust the Apple ID under Settings > General >
   **VPN & Device Management**. The app needs iOS 16.4 or newer.
4. A signature from a free Apple ID lasts **7 days** (at most 3 such apps): after that the app stops opening until step 3 is
   repeated with the same `.ipa`. Records live in Firebase, so nothing is lost; at most the saved sign-in has to be typed again.

The build runs `npm ci`, `npx expo prebuild --platform ios` (the `ios/` folder is generated, never committed), `pod install`
and `xcodebuild` with signing switched off. The six public `EXPO_PUBLIC_FIREBASE_*` values are read from `eas.json`, so
Codemagic needs no secrets. It has not been run on a real iPhone yet: the first Codemagic run may need a small fix.

## Web version (GitHub Pages, no server)

The same app runs in a browser, as a static site on GitHub Pages: **https://erimusa11.github.io/radiographyrecorder/**
(on an iPhone: Share > Add to Home Screen). It signs in with the same staff accounts and reads the same Firebase data.
There is no fingerprint lock on the web, and "Shkarko PDF" opens the browser's print window (choose Save as PDF; the page is A4).

The site is the `gh-pages` branch, which holds only the exported files. `experiments.baseUrl` in `app.json` is `/radiographyrecorder`
because a project site lives under that sub-path (it only affects the web export). To publish a new version:

```bash
npx expo export --platform web --output-dir dist
cp dist/index.html dist/404.html          # a refresh on any page still opens the app
touch dist/.nojekyll                      # GitHub must not skip the _expo folder
git -C dist init -b gh-pages && git -C dist add -A && git -C dist commit -m "Update the web app"
git -C dist push -f https://github.com/erimusa11/radiographyrecorder.git gh-pages
```

One-time setup: in the Firebase console add `erimusa11.github.io` under Authentication > Settings > **Authorized domains**.
The site is public but shows only a sign-in page; every read and write still needs a signed-in staff account (see Security).
Never export with `--dev`: that keeps the development demo login inside the files.

## Before real use (Firebase console)

1. **Authentication > Get started**, then enable **Email/Password** and add your users (Authentication > Users).
2. **Authentication > Settings > User actions**: turn off "Enable create (sign-up)". Otherwise anyone who finds
   the public API key can create an account, and the screen says "Authorized staff only".
3. **Firestore Database > Create database**, then open its **Rules** tab, paste the contents of `firestore.rules`
   and press **Publish**. Records live in `radiographs`, the pick-lists in `settings/options`, the Stoku tab in
   `stock` and `shopping`. Publish the rules again whenever `firestore.rules` changes, or those saves are refused.
   (The category field was added to the record rules: publish them **before** using a build that has the category, or
   saving a record is refused. The rules keep it optional, so an older build keeps working in the meantime.)
   The same goes for the stock link: the rules got a `stockMoves` block, so publish them before using a build that takes
   films out of the stock. Without it the records still save, and a red message says the stock was not updated.
4. **The staff list** (the rules need it, otherwise the app can read and save nothing). For every person who signs in:
   copy their **User UID** from Authentication > Users, then in Firestore Database > Data press **Start collection**
   (first time) or **Add document** in the collection `staff`, set **Document ID** to that UID, add one field
   `active` (boolean) = `true`, and save. To remove someone, delete their `staff` document and their user.

## Security

What keeps the data and the phone safe, and what is left for you to watch:

- **Only staff get in.** Sign-in is Firebase Authentication with no sign-up screen, and the database rules also require
  a `staff` document for the person's UID (step 4 above). A stranger with an account, or with the public API key, can
  read and change nothing. The `staff` collection itself cannot be read or changed by the app.
- **The rules check the data.** Only the known fields, with the right types and sizes; the exam date, the creation time
  and the creator of a record can never be changed; everything not listed is closed. `tests/firestore-rules.test.mjs`
  runs 111 checks of this against the Firestore emulator (instructions at its top): run it before publishing new rules.
  `tests/chunked-storage.test.js` does the same for the encrypted sign-in storage (25 checks).
- **The app locks itself.** When a saved sign-in comes back on its own (the app was closed and opened again), and when the
  app returns after more than 30 seconds in the background, a lock screen covers everything until the person proves who
  they are with the phone's own fingerprint, face, or PIN / pattern / password. Typing the password does not trigger it.
  "Dil nga llogaria" on the lock screen signs out. A phone with no screen lock set cannot be locked, so the app stays open
  there (set a screen lock on every phone that runs it). The web version never locks. Screenshots are deliberately not blocked.
- **The saved sign-in is encrypted.** "Më mbaj mend" keeps the Firebase session in the phone's secure store (Android
  Keystore / iPhone Keychain) instead of plain storage, through `src/lib/secureStorage.ts`. After updating from a build
  that used plain storage, everyone signs in once more, and the old plain copy is deleted. On an iPhone the Keychain can
  survive an uninstall, so press "Dil" before removing the app from a phone that will be handed on.
- **No back door.** The demo login exists only in development runs (`__DEV__`) and its email and password live in the
  git-ignored `.env`. The Android and web builds were exported and searched: neither the demo email nor its password is
  inside them. The app has no over-the-air code updates (`expo-updates` is not installed), no web views and no `eval`.
- **The phone is not exposed.** The Android app asks only for `INTERNET`, `VIBRATE` and the two fingerprint permissions
  (`USE_BIOMETRIC`, `USE_FINGERPRINT`, for the lock screen); the "draw over other apps" and storage permissions are
  blocked in `app.json` (`blockedPermissions`). Backups are off (`allowBackup: false`), traffic
  is HTTPS only, and the app's own link (`radiographyrecorder://`) only opens screens behind the sign-in.
- **Public values are not secrets.** The Firebase API key and ids in `eas.json` only name the project (Google says so);
  the rules above are what protect the data. No private key, password or token is in the repository or its history.
- **Known audit warnings.** `npm audit` lists `@grpc/grpc-js` (inside `firebase`) and `minimatch` (a build tool). The
  gRPC code is Node-server code that is not in the phone or web bundle (checked), and the suggested fix would downgrade
  Firebase to version 9 and Expo to 52, so it is deliberately not applied. Look again when Firebase publishes a new 12.x.

Do these in the Firebase and GitHub settings (they cannot be done from the code):

1. Authentication > Settings > User actions: **Enable create (sign-up)** stays OFF, and **Email enumeration
   protection** ON.
2. Use a long, unique password for every account (a short pattern like a name plus digits can be guessed), and change
   any password that was ever shared in a chat or message.
3. Leave the Firebase API key's restrictions as Firebase created them. Do not add "Android apps" or "Websites"
   restrictions in Google Cloud: the app talks to Firebase from JavaScript, which does not send those details, so
   sign-in would stop working.
4. Make the GitHub repository **private** (Settings > General > Danger zone > Change visibility). The app does not need
   it to be public, and a public repository shows attackers how it is built.
5. A lost or stolen phone: delete that person's `staff` document at once (the phone then gets no data), then delete or
   disable their user in Authentication, and keep a screen lock on every phone that runs the app.

## The design

The look comes straight from the logo and is defined once, in `src/theme/`:

| What | Value |
| --- | --- |
| Canvas | `#191919` (the logo's own background) |
| Brand gradient | `#43D5D1` (top of the lungs) to `#21B2E8` (base), always top to bottom |
| Text | `#F9F9F9`, Poppins (Bold / SemiBold / Regular / Light, as in the logo) |

Idea: a dark reading room with a light-box. The logo is the "film": on arrival a scan beam exposes the lungs,
then they breathe and a small light orbits along the logo's own ring (slipping behind the lungs on the far side).
The `R` and `L` corner markers at the top frame each screen like a radiograph viewer (the lead marker `R` sits
on the left, as on a real chest film).

Reuse these for every new screen:

- `Screen` (backdrop + safe areas), `HudBar`, `Card`
- `GlowField`, `GradientButton`, `Banner`, `AppText`, `Icon`
- `BrandHero` (animated logo) and `Wordmark`
- `src/constants/strings.ts` holds all user-facing text (one file to translate)

Motion respects the phone's "reduce motion" setting. `src/components/brand/logoPaths.ts` is generated from the
logo and should not be edited by hand.

## Structure

```
src/app/            screens (Expo Router): _layout (fonts, splash, sign-in gate), login, index (the three tabs as swipeable pages), record (add/change/delete)
src/screens/        the pages inside index: RecordsPage (Pacientët), ReportsPage (Raporte), StockPage (Stoku and the buy list)
src/utils/          reports.ts (the counting behind the Mjekët report), reportDocs.ts (the seven reports as plain data, and the category filter), reportHtml.ts (the A4 page behind the PDF), visitTypes.ts (the words for the three categories), stock.ts (low-stock rule, sorting), filmStock.ts (reads a film type and finds its product), stockMoves.ts (what a record takes from the stock, and the old-record catch-up), stockNotice.ts (the messages after saving), pickDate.ts (the date picker's calendar), text.ts, dates.ts ...
src/components/     brand/ (logo hero), ui/ (reusable pieces, incl. ComboField = type-or-choose field, Pager = the swipeable pages), record/ (the date and time field, and the stock note under the film type), reports/ (the pieces of the Raporte tab), stock/ (the two Stoku tables and the old-record catch-up) and lock/ (the fingerprint / PIN lock screen)
src/context/        AuthContext (Firebase Auth + the development demo account), RecordsContext (records + pick-lists), StockContext (stock + buy list)
src/hooks/          useRangeRecords (reads the records of a year or a day for the reports)
src/lib/            firebase.ts (Auth + Firestore setup), storage.ts (shared read/write helpers), records.ts and stock.ts (reads/writes), stockMoves.ts (the stock ledger: transactions that take and give back films), reportPdf.ts (makes, shares and prints the PDF; reportPdf.web.ts does it with the browser's print window), demoAccount.ts (development-only demo sign-in, credentials from .env), secureStorage.ts (encrypted saved sign-in), deviceLock.ts (the phone's unlock prompt)
src/theme/          colors, typography, spacing, motion
tests/              report-docs, pick-date and film-stock tests (run with npm test); firestore-rules and stock-moves.emulator (need the emulator); chunked-storage
codemagic.yaml      the iPhone build on Codemagic (unsigned .ipa, see "iPhone build")
```
