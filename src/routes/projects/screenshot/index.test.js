// Test the screenshot endpoint with a mocked database holding a single screenshot
const sharp = require('sharp');
// The server requires a listen port, although the test server listens in a random port
process.env.LISTEN_PORT = process.env.LISTEN_PORT || '0';

// The screenshot stored in the mocked database, set by every test
let mockStored;
jest.mock('../../../database', () => async () => ({
  getProject: async () => ({
    data: { accession: 'A0001', internalId: 'x' },
    getFileDescriptor: async filename => filename === mockStored.filename
      ? { _id: 'id', filename, metadata: { md: 0 } }
      : { headerError: 404, error: 'Not found' },
  }),
  bucket: { openDownloadStream: () => require('stream').Readable.from([mockStored.content]) },
}));

const { app } = require('../../../server');

let server;
let baseUrl;
beforeAll(done => {
  server = app.listen(0, () => {
    baseUrl = `http://localhost:${server.address().port}`;
    done();
  });
});
afterAll(done => {
  server.close(done);
});

// Build a small test image in the given format
const makeImage = format => sharp({
  create: { width: 64, height: 48, channels: 3, background: { r: 200, g: 50, b: 50 } },
}).toFormat(format).toBuffer();

const request = query => fetch(`${baseUrl}/rest/v1/projects/A0001/screenshot${query}`);

describe.each([
  ['screenshot.jpg', 'jpeg'],
  ['screenshot.webp', 'webp'],
])('with a stored %s', (filename, storedFormat) => {
  beforeAll(async () => {
    mockStored = { filename, content: await makeImage(storedFormat) };
  });

  test.each([
    ['', 'webp'],
    ['?format=webp', 'webp'],
    ['?format=jpeg', 'jpeg'],
    ['?format=png', 'png'],
  ])('query "%s" returns %s', async (query, format) => {
    const response = await request(query);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(`image/${format}`);
    expect(response.headers.get('content-disposition'))
      .toBe(`inline; filename=A0001.1_screenshot.${format}`);
    const body = Buffer.from(await response.arrayBuffer());
    const metadata = await sharp(body).metadata();
    expect(metadata.format).toBe(format);
    expect([metadata.width, metadata.height]).toEqual([64, 48]);
    // The stored image is sent as is when no conversion is needed
    if (format === storedFormat) expect(body.equals(mockStored.content)).toBe(true);
  });
});

test('an unsupported format is rejected', async () => {
  const response = await request('?format=gif');
  expect(response.status).toBe(400);
  expect(await response.json()).toMatch('Not supported format "gif"');
});

test('a project with no screenshot returns not found', async () => {
  mockStored = { filename: 'other.png', content: Buffer.alloc(0) };
  const response = await request('');
  expect(response.status).toBe(404);
  expect(await response.json()).toBe('This project has no screenshot');
});
