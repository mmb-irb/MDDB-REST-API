const BinToJsonlinesStream = require('./bin-to-jsonlines');

// Build float32-LE binary data for the given frames ([frame][atom][xyz])
const toBinary = frames => {
  const values = frames.flat(2);
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => buffer.writeFloatLE(value, i * 4));
  return buffer;
};

// Run the stream over the binary data and return its parsed lines
const run = (stream, binary) => new Promise((resolve, reject) => {
  let output = '';
  stream.on('data', chunk => { output += chunk; });
  stream.on('end', () => resolve(output.trim().split('\n').map(line => JSON.parse(line))));
  stream.on('error', reject);
  stream.end(binary);
});

const header = { 'optimade-partial-data': { format: '1.2' }, layout: 'dense' };
const frames = [[[1, 2, 3], [4, 5, 6]], [[7, 8, 9], [10, 11, 12]]];

test('dense layout ends with the end marker when there is no next URL', async () => {
  const lines = await run(new BinToJsonlinesStream(2, { header }), toBinary(frames));
  expect(lines).toEqual([header, ...frames, ['PARTIAL-DATA-END', ['']]]);
});

test('ends with the next marker when a next URL is given', async () => {
  const nextUrl = 'https://example.org/next';
  const lines = await run(new BinToJsonlinesStream(2, { header, nextUrl }), toBinary(frames));
  expect(lines[lines.length - 1]).toEqual(['PARTIAL-DATA-NEXT', [nextUrl]]);
});

test('sparse layout prefixes each frame with its index', async () => {
  const lines = await run(new BinToJsonlinesStream(2, { header, frameIndices: [3, 8] }), toBinary(frames));
  expect(lines.slice(1, 3)).toEqual([[3, frames[0]], [8, frames[1]]]);
});

test('fails when the data is not a whole number of frames', async () => {
  const binary = toBinary(frames).subarray(0, 20);
  await expect(run(new BinToJsonlinesStream(2, { header }), binary)).rejects.toThrow('not a whole frame');
});
