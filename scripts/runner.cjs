'use strict';
const search = require('./fast-search.cjs');
module.exports = function session(host) {
  let busy = false, stopped = false;
  return async function run(action, args = {}) {
    if (busy || stopped) throw Error('busy or stopped');
    busy = true;
    try {
      if (action === 'stop') { stopped = true; return; }
      if (await host.ready() !== true) throw Error('not ready');
      if (action === 'align') return await host.aligner.align(args.rect);
      if (action === 'query') return await search(host)(args);
      throw Error('unsupported action');
    } finally { busy = false; }
  };
};
