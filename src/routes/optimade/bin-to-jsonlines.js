// Transform stream: raw float32-LE binary trajectory → OPTIMADE JSON Lines partial data format
// Input: flat array of float32-LE values, layout [frame][atom][xyz]
// Output (see the "OPTIMADE JSON Lines partial data format" appendix of the specification):
//   1. A header line, given by the caller
//   2. One data line per frame: "[[x,y,z],[x,y,z],...]" (dense layout)
//      or "[frameIndex,[[x,y,z],...]]" (sparse layout, when frameIndices are given)
//   3. A final marker: ["PARTIAL-DATA-NEXT", [nextUrl]] or ["PARTIAL-DATA-END", [""]]
const { Transform } = require('stream');

class BinToJsonlinesStream extends Transform {
  constructor(atomCount, { header, frameIndices = null, nextUrl = null }) {
    super();
    this.atomCount = atomCount;
    this.frameSize = atomCount * 3 * 4; // bytes per frame (float32 = 4 bytes)
    this.frameIndices = frameIndices;
    this.nextUrl = nextUrl;
    this.frameCount = 0;
    this._buf = Buffer.alloc(0);
    this.push(JSON.stringify(header) + '\n');
  }

  _transform(chunk, encoding, callback) {
    this._buf = Buffer.concat([this._buf, chunk]);
    while (this._buf.length >= this.frameSize) {
      const frame = [];
      for (let i = 0; i < this.atomCount; i++) {
        const o = i * 12;
        frame.push([
          this._buf.readFloatLE(o),
          this._buf.readFloatLE(o + 4),
          this._buf.readFloatLE(o + 8),
        ]);
      }
      const line = this.frameIndices ? [this.frameIndices[this.frameCount], frame] : frame;
      this.push(JSON.stringify(line) + '\n');
      this.frameCount += 1;
      this._buf = this._buf.slice(this.frameSize);
    }
    callback();
  }

  _flush(callback) {
    if (this._buf.length !== 0) return callback(new Error(
      `Trajectory data ended with ${this._buf.length} bytes left, which is not a whole frame of ${this.frameSize} bytes`
    ));
    const marker = this.nextUrl
      ? ['PARTIAL-DATA-NEXT', [this.nextUrl]]
      : ['PARTIAL-DATA-END', ['']];
    this.push(JSON.stringify(marker) + '\n');
    callback();
  }
}

module.exports = BinToJsonlinesStream;
