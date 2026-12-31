# Why Aam looks the way it does

For whoever changes the app next. The notes about earlier designs are in the history of
this file.

## Who it is for

A family of any size, from the youngest who set it up to the oldest who only want to
know how old somebody is. Some count birthdays by the Gregorian calendar, some by the
Hijri one, and many families do both. Most people open the app for ten seconds.

They come with one of five questions, and everything in the app answers one of them:

| Question | Where |
| --- | --- |
| How old is somebody? | Family: the list. A tap on the name for the exact age |
| Whose birthday is next? | Family: the band at the top. Birthdays: everyone, in both calendars or in one |
| Can something remind me? | Birthdays: Remind me |
| How do the others get this? | Family: Share |
| What if I lose my phone? | Family: Share, to yourself. A quiet note leads there once there is something to lose |

## The rule

**Everything has one place.** Before 2.0.0 the same thing was often in two or three
places, and people had to learn which of five calendar settings changed what. Before
adding a button, look for the page that answers the same question. If a choice has an
answer that is right for nearly everyone, make that choice for them and leave the
button out. A test goes through the pages and fails when a button appears twice.

## Decisions

**Three pages.** Family, Birthdays, More. Family and Birthdays each have their own two
buttons at the top, and More has none. Whoever has no family here yet finds the other
language at the top instead. On phones the pages are at the bottom, near the thumb.

**One list, the oldest first.** No cards, table, sorting or filters. The list shows whole
years only, because "47 years, 6 months, 8 days" for ten people is a wall of numbers.
The exact age is one tap away. A search field appears from thirteen people on.

**Both ages always, side by side, equally large.** Gregorian is amber with a sun, Hijri
is green with a moon, and the names of the calendars stand above them. There is no
setting that hides one of them.

**Two birthdays a year for everybody, and one choice about it.** A draft of 2.0.0 showed one
birthday of each person, by the calendar in which their date had been entered. It looked
tidier, and the owner missed the other birthday at once: a family that counts in both
calendars wants to know both, and how somebody once typed a date does not say when they
celebrate. So both are shown, each with the sun or the moon of its calendar. At the top of
Birthdays you can choose only the Gregorian or only the Hijri ones, and the months follow.
The choice is remembered. It belongs to that page: Family always shows both, and whoever
comes from there to a birthday finds it. Reminders and print ask the same question. They begin
with the answer of the page or, if that is "Both", with what is in the calendar app already and
with what was printed the last time.

**One line for each person in the band.** The two birthdays of a person are only days apart in
some years. The band on Family names the nearest one, and the list has both. There is one
exception: whose birthday was just missed is told there even if the next birthday of all is
theirs as well, because a call today is still welcome. In the list, a birthday that has just
passed stands at the top, and not once more at the end of the year.

**A greeting asks which birthday it is for only when that is not clear.** It is for the one
that was tapped, or else for the nearest. Only when both are close, from a week ago to two
weeks ahead, is there a question.

**Hijri years are called Hijri years.** Somebody who is 77 turns 80 at a Hijri birthday.
Without the word people take that for a mistake.

**Never show the Hijri date of a Gregorian birthday.** People take it for the Hijri
birthday of that person, and it is not. A Hijri birthday does show its Gregorian day,
because people plan with that.

**A tap on a name opens the person**, wherever the name is on a page. Correcting,
greeting and comparing start there.

**Only today has a colour.** Birthdays that turn 1, 18 or 50 once had a yellow label.
Nobody could tell what it meant.

**Windows ask for as little as possible.** The people are "Everyone" and folded up. The year
to print is suggested, and the birthdays are the ones that the page has just shown. Everything
else is as somebody left it the last time. The button that finishes stays in view at the end.
On a computer the choices about a printed calendar stand beside its picture, two in a row, so
that a laptop shows all of them. The cross is the only way to leave: a "Cancel" beside it
would be one more thing to read, and does the same. Only the two questions before somebody is
removed or a list is begun anew have a second button.

