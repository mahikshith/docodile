import test from 'node:test';
import assert from 'node:assert/strict';
import { evalFormula, fillFormulas } from '../dist/xlsx-formula.js';

const grid = [['Item', 'Qty', 'Price', 'Total'], ['Widget', '3', '2.5', ''], ['Gadget', '10', '19.99', ''], ['Sum', '', '', '']];
const get = (c, r) => grid[r]?.[c] ?? '';

test('everyday arithmetic and references', () => {
  assert.equal(evalFormula('=B2*C2', get), 7.5);
  assert.equal(evalFormula('B3*C3', get), 199.9);
  assert.equal(evalFormula('=(1+2)*3-4/2', get), 7);
  assert.equal(evalFormula('=2^3^2', get), 512);
  assert.equal(evalFormula('=-B2+10%', get), -2.9);
  assert.equal(evalFormula('=0.1+0.2', get), 0.3);
  assert.equal(evalFormula('=$B$2+b3', get), 13);
});

test('functions skip text and blanks in a range', () => {
  assert.equal(evalFormula('=SUM(B1:B4)', get), 13);
  assert.equal(evalFormula('=AVERAGE(B2:B3)', get), 6.5);
  assert.equal(evalFormula('=MAX(B2:C3)', get), 19.99);
  assert.equal(evalFormula('=COUNT(A1:D4)', get), 4);
  assert.equal(evalFormula('=ROUND(C3*B3, 0)', get), 200);
  assert.equal(evalFormula('=SUM(B2, C2, 1)', get), 6.5);
});

test('what it cannot do, it refuses', () => {
  for (const f of ['=VLOOKUP(A1,B:C,2)', '=A1&"x"', '=IF(B2>1,1,2)', '=Sheet2!A1', '=1/0', '=A1+1', '=SUM(']) assert.throws(() => evalFormula(f, get), f);
});

test('missing results are filled in, chains and loops included', () => {
  const rows = grid.map((r) => [...r]);
  fillFormulas(rows, [{ row: 3, col: 3, formula: 'SUM(D2:D3)' }, { row: 1, col: 3, formula: 'B2*C2' }, { row: 2, col: 3, formula: 'B3*C3' }, { row: 3, col: 1, formula: 'VLOOKUP(1,A:B,2)' }]);
  assert.equal(rows[1][3], '7.5'); assert.equal(rows[2][3], '199.9');
  assert.equal(rows[3][3], '207.4', 'a sum of cells that were themselves formulas');
  assert.equal(rows[3][1], '=VLOOKUP(1,A:B,2)', 'shown as text, not left blank');
  const loop = [['', '']];
  fillFormulas(loop, [{ row: 0, col: 0, formula: 'B1+1' }, { row: 0, col: 1, formula: 'A1+1' }]);
  assert.ok(loop[0].every((v) => v.startsWith('=')));
});
