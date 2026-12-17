const assert = require('node:assert/strict');
(async () => {
  const run = require('./runner.cjs')({ready:async()=>true,aligner:{align:async()=>42}});
  const first = run('align');
  await assert.rejects(run('query'), /busy/);
  assert.equal(await first,42);
  await assert.rejects(run('query'), /bad request/);
  await assert.rejects(run('unknown'), /unsupported/);
  await run('stop');
  await assert.rejects(run('align'), /stopped/);
  console.log('PASS: 5 runner checks');
})();
