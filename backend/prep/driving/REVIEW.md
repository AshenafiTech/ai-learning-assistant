# Driver's license theory bank: review notes

This is an AI check (2026-12-07), not a driving instructor's review. All 68 questions in `questions.json` were checked against
general road-safety rules, right-hand traffic and Vienna-convention signs, with the pictures read from `RoadSign.jsx`.
Every answer key was found correct and every picture matches its question. The bank states no Ethiopian speed limits, fines,
blood-alcohol limits or legal distances (60 km/h appears only as the number on a sign and in a made-up scenario).

## Changes

- `hazards-04`: Amharic option A and explanation said full beam "deafens" (ያደነቁራል) the other driver, not "dazzles" → changed to ዓይን ማጥበርበር (dazzle the eyes).
- `hazards-05`: Amharic question and option C used the same "deafen" verb (አደነቆርዎ, ለማደንቆር) → changed to ዓይንዎን ያጥበረብራል / ዓይን ለማጥበርበር.
- `signs-06`: Amharic distractor "መዞር ተፈቅዷል" means "turning / going round is allowed", not "U-turns are allowed", and could be read as describing a roundabout → changed to "ወደ ኋላ መዞር (ዩ-ተርን) ተፈቅዷል".
- `responsibility-07`: Amharic distractor "ፖሊስ ሊፈልግዎት ይችላል" means "the police may search for you", not "the police can look you up" → changed to "ፖሊስ መረጃዎን ፈልጎ ማግኘት ይችላል".

## For a driving instructor to check first

1. `priority-01`, `priority-03`: giving way to traffic already on a roundabout, and signalling right to leave. This is the general
   right-hand-traffic rule. A practice-test site says Ethiopia's traffic regulation (reportedly Regulation No. 557/2024, Art. 33)
   says the same, but I did not see the legal text. Roundabout priority differs between countries, so confirm it.
2. `responsibility-05`: seatbelts for every passenger. A May 2026 Addis Fortune report says the rule was extended from front
   seats to all occupants. I did not see the gazetted text or whether large buses are exempt. The question is framed as safety
   advice ("should"); check that it matches what the official test asks.
3. `responsibility-06`: child in the back, in a child seat. Ethiopia's child-seat directive was reported as a draft. The question
   is safety advice, not law; check that the official test doesn't expect a different answer.
4. `speed-04`: the "two-second rule". This is a teaching number, not law. Ethiopian driving schools may teach a different gap
   (for example three seconds, or a distance in metres).
5. `speed-05`: "at least twice the gap on a wet road". This is the same kind of teaching rule as in `speed-04`; confirm local teaching.
6. `signs-11`: the correct answer says a no-parking sign still lets you stop briefly to let people in or out. That depends on how
   Ethiopian rules define parking and stopping.
7. `signs-05`: the picture is a walking figure in a warning triangle, with no crossing stripes. In some sign sets that means
   "pedestrians on the road" rather than "pedestrian crossing". Check it against the Ethiopian sign chart.
8. `signs-04`, `signs-16`: the bend sign is drawn as a right-angled arrow, and the hospital sign as a white H on blue. Confirm that
   students will see these designs in the Ethiopian sign chart. Some countries draw the bend as a curve without an arrowhead,
   and the hospital as a bed.
9. `hazards-02`, `priority-06`: stopping for a pedestrian who is waiting at a zebra crossing, and for one already crossing the road
   you turn into. Confirm the exact Ethiopian duty (waiting or already on the crossing).
10. `emergencies-06`, `emergencies-07`: the warning triangle goes "well behind" the car. The regulation may give a distance; the
    bank deliberately gives none.
11. `track.json`: the mock exam has 25 questions in 25 minutes, with no pass mark. This hasn't been checked against the official
    theory test format.
12. Amharic, for a native speaker: the new dazzle wording (ዓይን ማጥበርበር) in `hazards-04` and `hazards-05`, ዩ-ተርን in
    `signs-06`, and the everyday words ጡሩምባ (horn) and ፍሬቻ (indicator).

When the bank has been checked, set `"review"` in `track.json` to something other than `"draft"`.
