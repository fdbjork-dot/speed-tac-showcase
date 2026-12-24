import test from 'node:test'; import assert from 'node:assert/strict'; import { createLoad } from '../js/snap.js';
const run = (m, s) => { const ev = []; for (let t = 0; t < s; t += 1 / 60) ev.push(...m.step(1 / 60)); return ev; };
test('a quick tap goes through in under 0.45 s, once', () => { const m = createLoad(); m.hold(); run(m, 0.03); m.ease(); assert.ok(m.fire()); const ev = run(m, 0.45); assert.equal(ev.filter((e) => e === 'go').length, 1); assert.equal(ev.filter((e) => e === 'snap').length, 1); assert.equal(m.fire(), false); assert.equal(run(m, 1).length, 0); });
test('holding loads to the wall and starts nothing', () => { const m = createLoad(); m.hold(); const ev = run(m, 3); assert.equal(m.frame(), 8); assert.deepEqual(ev, ['tick', 'tick']); });
test('sliding off eases back and starts nothing', () => { const m = createLoad(); m.hold(); run(m, 1); m.ease(); assert.ok(!run(m, 1).includes('go')); assert.equal(m.frame(), 0); assert.equal(m.s.phase, 'rest'); });
test('a key press with no hold still snaps', () => { const m = createLoad(); m.fire(); assert.ok(run(m, 0.45).includes('go')); });
