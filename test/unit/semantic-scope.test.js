import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSubmissionConstraints } from '../../src/checker.js';

test('a banned routine can still satisfy an independent in-place requirement', async () => {
  const result = await checkSubmissionConstraints({
    statement: 'Move the first element to the end.',
    constraints: [
      { id: 'library', text: 'Do not call `std::rotate`.' },
      { id: 'space', text: 'Permute the input in place without a second array.' },
    ],
    code: [
      '#include <algorithm>',
      'int main() {',
      '  int data[] = {4, 1, 3};',
      '  std::rotate(data, data + 1, data + 3);',
      '}',
    ].join('\n'),
    modelOff: false,
    callModel: async ({ prompt }) => {
      assert.doesNotMatch(prompt, /Do not call/);
      assert.match(prompt, /4: +std::rotate/);
      assert.match(prompt, /Permute the input in place/);
      return {
        responseText: JSON.stringify({
          verdicts: [{ constraint: 'space', verdict: 'pass', evidence: [] }],
        }),
      };
    },
  });
  const [library, space] = result.verdicts;
  assert.equal(library.verdict, 'violation');
  assert.equal(library.reason, 'hard-rule');
  assert.equal(space.verdict, 'pass');
  assert.deepEqual(space.evidence, []);
});

test('ownership evidence stays with the release rule even if model verdicts arrive in reverse order', async () => {
  const overwrite = 'pixels = new unsigned char[width * height];';
  const result = await checkSubmissionConstraints({
    statement: 'Resize a grayscale image.',
    constraints: [
      { id: 'size', text: 'Allocate one byte per pixel.' },
      { id: 'lifetime', text: 'Release every allocation before exiting.' },
    ],
    code: [
      'int main() {',
      '  int width = 16, height = 12;',
      '  auto pixels = new unsigned char[width * height];',
      '  width *= 2;',
      '  ' + overwrite,
      '  delete[] pixels;',
      '}',
    ].join('\n'),
    modelOff: false,
    callModel: async () => ({
      responseText: JSON.stringify({
        verdicts: [
          {
            constraint: 'lifetime',
            verdict: 'violation',
            evidence: [{ line: 5, text: overwrite }],
          },
          { constraint: 'size', verdict: 'pass', evidence: [] },
        ],
      }),
    }),
  });
  const [size, lifetime] = result.verdicts;
  assert.equal(size.verdict, 'pass');
  assert.deepEqual(size.evidence, []);
  assert.equal(lifetime.verdict, 'violation');
  assert.deepEqual(lifetime.evidence, [{ line: 5, text: overwrite }]);
});
