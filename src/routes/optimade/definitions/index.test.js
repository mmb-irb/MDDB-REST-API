// The routes ask for a database connection on each request only, so a stub is enough
jest.mock('../../../database', () => jest.fn());

const { ObjectId } = require('mongodb');
const { PROPERTIES } = require('../info');
const { formatStructure } = require('../structures');
const { formatReference } = require('../references');
const { formatTrajectory } = require('../trajectories');

const project = {
  _id: new ObjectId(),
  accession: 'A0001',
  updateDate: new Date(),
  metadata: { NAME: 'System', TEMP: 300, FF: ['Amber ff14SB'], VERSION: 5.1 },
  mds: [{ name: 'replica 1', frames: 10, atoms: 100 }],
};
const pdb = { id: '2VGB', date: '2007-11-20T00:00:00Z', authors: ['Valentini, G.'], chain_uniprots: { A: 'P30613' } };

// Every attribute an entry returns, plus 'id' and 'type'
const servedNames = entry => ['id', 'type', ...Object.keys(entry.attributes)].sort();

describe('entry info properties', () => {
  test.each([
    ['structures', formatStructure(project)],
    ['references', formatReference(pdb)],
    ['trajectories', formatTrajectory(project, 0, null, null)],
  ])('%s describes exactly the attributes it returns', (entryType, entry) => {
    expect(Object.keys(PROPERTIES[entryType]).sort()).toEqual(servedNames(entry));
  });

  test.each([
    ['structures', require('../structures').FIELD_MAP],
    ['references', require('../references').FIELD_MAP],
    ['trajectories', require('../trajectories').FIELD_MAP],
  ])('%s field map covers every property, so none is filtered as unknown', (entryType, fieldMap) => {
    const missing = Object.keys(PROPERTIES[entryType]).filter(name => fieldMap[name] === undefined);
    expect(missing).toEqual([]);
  });

  test.each(Object.entries(PROPERTIES))('%s properties are complete property definitions', (entryType, properties) => {
    for (const [name, definition] of Object.entries(properties)) {
      for (const key of ['$schema', '$id', 'title', 'description', 'type', 'x-optimade-type', 'x-optimade-unit', 'x-optimade-definition']) {
        expect([name, key, definition[key]]).toEqual([name, key, expect.anything()]);
      }
      expect(definition['x-optimade-definition'].name).toBe(name);
      expect(definition['x-optimade-implementation']).toEqual({
        sortable: false,
        'query-support': expect.stringMatching(/^(all mandatory|none)$/),
      });
    }
  });

  test('units used by provider properties are defined', () => {
    const temperature = PROPERTIES.structures._mddb_temperature_k;
    expect(temperature['x-optimade-unit']).toBe('K');
    expect(temperature['x-optimade-unit-definitions'].map(unit => unit.symbol)).toEqual(['K']);
  });

  test('properties whose filtering is not implemented are declared without query support', () => {
    expect(PROPERTIES.references.year['x-optimade-implementation']['query-support']).toBe('none');
    expect(PROPERTIES.trajectories.id['x-optimade-implementation']['query-support']).toBe('all mandatory');
  });
});

describe('provider attribute shapes', () => {
  test('chain UniProt accessions are a list of chain/uniprot dictionaries', () => {
    expect(formatReference(pdb).attributes._mddb_chain_uniprots).toEqual([{ chain: 'A', uniprot: 'P30613' }]);
  });

  test('the program version is always a string', () => {
    expect(formatStructure(project).attributes._mddb_md_program_version).toBe('5.1');
  });
});
