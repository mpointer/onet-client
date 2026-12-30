import { describe, it, expect } from 'vitest';
import { OnetApiError } from '../src/index.js';
import { checkJobOutlook, checkJobZone, checkOccupation, checkSearchPage } from '../src/guards.js';
import { client, json } from './helpers.js';

const occ = { code: '17-2051.00', title: 'Civil Engineers', description: 'd', tags: {} };

describe('shape checks', () => {
  it('rejects a body that is not an object, for every report', () => {
    for (const check of [checkSearchPage, checkOccupation, checkJobZone, checkJobOutlook]) {
      for (const body of [null, 'text', 7, [occ]]) expect(check(body)).toMatch(/response must be an object/);
    }
  });

  it('occupation needs a string code and title, and tolerates absent optional fields', () => {
    expect(checkOccupation({ code: '17-2051.00', title: 'Civil Engineers' })).toBeNull();
    expect(checkOccupation({ ...occ, anything_new: [1, 2] })).toBeNull();
    expect(checkOccupation({ title: 'Civil Engineers' })).toMatch(/code must be a string; got nothing/);
    expect(checkOccupation({ ...occ, title: 5 })).toMatch(/title must be a string; got 5/);
    expect(checkOccupation({ ...occ, description: null, also_see: null })).toBeNull();
    expect(checkOccupation({ ...occ, description: 7 })).toMatch(/description must be a string/);
    expect(checkOccupation({ ...occ, tags: [] })).toMatch(/tags must be an object/);
    expect(checkOccupation({ ...occ, bright_outlook: 'grow' })).toMatch(/bright_outlook must be an array/);
    expect(checkOccupation({ ...occ, bright_outlook: [{ title: 'Grow Rapidly' }] })).toMatch(/bright_outlook\[0\]\.code must be a string/);
    expect(checkOccupation({ ...occ, also_see: [{ code: '17-2051.01' }] })).toMatch(/also_see\[0\]\.title must be a string/);
    expect(checkOccupation({ ...occ, sample_of_reported_titles: ['Engineer', 3] })).toMatch(/sample_of_reported_titles\[1\] must be a string/);
    expect(checkOccupation({ ...occ, summary_contents: [null] })).toMatch(/summary_contents\[0\] must be an object/);
  });

  it('job zone needs an integer code 1 to 5', () => {
    expect(checkJobZone({ code: 4, title: 'Job Zone Four' })).toBeNull();
    for (const bad of [0, 6, 2.5, '4', undefined]) expect(checkJobZone({ code: bad })).toMatch(/code must be a job zone 1 to 5/);
    expect(checkJobZone({ code: 4, education: 12 })).toMatch(/education must be a string/);
  });

  it('job outlook needs outlook.category; salary and bright_outlook may be absent', () => {
    const outlook = { category: 'Average', description: 'x' };
    expect(checkJobOutlook({ outlook })).toBeNull();
    expect(checkJobOutlook({ outlook, salary: { soc_code: '49-9021', annual_median_over: 239200, hourly_median: 28.75 } })).toBeNull();
    expect(checkJobOutlook({ salary: {} })).toMatch(/outlook must be an object; got nothing/);
    expect(checkJobOutlook({ outlook: {} })).toMatch(/outlook\.category must be a string/);
    expect(checkJobOutlook({ outlook, salary: null })).toBeNull();
    expect(checkJobOutlook({ outlook, salary: { soc_code: '49-9021', note: 'estimate', unit: { a: 1 } } })).toBeNull();
    expect(checkJobOutlook({ outlook, salary: { hourly_90th_percentile_over: 'high' } })).toMatch(/salary\.hourly_90th_percentile_over must be a number/);
    expect(checkJobOutlook({ outlook, salary: [] })).toMatch(/salary must be an object/);
    expect(checkJobOutlook({ outlook, salary: { annual_median: '59810' } })).toMatch(/salary\.annual_median must be a number; got "59810"/);
    expect(checkJobOutlook({ outlook, salary: { soc_code: 499021 } })).toMatch(/salary\.soc_code must be a string/);
    expect(checkJobOutlook({ outlook, bright_outlook: [{}] })).toMatch(/bright_outlook\[0\]\.code must be a string/);
  });

  it('search page checks each career and allows the list to be absent', () => {
    expect(checkSearchPage({ start: 1, end: 0, total: 0 })).toBeNull();
    expect(checkSearchPage({ career: [{ code: '17-1011.00', title: 'Architects', tags: {} }] })).toBeNull();
    expect(checkSearchPage({ career: {} })).toMatch(/career must be an array/);
    expect(checkSearchPage({ career: [{ title: 'Architects' }] })).toMatch(/career\[0\]\.code must be a string/);
    expect(checkSearchPage({ total: '61', career: [] })).toMatch(/total must be a number/);
  });

  it('truncates a long offending value in the reason', () => {
    expect(checkOccupation({ code: 'x'.repeat(200) + 1, title: {} as unknown })!.length).toBeLessThan(120);
  });
});

