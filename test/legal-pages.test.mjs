import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareLegalPage } from '../scripts/legal-pages.mjs';
import { termsVersion } from '../platform/legal.js';

test('Los borradores legales se identifican en local y no se publican en Render, las tiendas o por OTA', () => {
  const source = '<head></head><main>[EMAIL]</main>';
  const preview = prepareLegalPage('cookies', source, {});
  assert.equal(preview.draft, true);
  assert.match(preview.html, /noindex/);
  assert.match(preview.html, /Borrador/);
  for (const env of [{ RENDER: 'true' }, { NODE_ENV: 'production' }, { HAB_OTA_PRIVATE_KEY: 'test' },
    { GITHUB_WORKFLOW_REF: 'repo/.github/workflows/ios-release.yml@refs/heads/master' }]) {
    assert.throws(() => prepareLegalPage('cookies', source, env), /campos legales pendientes/);
  }
});

test('La edad y la versión de las condiciones coinciden con la configuración del registro', () => {
  const source = 'Versión ' + termsVersion + ' · <span class="placeholder">[EDAD_MÍNIMA]</span> años';
  const env = { HAB_MIN_AGE: '15', RENDER: 'true' };
  const page = prepareLegalPage('terminos', source, env);
  assert.equal(page.draft, false);
  assert.match(page.html, /15 años/);
  assert.throws(() => prepareLegalPage('privacidad', 'Versión 2000-01-01', env), /versión/);
});
