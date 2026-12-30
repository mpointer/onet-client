# Changelog

## Unreleased

Behavior changes:

- `interestProfilerQuestions` throws `OnetApiError` when a question's
  `index` is not an integer in 1..form or is repeated, its `area` is not
  one of the six RIASEC areas, or its `text` is missing or empty. It used
  to check only the question count, so a duplicated index or an unknown
  area passed through typed as valid.
- `occupation`, `jobZone`, `careerOutlook` and `search` check the response
  shape and throw `OnetApiError` (status 0, body attached) when it does not
  fit. Required: an occupation's string `code` and `title`, a job zone
  `code` that is an integer 1 to 5, an outlook's `outlook.category`, and a
  string `code` and `title` on every search hit. Any other typed field may
  be absent or null but must have the right type otherwise, so for those
  fields the types are still stricter than the checks. `get`, `summary`
  and `careerReport` stay unchecked.
- `JobOutlook.salary` is now optional in the type, as it is in the O\*NET
  reference. Code that reads `outlook.salary.annual_median` needs `?.`.
- `search` returns `career: []` when the service leaves the list out, and
  `search` and `occupation` fill in `tags: {}` on any hit or occupation
  that has none.

## 0.2.0

Behavior changes:

- `details()` throws `OnetApiError` when pagination stops before the
  report's `total` (for example a `next` link that is not followed),
  instead of returning a partial list. `all: false` is unchanged.
- `parseCareerInterestTypes` leaves out a code that lacks any of the six
  OI rows, instead of filling the missing areas with 0.
- `summary`, `careerReport` and `details` reject a resource name that is
  not lowercase letters and underscores. `..` used to resolve one path
  segment up.
- A 2xx response whose body is not JSON throws `OnetApiError`, not a raw
  `SyntaxError`.

Fixes:

- `resolveCode` returns null when the search response has no `career` list.
- The release workflow pins npm 11 instead of `npm@latest`.

## 0.1.0

First release. Extracted from a production career-guidance application's
`src/lib/onet*.ts` (keyword search and occupation verification, details
reports for embeddings and skills gaps, the hosted Mini-IP for students,
and bulk-file parsers for release validation and Holland-code backfills).

- `OnetClient`: `X-API-Key` GETs with one 429 retry after 200 ms, typed
  `OnetApiError`, `next`-link pagination pinned to the base URL, code
  validation before any URL is built.
- Typed reports: My Next Move search and `job_outlook`, O\*NET OnLine
  occupation overview, `summary/job_zone`, every `details/*` resource with
  pages collected, RIASEC scores and Holland code from `details/interests`,
  and `occupationSummary` for the four in parallel with per-part errors.
- Interest Profiler: 30 and 60 item question sets with pagination and a
  count check, hosted scoring, answer-string building and validation,
  `computeItemSetVersion`.
- Helpers for O\*NET-SOC codes, RIASEC tables and Holland codes, and the
  bulk "Occupation Data" and "Career Interest Types" files.
