const { getReferenceQuery } = require('.');
const { REFERENCES } = require('mddb-database/utils/constants');

describe('getReferenceQuery', () => {
  test('searches collections by their id', () => {
    for (const id of ['cv19', 'AB-DB', 'mdcath', 'mdc-1'])
      expect(getReferenceQuery('collections', REFERENCES.collections, id)).toEqual({ id });
  });

  test('searches collections by their accession, no matter the case', () => {
    for (const id of ['MDC-A000O', 'mdc-a000o'])
      expect(getReferenceQuery('collections', REFERENCES.collections, id)).toEqual({ accession: 'MDC-A000O' });
  });

  test('does not search other references by accession', () => {
    expect(getReferenceQuery('proteins', REFERENCES.proteins, 'MDC-A000O')).toEqual({ uniprot: 'MDC-A000O' });
  });
});
