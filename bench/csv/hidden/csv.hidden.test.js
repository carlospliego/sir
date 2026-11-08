'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv } = require('../../src/csv');

test('splits fields and records', () => assert.deepEqual(parseCsv('a,b\nc,d'), [['a', 'b'], ['c', 'd']]));
test('accepts CRLF and LF in one input', () => assert.deepEqual(parseCsv('a,b\r\nc,d\ne,f'), [['a', 'b'], ['c', 'd'], ['e', 'f']]));
test('quoted fields keep commas and line breaks as written', () => {
  assert.deepEqual(parseCsv('"a,b","c\nd",e'), [['a,b', 'c\nd', 'e']]);
  assert.deepEqual(parseCsv('"x\r\ny"'), [['x\r\ny']]);
});
test('a doubled quote inside quotes is one quote', () => assert.deepEqual(parseCsv('"say ""hi"""'), [['say "hi"']]));
test('a quote inside an unquoted field is ordinary', () => assert.deepEqual(parseCsv('a"b,c'), [['a"b', 'c']]));
test('empty fields are kept', () => {
  assert.deepEqual(parseCsv('a,,b'), [['a', '', 'b']]);
  assert.deepEqual(parseCsv(','), [['', '']]);
  assert.deepEqual(parseCsv('a,'), [['a', '']]);
  assert.deepEqual(parseCsv('""'), [['']]);
});
test('one trailing line break adds no row', () => {
  assert.deepEqual(parseCsv('a,b\n'), [['a', 'b']]);
  assert.deepEqual(parseCsv('a,b\r\n'), [['a', 'b']]);
});
test('an empty line between records is a row with one empty field', () => assert.deepEqual(parseCsv('a\n\nb'), [['a'], [''], ['b']]));
test('an empty string has no rows', () => assert.deepEqual(parseCsv(''), []));
test('whitespace is not trimmed', () => assert.deepEqual(parseCsv(' a , b '), [[' a ', ' b ']]));
test('text after a closing quote is a SyntaxError naming the field\'s line', () => {
  assert.throws(() => parseCsv('"a"b'), (e) => e instanceof SyntaxError && /line 1\b/.test(e.message));
  assert.throws(() => parseCsv('x\ny\n"a" ,b'), (e) => e instanceof SyntaxError && /line 3\b/.test(e.message));
});
test('an unterminated quote is a SyntaxError naming the line it started on', () => {
  assert.throws(() => parseCsv('a\n"b\nc'), (e) => e instanceof SyntaxError && /line 2\b/.test(e.message));
});
test('line numbers count breaks inside quoted fields', () => {
  assert.throws(() => parseCsv('"a\nb"\n"c"d'), (e) => e instanceof SyntaxError && /line 3\b/.test(e.message));
});
test('a non-string is a TypeError', () => {
  assert.throws(() => parseCsv(null), TypeError);
  assert.throws(() => parseCsv(42), TypeError);
});
