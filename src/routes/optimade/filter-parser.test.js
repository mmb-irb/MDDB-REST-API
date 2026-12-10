const { parseFilter } = require('./filter-parser');

const IMPOSSIBLE = { $nor: [{}] };

const FIELD_MAP = {
  nsites: 'metadata.atomCount',
  _mddb_name: 'metadata.NAME',
  nperiodic_dimensions: { constant: 0 },
  doi: { constant: null },
  year: null,
};

const parse = (filter, warnings) => parseFilter(filter, FIELD_MAP, warnings);
const parseError = filter => {
  try {
    parse(filter);
  } catch (error) {
    return { status: error.status, message: error.message };
  }
  throw new Error(`Filter '${filter}' did not fail`);
};

describe('unknown values', () => {
  test('a negated comparison requires the property to be known', () => {
    expect(parse('NOT nsites > 3')).toEqual({ $and: [
      { 'metadata.atomCount': { $ne: null } },
      { $nor: [{ 'metadata.atomCount': { $gt: 3 } }] },
    ] });
  });

  test('NOT is pushed down to the comparisons', () => {
    expect(parse('NOT (nsites > 3 OR nsites < 1)')).toEqual({ $and: [
      { $and: [{ 'metadata.atomCount': { $ne: null } }, { $nor: [{ 'metadata.atomCount': { $gt: 3 } }] }] },
      { $and: [{ 'metadata.atomCount': { $ne: null } }, { $nor: [{ 'metadata.atomCount': { $lt: 1 } }] }] },
    ] });
  });

  test('IS KNOWN and IS UNKNOWN check the stored value', () => {
    expect(parse('nsites IS KNOWN')).toEqual({ 'metadata.atomCount': { $ne: null } });
    expect(parse('nsites IS UNKNOWN')).toEqual({ 'metadata.atomCount': null });
    expect(parse('NOT nsites IS UNKNOWN')).toEqual({ 'metadata.atomCount': { $ne: null } });
  });

  test('a constant null property only matches IS UNKNOWN', () => {
    expect(parse('doi = "10.1/x"')).toEqual(IMPOSSIBLE);
    expect(parse('NOT doi = "10.1/x"')).toEqual(IMPOSSIBLE);
    expect(parse('doi IS UNKNOWN')).toEqual({});
  });

  test('a constant known property is evaluated statically', () => {
    expect(parse('nperiodic_dimensions = 0')).toEqual({});
    expect(parse('NOT nperiodic_dimensions = 0')).toEqual(IMPOSSIBLE);
    expect(parse('nperiodic_dimensions IS KNOWN')).toEqual({});
  });
});

describe('unknown properties', () => {
  test('a property of another provider is unknown and gives a warning', () => {
    const warnings = [];
    expect(parse('_exmpl_band_gap < 2 OR NOT _exmpl_band_gap < 2', warnings)).toEqual({ $or: [IMPOSSIBLE, IMPOSSIBLE] });
    expect(parse('_exmpl_band_gap IS UNKNOWN')).toEqual({});
    expect(warnings).toEqual([expect.objectContaining({ type: 'warning', detail: expect.stringContaining('_exmpl_band_gap') })]);
  });

  test('an unknown property with our own prefix or no prefix is a bad request', () => {
    expect(parseError('_mddb_unknown = 1')).toEqual({ status: 400, message: "Unknown property '_mddb_unknown'" });
    expect(parseError('unknown = 1')).toEqual({ status: 400, message: "Unknown property 'unknown'" });
  });

  test('a known property that cannot be filtered is not implemented', () => {
    expect(parseError('year = "2020"').status).toBe(501);
  });
});

test('string comparisons are case sensitive', () => {
  expect(parse('_mddb_name CONTAINS "Kinase"')).toEqual({ 'metadata.NAME': { $regex: 'Kinase' } });
  expect(parse('_mddb_name STARTS WITH "Hu"')).toEqual({ 'metadata.NAME': { $regex: '^Hu' } });
});
