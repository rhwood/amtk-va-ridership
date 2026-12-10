import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parseCsv } from '../src/build/csv.ts';

describe('parseCsv', () => {
  test('parses a header and numeric rows', () => {
    assert.deepEqual(parseCsv('Year,Month,Norfolk\n2019,1,10517\n2019,2,9941.5\n'), [
      { Year: 2019, Month: 1, Norfolk: 10517 },
      { Year: 2019, Month: 2, Norfolk: 9941.5 },
    ]);
  });

  test('skips blank lines, handles CRLF and treats empty cells as 0', () => {
    assert.deepEqual(parseCsv('Year,Month,A\r\n\r\n2020,3,\r\n'), [{ Year: 2020, Month: 3, A: 0 }]);
  });

  test('treats cells missing from the end of a row as 0', () => {
    assert.deepEqual(parseCsv('Year,Month,A,B\n2020,3,5\n'), [{ Year: 2020, Month: 3, A: 5, B: 0 }]);
  });

  test('returns no rows for an empty file', () => {
    assert.deepEqual(parseCsv(''), []);
  });

  test('rejects a value that is not a number, naming the line', () => {
    assert.throws(() => parseCsv('Year,Month\n2019,x\n'), /Line 2: "x" in column Month/);
  });
});
