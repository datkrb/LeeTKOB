import { listenForTest } from '../test/listen.js';
import { test, expect } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { open } from '../src/db.js';
import { createApp } from '../src/app.js';
import { runWorkerOnce } from '../src/worker.js';

test('two students receive published marks and only the owner can appeal', async ({ browser }) => {
  const db = open(':memory:', { seed: 'accounts' });
  const server = createApp(db);
  const base = await listenForTest(server);
  const pages = [];
  async function signIn(token) {
    const page = await browser.newPage();
    pages.push(page);
    await page.goto(base + '/app');
    await page.getByPlaceholder('access token').fill(token);
    await page.getByText('Sign in', { exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Labs' })).toBeVisible();
    return page;
  }
  const apiAppeal = (token) =>
    fetch(base + '/api/submissions/2/appeals', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token },
      body: JSON.stringify({ constraint: 'C1', reason: 'Please review.' }),
    });
  async function deniedAppeal(page, error) {
    await page.getByRole('link', { name: '← Labs' }).click();
    await page.getByText('Appeal by submission number').click();
    await page.getByLabel('Submission number', { exact: true }).fill('2');
    await page.getByLabel('Constraint code').fill('C1');
    await page.getByLabel('Appeal reason').fill('Please check my submission.');
    await page.getByRole('button', { name: 'Submit appeal' }).click();
    await expect(page.getByRole('alert')).toContainText(error);
    await expect(page.locator('main')).not.toContainText('std::sort');
    await page.getByText('#1 Sorting').click();
  }
  try {
    const ta = await signIn('tok-ta-a');
    await ta.getByText('+ New lab').click();
    await ta.locator('#f-title').fill('Sorting');
    await ta.locator('#f-constraints').fill(
      JSON.stringify([
        { text: 'Do not call `std::sort`.', deduction: 3 },
        { text: 'Use merge sort.', deduction: 2 },
      ]),
    );
    await ta.locator('input[type=file]').setInputFiles(
      ['01.in', '01.out'].map((name) => ({
        name,
        mimeType: 'text/plain',
        buffer: Buffer.from('1'),
      })),
    );
    await ta.getByRole('button', { name: 'Create lab' }).click();
    await expect(ta.getByText('#1 Sorting')).toBeVisible();
    const students = [];
    for (const [index, token] of ['tok-stu1', 'tok-stu2'].entries()) {
      const page = await signIn(token);
      students.push(page);
      await page.getByText('#1 Sorting').click();
      await expect(page.getByRole('heading', { name: 'My submissions' })).toBeVisible();
      await expect(page.locator('main')).not.toContainText('null');
      await page
        .locator('#f-code')
        .fill(index ? 'int main(){int a[2];std::sort(a,a+2);}' : 'int main(){}');
      await page.getByRole('button', { name: 'Submit' }).click();
      await expect(page.locator('td .queued')).toBeVisible();
      await runWorkerOnce(db, {
        judgeCode: async () => ({ status: 'accepted' }),
        modelOff: false,
        callModel: async () => ({
          responseText: JSON.stringify({
            verdicts: [{ constraint: 'C2', verdict: 'pass', evidence: [] }],
          }),
        }),
      });
      await expect(page.locator('td .accepted')).toBeVisible();
    }
    await expect(ta.getByText('Appeal by submission number')).toHaveCount(0);
    await deniedAppeal(students[1], '409 not-published');
    expect((await apiAppeal('tok-stu2')).status).toBe(409);
    db.prepare('UPDATE lab_schedule SET deadline=?').run(Date.now() - 1);
    await ta.getByText('review queue').click();
    await ta.getByRole('button', { name: 'Confirm violation' }).click();
    await ta.getByRole('button', { name: 'Pass', exact: true }).first().click();
    await ta.getByRole('button', { name: 'Publish grades' }).click();
    await expect(ta.getByRole('status')).toContainText('Published at');
    for (const [i, page] of students.entries()) {
      await page.getByText('#' + (i + 1), { exact: true }).click();
      await expect(page.getByText(i ? '7 / 10' : '10 / 10', { exact: true })).toBeVisible();
    }
    const student = students[1];
    await student.getByLabel('Appeal reason').fill('This line was unreachable.');
    await student.getByRole('button', { name: 'Submit appeal' }).click();
    await expect(student.getByText('This line was unreachable.')).toBeVisible();
    await ta.getByRole('link', { name: 'Appeals' }).click();
    await ta.getByLabel('Decision reason').fill('The call is unconditional.');
    await ta.getByRole('button', { name: 'Reject' }).click();
    await expect(student.getByText('The call is unconditional.')).toBeVisible({ timeout: 8000 });
    await deniedAppeal(students[0], '404 not-found');
    expect((await apiAppeal('tok-stu1')).status).toBe(404);
  } finally {
    await Promise.all(pages.map((page) => page.close()));
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