**The note about a lost phone leads to the link, not to a file.** A file stays on the
phone that may be lost. The note names whoever is new, and is silent as long as everyone
is in a link or file that was sent, saved or received.

**A stranger gets the app without the family.** The address of the page has everybody in
it, so whoever copies it to recommend the app sends all the names and birth dates along.
Help says so, and with nobody ticked "Share" makes a link that only opens the app. It is
the same window and no button more.

**Whoever comes with a family link can change the language there.** For most people that
window is the first thing they see of the app, and their phone may be set to the language
they read less well. The button on the page behind it cannot be reached.

**Many a grandson has the name of his grandfather.** Where people are chosen by name, the
birth date stands below a name that two people have, and in the calendar app the year. Names
count as equal however they are typed, with أ or ا and with or without a second space.

**Nobody gets into the family twice by accident.** The same uncle twice in the list is only
noticed a year later. So the same name with another date is a question. Up to three days
apart it is nearly always the same person, and the own details are chosen already. Further
away it may be a cousin, and nobody would notice that one is missing, so no answer is
chosen. Another name on the same birth date arrives unticked. Where unticked means deleted,
everybody arrives ticked.

**Reminders come from the calendar app of the phone.** This app cannot say anything while it
is closed, and it has no server that could. It remembers for whom a file was made, and names
whoever is new or has another date since then. It also remembers for each person whether the
Gregorian or the Hijri birthday was in a file, or both. After a correction the new file begins
with the same ones, so that no reminder is lost without a word. Whoever adds the others later
has nothing to delete first, and otherwise the window says whose old birthdays have to go.
Whoever is removed is forgotten here as well, because the app has just said to delete those
birthdays, and only an "Undo" takes that back. Whoever is new and left out of a file is not
asked about again, but a corrected date is: the calendar app would go on with the wrong day,
every year. A family that came with a link may have had reminders before, on another phone or
at the first address of the app. Nobody can know that here, so the first window asks.

**The printed calendar hangs on a wall for a year, and may be a present.** So each sheet
begins with a window into the night: the moon on its way through a month, a star for
everybody in the family, and the sun coming up behind their house. Everything else is plain,
large and white, and only a birthday has a colour. A draft had the moon of its night behind
every day of the year. It looked rich, and the birthdays were hard to find in it. The moons
are on the pages of the months now, where each day has room for them.

**On the page of a month a name stands in its day, once**, in the largest letters that fit,
because it is read from a distance. A week gets as high as its names need. Only a day with
too many birthdays says "and 3 more", and they stand on the same page where it has no days,
or on one that follows. On the sheet of the year the names stand beside or below their month.
All twelve months are on one sheet as long as the names can be read, then six, then four.
A Hijri birthday also has its own date there, at the end of the line or below a long name,
wherever that leaves the names large. All names of a sheet look equally large: a long one
takes a second line. If a month still has too many, they follow on a page with its name.

**On paper the signs are only there when they are needed.** With birthdays of both calendars
every name has a sun or a moon, and the foot of the page says what they mean. With one kind
there is nothing to tell apart.

**The QR code on paper holds the people who are ticked in that window, and nobody else.** Right
below the tick it says who can read it, because visitors see the wall too. A square of it is
never smaller than half a millimetre: a large family has the code on a page of its own, and a
very large one gets none and is told so.

**The QR code is a part of the picture.** A bare black pattern looked like a sticker on a
finished page. Now it has soft shapes in the colour of the night, the colours of the sun and
the moon in two of its corners, and the emblem in the middle. It stands on a white card in the
ground below the house, at the end of the band of a month, or in a night sky of its own in
"Share". None of that may make it harder to scan, so these things are fixed, and the tests
watch them:

- The emblem takes at most 45 % of what the code can repair, in every part of it, at every
  size.