describe('typed reports refuse a malformed body', () => {
  it('occupation, jobZone, careerOutlook and search throw OnetApiError with the body attached', async () => {
    const { client: c } = client({
      '/online/occupations/17-2051.00/': () => json({ title: 'Civil Engineers' }),
      '/online/occupations/17-2051.00/summary/job_zone': () => json({ code: 'four' }),
      '/mnm/careers/17-2051.00/job_outlook': () => json({ salary: {} }),
      '/mnm/search': () => json({ career: 'none' }),
    });
    await expect(c.occupation('17-2051.00')).rejects.toThrow(/Malformed occupation from online\/occupations\/17-2051.00\/: code must be a string/);
    await expect(c.jobZone('17-2051.00')).rejects.toThrow(/Malformed job zone/);
    await expect(c.careerOutlook('17-2051.00')).rejects.toThrow(/Malformed job outlook/);
    const err = await c.search('architect').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OnetApiError);
    expect(err).toMatchObject({ status: 0, body: { career: 'none' } });
    expect((err as OnetApiError).url).toContain('/mnm/search?keyword=architect');
  });

  it('search and occupation fill in empty tags when the service leaves them out', async () => {
    const { client: c } = client({
      '/mnm/search': () => json({ start: 1, end: 1, total: 1, career: [{ code: '17-1011.00', title: 'Architects' }] }),
      '/online/occupations/17-2051.00/': () => json({ code: '17-2051.00', title: 'Civil Engineers', also_see: [{ code: '17-2051.01', title: 'Transportation Engineers' }] }),
    });
    expect((await c.search('architect')).career[0]!.tags).toEqual({});
    const o = await c.occupation('17-2051.00');
    expect(o.tags).toEqual({});
    expect(o.also_see![0]!.tags).toEqual({});
  });

  it('search fills in an empty career list when the service leaves it out', async () => {
    const { client: c } = client({ '/mnm/search': () => json({ start: 1, end: 0, total: 0 }) });
    expect((await c.search('zzzz')).career).toEqual([]);
    expect(await c.resolveCode('zzzz')).toBeNull();
  });

  it('occupationSummary records a malformed optional report in errors and keeps the occupation', async () => {
    const { client: c } = client({
      '/online/occupations/17-2051.00/': () => json(occ),
      '/online/occupations/17-2051.00/summary/job_zone': () => json({ code: 9 }),
      '/mnm/careers/17-2051.00/job_outlook': () => json({ outlook: { category: 'Bright', description: 'x' } }),
      '/online/occupations/17-2051.00/details/interests': () => json({ start: 1, end: 0, total: 0, element: [] }),
    });
    const s = await c.occupationSummary('17-2051.00');
    expect(s.occupation.title).toBe('Civil Engineers');
    expect(s.jobZone).toBeNull();
    expect(s.errors.jobZone).toBeInstanceOf(OnetApiError);
    expect(s.outlook?.salary).toBeUndefined();
  });
});
