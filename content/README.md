# Question bank format

Each `.txt` file holds any number of questions. `npm run bank` compiles them into `src/data/bank.json` and stops with an error if anything is malformed; `npm run bank -- --verbose` also lists warnings (such as a wrong choice without an explanation).

## Logical Reasoning

```
=== fl-001 | FL | 3 | CAU
Stimulus. A blank line starts a new paragraph; "Name:" at the start of a
paragraph is shown in bold, for dialogues.
? The reasoning in the argument is flawed because the argument
A) first choice
B) second choice
C) third choice
D) fourth choice
E) fifth choice
* B
> Why B is right: the takeaway.
- A: why A is wrong
- C: why C is wrong
- D: why D is wrong
- E: why E is wrong
```

Header: `id | type | difficulty 1–5 | pattern tag (optional)`.

## Reading Comprehension

A passage header comes first; every question after it, up to the next passage, belongs to it.

```
### rc01 | Law | Passage title | comp
Passage text. Blank line = new paragraph. For paired passages add "comp" to the
header and put "Passage A" and "Passage B" on lines of their own.

=== rc01-1 | RMP | 2
? Which one of the following most accurately expresses the main point of the passage?
...
```

## Codes

| Group | Types |
| --- | --- |
| Argument analysis | `FL` flaw · `NA` necessary assumption · `SA` sufficient assumption · `ST` strengthen · `WK` weaken · `EV` evaluate · `PJ` principle (justify) |
| Inference | `MBT` must be true · `MSS` most strongly supported · `MBF` cannot be true · `PX` explain a discrepancy · `PA` principle (apply) |
| Structure | `MC` main conclusion · `RL` role of a statement · `MR` method of reasoning · `PI` point at issue · `PR` parallel reasoning · `PF` parallel flaw |
| Reading | `RMP` main point · `RD` detail · `RI` inference · `RF` function · `RA` attitude · `RN` analogy · `RS` strengthen/weaken · `RO` organization · `RX` comparing passages |

Pattern tags: `CAU` cause and effect · `CON` conditional logic · `NUM` numbers and percentages · `SAM` samples and surveys · `ANA` analogies · `TERM` shifting terms · `SRC` sources and attacks · `PLAN` plans and predictions · `VAL` values and principles.

IDs are permanent: progress is stored against them. Never rename or reuse one.
