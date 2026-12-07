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
