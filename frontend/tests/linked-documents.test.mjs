import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkOnSave } from './helpers/accounting.mjs';

/** A new record that keeps its listeners by event, as a document does. */
function newChild(name) {
  const listeners = new Map();
  return {
    name,
    listeners,
    once: (event, callback) => listeners.set(event, callback),
    off: (event, callback) => {
      if (listeners.get(event) === callback) {
        listeners.delete(event);
      }
    },
    fire: async (event, params) => await listeners.get(event)?.(params),
  };
}

function link(child) {
  const assignments = [];
  const parent = {
    set: async (field, value) => assignments.push([field, value]),
  };
  const linked = [];
  linkOnSave(child, parent, 'party', (name) => linked.push(name));
  return { assignments, linked };
}

test('a new linked record updates the parent it was created from', async () => {
  const child = newChild('New Child');
  const { assignments, linked } = link(child);

  await child.fire('afterSync');
  assert.deepEqual(assignments, [['party', 'New Child']]);
  assert.deepEqual(linked, ['New Child']);
  assert.equal(child.listeners.size, 0);
});

test('a new linked record can link another record in its place', async () => {
  const child = newChild('New Item');
  const { assignments, linked } = link(child);

  await child.fire('linkInstead', 'Oxford-42-BLK');
  assert.deepEqual(assignments, [['party', 'Oxford-42-BLK']]);
  assert.deepEqual(linked, ['Oxford-42-BLK']);
  // Saving it later links nothing more.
  await child.fire('afterSync');
  assert.deepEqual(linked, ['Oxford-42-BLK']);
});
