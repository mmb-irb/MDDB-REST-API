// The routes ask for a database connection on each request only, so a stub is enough
jest.mock('../../database', () => jest.fn());

const express = require('express');
const { DEFS_BASE } = require('./definitions/base');
const { PROPERTIES } = require('./info');

// Serve the OPTIMADE router on a random port and GET a path from it
let server;
let baseUrl;
beforeAll(done => {
  const app = express();
  app.use('/optimade', require('./index'));
  server = app.listen(0, () => {
    baseUrl = `http://localhost:${server.address().port}/optimade`;
    done();
  });
});
afterAll(done => { server.close(done); });

const get = async path => {
  const response = await fetch(`${baseUrl}${path}`);
  return { status: response.status, body: await response.json() };
};

// Every MDDB definition used in the entry info endpoints, including the units they use
const mddbDefinitions = Object.values(PROPERTIES)
  .flatMap(properties => Object.values(properties))
  .flatMap(property => [property, ...(property['x-optimade-unit-definitions'] || [])])
  .filter(definition => definition.$id.startsWith(`${DEFS_BASE}/`));

test('every MDDB definition is served where its $id points, with and without .json', async () => {
  expect(mddbDefinitions.length).toBeGreaterThan(30);
  for (const definition of mddbDefinitions) {
    const { 'x-optimade-implementation': _, ...expected } = definition;
    const path = `/defs${definition.$id.slice(DEFS_BASE.length)}`;
    expect(await get(path)).toEqual({ status: 200, body: expected });
    expect(await get(`${path}.json`)).toEqual({ status: 200, body: expected });
  }
});

test('the index lists every definition', async () => {
  const { status, body } = await get('/defs');
  expect(status).toBe(200);
  expect(body.definitions).toEqual(expect.arrayContaining([...new Set(mddbDefinitions.map(d => d.$id))]));
});

test('an unknown definition is not found', async () => {
  expect((await get('/defs/v1/properties/mddb/common/_mddb_nothing')).status).toBe(404);
});
