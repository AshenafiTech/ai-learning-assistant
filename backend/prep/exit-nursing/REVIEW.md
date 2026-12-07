# Nursing exit exam bank: review notes

Draft written by Claude (2026-12-07), 79 questions. Units follow the Ministry of Education's "Test Blueprint Manual for
National Exit Examination" (2015 E.C., BSc Comprehensive Nursing, Feb 2023), seen in a third-party copy:
https://www.slideshare.net/slideshow/comprehensive-nursingdocx/264100577. Question counts per unit roughly follow the
blueprint's shares (patient care 77%, scholarly 9.7%, leadership 5.7%, health promotion 4%, professionalism 3.8%).
There is no pharmacology unit because the blueprint has none; drug questions sit in the clinical units.

Check first (practice varies, or may be outside the Ethiopian curriculum):
- `medsurg-1-06` oxygen target (88–92%) in COPD with CO2 retention
- `medsurg-1-08` disconnected chest drain: tube end under sterile water
- `fundamentals-07` first aid after a needlestick (older local IP manuals may differ)
- `child-health-06` IMNCI fast-breathing cut-offs
- `child-health-07` Holliday–Segar fluid calculation (may not be taught)
- `child-health-10` why F-75 is used in the stabilisation phase
- `maternity-05` active management of the third stage of labour
- `maternity-06` positioning for cord prolapse
- `mental-health-03` names of the nurse–patient relationship phases (differ between textbooks)
- `leadership-02` delegation to a "nursing assistant" (role varies between hospitals)
- `leadership-06` elements of malpractice

Amharic titles in `track.json` need a native speaker, especially ቴራፒዩቲክ ተግባቦት, የነርሲንግ መሠረቶች and ጤና ማበልጸግ.
When the bank has been checked, set `"review"` in `track.json` to something other than `"draft"`.

## Second check (AI, 2026-12-07)

An independent AI check (Claude), not a lecturer's review: all 79 questions were checked for the key, ambiguous
distractors, explanation accuracy, outdated or country-dependent guidance, and wording that gives the answer away.
Calculations were recomputed (drip rate, Naegele, Apgar, rule of nines, Holliday–Segar, CFR, sensitivity). The bank
still needs a nursing lecturer's review before `"review"` leaves `"draft"`.

Changes:
- `research-01`: the keyed option "The dependent (outcome) variable" gave the answer away (the stem describes an
  outcome) → removed "(outcome)"; the option is now "The dependent variable".
- `mental-health-01`: the explanation called "Tell me more about feeling that way" a broad opening; in the usual
  classification (e.g. Townsend) it is exploring → relabelled as exploring.

Still doubtful, not changed:
- `maternity-05`: the explanation lists uterine massage as part of active management. That is the classic three-step
  AMTSL still taught in Ethiopian BEmONC, but WHO (2012) no longer recommends sustained uterine massage once
  oxytocin has been given, and makes controlled cord traction optional. The key (oxytocin within a minute) is safe
  under both.
- `leadership-06`: the explanation calls the event a "near miss". That fits AHRQ usage; under WHO's patient-safety
  terms an error that reached the patient without harm is a "no-harm incident". The key is not affected.
- `leadership-02`: content is standard (Marquis & Huston), but "trained nursing assistant" may not match a cadre on
  Ethiopian wards; a lecturer may prefer "unlicensed assistive personnel" or a local term.
- `medsurg-1-08`: water-seal immersion is the textbook answer (Brunner, Lewis); some UK drain guidance says to
  reconnect at once and never clamp, which does not conflict with the key but may make "leave open" look arguable to
  some readers.
- Flagged items checked and judged sound: `medsurg-1-06` (88–92% matches GOLD/BTS and Ethiopian STG),
  `fundamentals-07` (no squeezing, no bleach, matches WHO PEP first aid), `child-health-06` (IMNCI cut-offs correct),
  `child-health-07` (the WHO Pocket Book uses the same formula; 1,250 mL is right), `child-health-10`, `maternity-06`,
  `mental-health-03` ("orientation" is the phase name in both Peplau's and Stuart's models).
