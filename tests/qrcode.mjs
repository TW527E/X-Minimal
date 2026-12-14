import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scope = { TextEncoder };
runInNewContext(readFileSync(new URL('../src/qrcode.js', import.meta.url), 'utf8'), scope);
const LINKS = ['https://x.com/a/status/1', 'https://x.com/zane_os/status/2132015033022607616', 'https://x.com/abcdefghijklmno/status/2132015033022607616?s=20', '中文 https://x.com/'];

let zbar = true;
try { execFileSync('zbarimg', ['--version'], { stdio: 'ignore' }); } catch { zbar = false; }

test('picks the smallest version and draws the fixed patterns', () => {
  assert.equal(scope.qrMatrix('https://x.com/a/status/1').length, 25);
  assert.equal(scope.qrMatrix('x'.repeat(106)).length, 41);
  assert.equal(scope.qrMatrix('x'.repeat(107)), null);
  const grid = scope.qrMatrix(LINKS[1]), size = grid.length;
  for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    for (let i = 0; i < 7; i++) assert.ok(grid[y][x + i] && grid[y + 6][x + i] && grid[y + i][x] && grid[y + i][x + 6]);
    assert.ok(grid[y + 3][x + 3]);
  }
  for (let i = 8; i < size - 8; i++) assert.equal(grid[6][i], i % 2 === 0);
  assert.ok(grid[size - 8][8], 'dark module');
});

test('a QR reader decodes post links', { skip: !zbar && 'zbarimg is not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'xm-qr-'));
  try {
    for (const text of LINKS) {
      const grid = scope.qrMatrix(text), quiet = 4, scale = 4, side = (grid.length + quiet * 2) * scale, rows = [];
      for (let y = 0; y < side; y++) {
        const row = [];
        for (let x = 0; x < side; x++) {
          const gx = Math.floor(x / scale) - quiet, gy = Math.floor(y / scale) - quiet;
          row.push(gy >= 0 && gx >= 0 && gy < grid.length && gx < grid.length && grid[gy][gx] ? 1 : 0);
        }
        rows.push(row.join(' '));
      }
      const file = join(dir, 'code.pbm');
      writeFileSync(file, `P1\n${side} ${side}\n${rows.join('\n')}\n`);
      assert.equal(execFileSync('zbarimg', ['-q', '--raw', file], { encoding: 'utf8' }).trim(), text);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
