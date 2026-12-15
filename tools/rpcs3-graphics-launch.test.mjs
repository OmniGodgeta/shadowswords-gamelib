import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('LittleBigPlanet uses its profile only while that file is present', () => {
  const src = fs.readFileSync(new URL('../server/arcade-server.mjs', import.meta.url), 'utf8');
  const ps3 = src.slice(src.indexOf('ps3: {'), src.indexOf('const streamCatalogCache'));
  assert.match(ps3, /p\.includes\("BCES00141"\)/);
  assert.match(ps3, /test -r \/home\/ubuntu\/\.config\/rpcs3\/config\/custom_configs\/config_BCES00141\.yml && printf '%s' ' --config \/home\/ubuntu\/\.config\/rpcs3\/config\/custom_configs\/config_BCES00141\.yml'/);
  assert.equal(ps3.includes("? \" --config"), false);
  const other = src.slice(0, src.indexOf('ps3: {'));
  assert.equal(other.includes('config_BCES00141.yml'), false);
});