- Its sun stands exactly in the middle, with a dark ring around it. Many codes have a small
  mark there, and with the sun a little aside, as in the icon, one of three readers found
  nothing.
- The dots in the corners are soft squares, and on paper nearly black. Round ones were missed
  more often. A printer without colours makes everything lighter of small black dots, and then
  two of three readers often lose the corner. On a screen the dots are bright.
- White surrounds the code on all four sides, at least four squares wide.
- Another program reads the finished PDF and the window. It is not the one that made the code.

The calendar comes before the code. On the sheet of a year the card is only as wide as the lists
of names allow. With a wide card, a dozen people lost the dates beside their names, two dozen
got a second sheet that was half empty, and long names were cut. If every card costs one of
these, the code has a page of its own.

It was tried in simulated photos of finished pages, slanted, blurred and noisy, from near and
from far, in colour and from a black and white printer, with three different readers. What
counted most was the size of a square, far more than how much a code can repair, so `code.js`
takes the kind with the largest squares. Only from nine dots of a printer on, three quarters of
a millimetre, the better repair counts more, and it makes room for the emblem. Rounder corners
and filled hollows looked softer and were read less often. As it is now, the best
reader manages it as often as the plain code it replaced, the second one almost as often, and
the weakest one less often, above all on a page from a black and white printer. Real phones
have not tried it yet.

**The Back button of Android leads to Family first**, as in other apps, and closes a window
before that. Nothing is written into the history of the browser for it (`CloseWatcher` in
`app.js`), because the address is the link with the family.

**A band like the evening sky**, with the moon as it is tonight. It is the one thing that
belongs to both calendars. A family that somebody shared stands under another sky, so
that nobody takes it for their own. The dark look follows the phone.

**Words.** The people are a "family", never a "circle". A saved file is a "copy", never a
"backup". Arabic has correct plurals, fits women and men alike, and never has "·" beside
a number, because it looks like ٠. An age is counted in سنة, the ordinary word for it.

**The name.** عام is "year". The owner chose it: one short word that everybody knows, with a
good sound. The app shows two of them, عامٌ للشمس وعامٌ للقمر, a year by the sun and a year by the
moon, as in the icon, and everybody has a birthday in each. Help says so. Al-Raghib al-Isfahani
writes that سنة is often used of a hard, dry year and عام of one with ease and plenty. That is no
rule, and both words are used in good wishes, so never write that سنة is an unlucky word.

Without vowel marks the same letters are also عامّ, "general", as in the settings of an Arabic
phone. So the name never stands there without help: the first page says below it what the app
does, and in a sentence it is always "التطبيق" or "تطبيق «عام»" with the marks. It stands alone
only below the icon, beside the logo and at the start of a title. Never put it beside a number,
because "عام ٢٠٢٧" is simply the year 2027, and never on a greeting, which is from a person and
begins with كل عام. In Latin letters it is always Aam with a double a: "Am" is an English word,
and a rude one in Turkish. The internal names stay; see README.md.

Names that were given up: Kin, because كِن without vowel marks reads as "kun" and says
nothing about the app; سنين, in a draft of 2.0.0; and كل عام, "Kul Aam", in 2.0.0, which sounds
like the beginning of a wish.

**Say what happened, then offer the way out.** Every state in which a family could be
lost has its own message and its own button: nothing is being saved, the saved copy
cannot be read, the browser may erase it after a week, it was erased while the app was
open, another tab saved first.

## Left out on purpose

Accounts, cloud and notifications from the app: they need a server, and then the family
would no longer be only on the device. Pinch zoom, at the owner's request; the text size
of the phone is followed instead. A family tree. Groups, a timeline, a page of its own for
the months, other filters than the one on Birthdays, round birthdays as a list or with a
mark of their own, a calendar setting under More or for each person, print setups: see the
list in CHANGELOG.md.

**Not decided:** somebody who has died. The app goes on counting their age and offers a
greeting. That needs a decision by the owner and a change of what a link contains.

