/**
 * Runtime shape checks for the typed reports. Each returns null when the
 * body is usable as its type, else a short reason the client puts in an
 * `OnetApiError`.
 *
 * The checks are deliberately narrow. A field the report is useless without
 * (an occupation's code and title, a job zone's number, an outlook's
 * category) must be present with the right type. Every other field is
 * checked only when present: a wrong type fails, an absent or null field
 * does not, so a report the service trims for one occupation still comes
 * back. That leaves the types stricter than the checks for those fields
 * (an occupation's `description`, the job zone texts, `outlook.description`,
 * the page counts, a career's `href`). Unknown extra fields are never an
 * error.
 */

type Obj = Record<string, unknown>;

const SALARY_NUMBERS = ['annual', 'hourly'].flatMap((period) =>
  ['10th_percentile', 'median', '90th_percentile'].flatMap((stat) => [`${period}_${stat}`, `${period}_${stat}_over`]));

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function show(v: unknown): string {
  if (v === undefined) return 'nothing';
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
}

type Kind = 'string' | 'number' | 'boolean' | 'object' | 'array';

function isKind(v: unknown, kind: Kind): boolean {
  if (kind === 'array') return Array.isArray(v);
  if (kind === 'object') return isObj(v);
  if (kind === 'number') return typeof v === 'number' && Number.isFinite(v);
  return typeof v === kind;
}

/** `o[key]` must be present and of `kind`. */
function need(o: Obj, key: string, kind: Kind, at = ''): string | null {
  return isKind(o[key], kind) ? null : `${at}${key} must be ${kind === 'array' || kind === 'object' ? 'an' : 'a'} ${kind}; got ${show(o[key])}`;
}

/** `o[key]` may be absent or null, but otherwise must be of `kind`. */
function opt(o: Obj, key: string, kind: Kind, at = ''): string | null {
  return o[key] === undefined || o[key] === null ? null : need(o, key, kind, at);
}

function first(...reasons: Array<string | null>): string | null {
  return reasons.find((r) => r !== null) ?? null;
}

/** Every item of an optional list passes `check`. */
function optList(o: Obj, key: string, check: (item: unknown, at: string) => string | null, at = ''): string | null {
  const list = o[key];
  if (list === undefined || list === null) return null;
  if (!Array.isArray(list)) return need(o, key, 'array', at);
  for (let i = 0; i < list.length; i++) {
    const reason = check(list[i], `${at}${key}[${i}]`);
    if (reason) return reason;
  }
  return null;
}

function checkCareer(item: unknown, at: string): string | null {
  if (!isObj(item)) return `${at} must be an object; got ${show(item)}`;
  return first(need(item, 'code', 'string', `${at}.`), need(item, 'title', 'string', `${at}.`), opt(item, 'href', 'string', `${at}.`), opt(item, 'tags', 'object', `${at}.`));
}

function checkCodeTitle(item: unknown, at: string): string | null {
  if (!isObj(item)) return `${at} must be an object; got ${show(item)}`;
  return first(need(item, 'code', 'string', `${at}.`), opt(item, 'title', 'string', `${at}.`), opt(item, 'href', 'string', `${at}.`));
}

function checkLink(item: unknown, at: string): string | null {
  if (!isObj(item)) return `${at} must be an object; got ${show(item)}`;
  return first(opt(item, 'href', 'string', `${at}.`), opt(item, 'title', 'string', `${at}.`));
}

/** `/mnm/search`. `career` and a hit's `tags` may be absent (the client fills in empty ones). */
export function checkSearchPage(body: unknown): string | null {
  if (!isObj(body)) return `response must be an object; got ${show(body)}`;
  return first(opt(body, 'start', 'number'), opt(body, 'end', 'number'), opt(body, 'total', 'number'), optList(body, 'career', checkCareer));
}

/** `/online/occupations/{code}/`. */
export function checkOccupation(body: unknown): string | null {
  if (!isObj(body)) return `response must be an object; got ${show(body)}`;
  return first(
    need(body, 'code', 'string'),
    need(body, 'title', 'string'),
    opt(body, 'description', 'string'),
    opt(body, 'tags', 'object'),
    optList(body, 'sample_of_reported_titles', (item, at) => (typeof item === 'string' ? null : `${at} must be a string; got ${show(item)}`)),
    optList(body, 'also_see', checkCareer),
    optList(body, 'bright_outlook', checkCodeTitle),
    opt(body, 'updated', 'object'),
    optList(body, 'summary_contents', checkLink),
    optList(body, 'details_contents', checkLink),
    optList(body, 'custom_contents', checkLink),
  );
}

/** `/online/occupations/{code}/summary/job_zone`. */
export function checkJobZone(body: unknown): string | null {
  if (!isObj(body)) return `response must be an object; got ${show(body)}`;
  const zone = body.code;
  if (typeof zone !== 'number' || !Number.isInteger(zone) || zone < 1 || zone > 5) {
    return `code must be a job zone 1 to 5; got ${show(zone)}`;
  }
  return first(...['title', 'education', 'related_experience', 'job_training', 'job_zone_examples', 'svp_range'].map((k) => opt(body, k, 'string')));
}

/** `/mnm/careers/{code}/job_outlook`. `salary` and `bright_outlook` are optional in the service's own reference. */
export function checkJobOutlook(body: unknown): string | null {
  if (!isObj(body)) return `response must be an object; got ${show(body)}`;
  const outlook = body.outlook;
  if (!isObj(outlook)) return need(body, 'outlook', 'object');
  const salary = body.salary ?? undefined;
  if (salary !== undefined && !isObj(salary)) return need(body, 'salary', 'object');
  return first(
    need(outlook, 'category', 'string', 'outlook.'),
    opt(outlook, 'description', 'string', 'outlook.'),
    optList(body, 'bright_outlook', checkCodeTitle),
    ...(salary ? [opt(salary, 'soc_code', 'string', 'salary.'), ...SALARY_NUMBERS.map((k) => opt(salary, k, 'number', 'salary.'))] : []),
  );
}
