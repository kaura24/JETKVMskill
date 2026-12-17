import assert from 'node:assert/strict';

// Synthetic traces only. No live transport, screenshots or credentials.
export function run(check, example) {
  let matrices = 0, checks = 0;
  const expect = (e, next, reason) => {
    assert.equal(check(e).next, next, reason);
    checks++;
  };
  const faults = [
    e => e.bus.device = 'different',
    e => e.bus.authenticated = false,
    e => e.video.frame = e.video.previous,
    e => e.bus.relative = false,
    e => e.point.space = 'browser',
    e => e.click.released = false,
    e => e.focus.field = 'other',
    e => e.value.seen = '12345',
    e => e.result.linked = false
  ];
  for (const route of ['magnifier','enter','row']) {
    for (let mask = 0; mask < 2 ** faults.length; mask++) {
      const e = example(route);
      faults.forEach((mutate, i) => { if (mask & (1 << i)) mutate(e); });
      expect(e, mask ? 'stop' : route === 'row' ? 'opened' : 'denied', `${route} fault mask ${mask}`);
      matrices++;
    }
    const events = ['point','click','focus','value',...(route === 'magnifier' ? ['icon'] : route === 'row' ? ['row'] : []),'submit','result'];
    const states = ['locate-field','click-field','observe-focus','type',
      ...(route === 'magnifier' ? ['locate-icon','click-icon'] : route === 'row' ? ['locate-row','click-row'] : ['press-enter']),'observe-result'];
    for (let i=0; i<events.length; i++) {
      const prefix = example(route);
      for (const key of events.slice(i)) delete prefix[key];
      expect(prefix,states[i],`prefix before ${events[i]}`);
      const gap = example(route);
      delete gap[events[i]];
      expect(gap,events[i] === 'result' ? 'observe-result' : 'stop',`gap ${events[i]}`);
      for (const key of Object.keys(example(route)[events[i]])) {
        if (route !== 'enter' && events[i] === 'value' && key === 'focused') continue;
        const record = example(route);
        delete record[events[i]][key];
        expect(record,'stop',`missing ${events[i]}.${key}`);
      }
    }
    for (const group of ['bus','video']) {
      for (const key of Object.keys(example(route)[group])) {
        const record = example(route);
        delete record[group][key];
        expect(record,'stop',`missing ${group}.${key}`);
      }
    }
    for (const path of ['web-rpc','mcp']) {
      for (const outcome of ['found','none','denied','error']) {
        const e = example(route);
        e.bus.path = path;
        if (path === 'web-rpc') e.bus.methods = ['relMouseReport','keyboardReport'];
        e.result.outcome = outcome;
        expect(e,route === 'row' && outcome === 'found' ? 'opened' : outcome,`${path} ${route} ${outcome}`);
      }
    }
    for (const mutate of [
      e => e.bus.uncontested = false, e => e.bus.configured = 'true', e => e.bus.methods = [],
      e => e.video.sameEpoch = false, e => e.video.width = -1, e => e.point.x = 299,
      e => e.point.kind = 'text', e => e.point.y = NaN, e => e.point.rect = [50,50,51,51],
      e => e.point.rect = null, e => e.click.dx = 1, e => e.focus.empty = false,
      e => e.value.frame = e.value.typed, e => e.value.seen = 12345, e => e.want = 12345,
      e => e.requested = 1, e => e.submit.via = 'other', e => e.submit.count = 2,
      e => e.submit.up = e.submit.down, e => e.result.frame = e.submit.up,
      e => e.result.outcome = 'unknown', e => e.result = null
    ]) {
      const e = example(route);
      mutate(e); expect(e,'stop',String(mutate));
    }
  }
  for (const mutate of [
    e => e.icon.moved = e.value.frame, e => e.icon.target = 'search', e => e.icon.kind = 'ibeam',
    e => e.icon.seen = '0012346', e => e.icon.clear = false, e => e.icon.rect = e.point.rect,
    e => e.submit.key = 'enter', e => e.submit.dx = 2, e => e.submit.down = e.icon.frame
  ]) {
    const e = example('magnifier'); mutate(e); expect(e,'stop',String(mutate));
  }
  for (const mutate of [
    e => e.value.focused = false, e => e.submit.key = 'tab', e => e.submit.button = 'left',
    e => e.bus.methods.pop(), e => e.icon = example('magnifier').icon
  ]) {
    const e = example('enter'); mutate(e); expect(e,'stop',String(mutate));
  }
  for (const mutate of [
    e=>e.row.unique=false, e=>e.row.highlighted=false, e=>e.row.seen='12345', e=>e.row.title='different',
    e=>e.row.code='999', e=>e.row.code='88-12-345', e=>e.result.code='345', e=>e.result.code='00-12-346',
    e=>e.result.active=false, e=>e.result.title='Home', e=>e.row.kind='ibeam', e=>e.submit.via='magnifier',
    e=>e.row.moved=e.value.frame, e=>e.result.code='0-012-345', e=>e.icon=example().icon
  ]) {
    const e=example('row');mutate(e);expect(e,'stop',String(mutate));
  }
  for (const e of [null, {}, [], false, 'invalid']) expect(e,'stop','invalid record');
  console.log(`PASS: ${checks} checks (${matrices} fault masks across three routes; ${checks - matrices} additional checks)`);
}