## Easy to break

Each of these has a browser test.

- Nothing with `position:fixed` goes inside an element with `container-type`. Browsers
  from before 2025 then place it at the end of the page, not of the screen.
- Whatever is drawn anew on a page or in a window that somebody may have scrolled goes
  through `keepPlace()` (`ui.js`). With `@container` in the styles, Safari first lays the page
  out without what is new, so that it is short for a moment and jumps to its top. Since
  version 27 it also moves the page to hold what is on the screen, and goes by that moment.
- Buttons and titles wrap between words, never inside them: `overflow-wrap:break-word`,
  and `anywhere` only for names that people type.
- With very large text everything becomes one column, and nothing stays stuck to the
  screen except the pages.
- A tap moves nothing under the finger. Windows hang from above on wide screens, and
  room for what lies over the page (`scroll-padding`) is only there for the keyboard, and
  measured, because a message can be of any height. The end of the page gets longer for a
  message, and it stays that long: when that room was taken away in the moment of a tap,
  the tap opened somebody else. "Another date" keeps showing the date before while a new one
  is being typed.
- What had the keyboard may be drawn anew by a change. Draw notes with `drawNote()` and wrap
  any other change in `keepFocus()` (`ui.js`), or the keyboard begins again at the top. When a
  button simply goes away, do nothing: the browser goes on from that place. Only the passing
  message stands at the very end of the page, so whoever puts it away is led back to where
  the keyboard came from (`putAway()`, `app.js`). When it goes by itself, nothing moves.
- A button that is pressed again and again, like "Next" in the print window, gets
  `aria-disabled` at the end and not `disabled`, or the keyboard loses its place.
- After a press on a button that opens another family, the title gets the focus and not the
  next button. Whoever holds Enter a little too long has still pressed it once (`ui.js`).
- A screen reader only says what changes in a place that was there before. Messages go
  through `say()` (`ui.js`), which writes them into one hidden line on the page or in the
  window. Give nothing else that appears a `role="status"` or `role="alert"`: most of it is
  never heard, the rest is heard twice, and an alert once more after every window that
  closes. A message that belongs to a window goes with it, except that something was not
  saved. What is wrong with a field goes through `tellBelow()`, which ties it to that field
  and to no other. What changes inside a window has `SPOKEN`, and is emptied and not
  hidden. Orca, the screen reader of Linux, says nothing about words that stand directly in
  `role="status"`, and only a part of what changes in several places at once. So "Another
  date" says its day in one sentence through `say()`, once nobody types any more.
- Fields that have to be filled in have `aria-required`, not `required`: with that an
  untouched form is called invalid before anybody has typed.
- Pressing twice does the same as pressing once. The second press of a double click never
  hits what has come up under it (`ui.js`). A press on a label makes a second click on its
  box, and that one always counts.
- Not every browser tells an open page that its data was erased. So never take an empty
  storage for an empty family: `ownFamily()` (`app.js`) looks at what this tab still has.
- A window that takes a moment to load does not open when somebody has gone on to
  something else. And the browser tells a moment late that a window has closed: by then
  the next one may be open, or another link in the address, or somebody has gone on. So the
  keyboard gets its place back once for each window, and not again when that is told.
- The pages of a print file are JPEG pictures, which it takes as they are. With PNG a phone
  did not answer for many seconds, and "Send…" came too late: browsers only allow it within
  five seconds after a press. If a very slow one still needs longer, the finished file waits,
  and the next press sends it. A JPEG has no transparency, so the paper is painted to the edge.
- A name is text from somebody else. It only gets into the page through `nameTag()`,
  `esc()` or `textContent`.

## Still to check with real people

Installing on an iPhone, adding the reminders to a real calendar app, the Arabic wording
with a few older readers, a screen reader, and a printed page. Ask somebody young and
somebody old to add a person, to say who is next, and to send the family to you. Watch
where they stop.
