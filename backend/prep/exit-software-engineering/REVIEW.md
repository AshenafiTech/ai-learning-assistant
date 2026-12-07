# Software Engineering exit exam bank: review notes

Draft written by Claude (2026-12-07), 80 questions. Units follow the Ministry of Education's July 2022 draft
"Identified Competency Focus Areas and Core Courses" for BSc Software Engineering, published by Wachemo University:
https://www.wcu.edu.et/ExitExamCoreCompetancy/Identified%20Competencies,%20BSC%20in%20Software%20Engineering.docx
(6 themes, split into 8 units). The January 2023 test blueprint itself wasn't publicly available.

Code questions were compiled and run (C++ with clang++, JavaScript with node, SQL in sqlite); traversals, scheduling,
paging, subnetting and project calculations were recomputed. `programming-08` (Java) was checked by reasoning only.

Check first (depend on a convention or a fine distinction):
- `testing-pm-03` 5 equivalence partitions assumes no separate partition for non-numeric input
- `testing-pm-02` uses the 2-value boundary set (17, 18, 60, 61); some courses teach 3-value
- `testing-pm-09` cross-training a backup developer as "risk mitigation" (Pressman's usage)
- `se-design-03` Scrum: a mid-sprint request goes to the Product Owner for the backlog
- `databases-09` choosing the lossless, dependency-preserving 3NF decomposition
- `programming-06` C++ static counter not incremented by the copy constructor (verified by running)

Amharic titles in `track.json` use loanwords (ዳታቤዝ, አልጎሪዝም, ኦፕሬቲንግ ሲስተም) and need a native speaker.
When the bank has been checked, set `"review"` in `track.json` to something other than `"draft"`.

## Second check (AI, 2026-12-07)

This was a second automated check by an AI model (Claude), not a review by a lecturer; the bank stays `"review": "draft"`.
All 80 questions were read, keys and explanations checked, and options checked for a second defensible answer or a
wording giveaway. Re-run independently: every C++ snippet (clang++ with `-fsanitize=undefined,address`; no undefined
behaviour found), the JavaScript one (node), the three SQL ones (sqlite3), and simulations in Python of the stack, postfix,
BST, BFS/DFS, MST, bubble-sort, subnetting, SJF/Round Robin, FIFO paging, paging-address, binary/two's-complement,
critical-path and earned-value questions. All keys were correct. `programming-08` (Java) was checked by reasoning only,
since no Java runtime is installed.

Changes:
- `testing-pm-02`: the explanation said every other set "misses at least one side of a boundary", which is false for
  0, 18, 60, 100 (0 and 100 are outside values, just not next to the edges) → explanation now says why each other set fails.
- `testing-pm-03`: "takes whole numbers" left room for a sixth partition (non-integer or non-numeric input), and 6 is an
  option → stem now says the field accepts only whole numbers and nothing else can be typed; explanation says why
  non-numeric input needs no partition.

Still doubtful, not changed:
- `web-mobile-07`: giveaway by wording; all three distractors start "On the main thread", so the odd one out is the key.
- `testing-pm-09`: Pressman's RMMM section says avoidance "is achieved by developing a plan for risk mitigation" and uses
  this very example (backup staff for high turnover), so a Pressman-trained student might argue for "risk avoidance".
  Under the usual avoid/transfer/mitigate/accept split, mitigation is right, and Pressman also calls the steps mitigation.
- `testing-pm-03`: a student who treats "any other quantity" as one invalid partition will answer 4; counting below and
  above the range separately (5) is the usual textbook rule, but it is a convention.
- `testing-pm-02`: under 3-value boundary analysis the ideal set (17, 18, 19, 59, 60, 61) is not offered; the key is still
  the best of the four, so it is not wrong, only less complete than some courses expect.
- `web-mobile-07` (fixed after this check): the three wrong options all began "On the main thread", which gave the key away. They are now places that run on the main thread (click listener, onCreate(), onResume()), and the explanation says so.
