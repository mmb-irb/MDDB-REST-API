const Router = require('express').Router;
// Image format conversion
const sharp = require('sharp');

const handler = require('../../../utils/generic-handler');
// Get the database handler
const getDatabase = require('../../../database');
// Standard HTTP response status codes
const { BAD_REQUEST, NOT_FOUND } = require('../../../utils/status-codes');
// Read a whole stream into a buffer
const consumeStream = require('../../../utils/consume-stream');
const { setOutputFilename } = require('../../../utils/auxiliar-functions');

const router = Router({ mergeParams: true });

// Supported output formats and their content types
// The first one is the default format
const CONTENT_TYPES = {
  webp: 'image/webp',
  jpeg: 'image/jpeg',
  png: 'image/png',
};
const SUPPORTED_FORMATS = Object.keys(CONTENT_TYPES);
const DEFAULT_FORMAT = SUPPORTED_FORMATS[0];

// Screenshot filenames in the database and the format of their content
// Older projects have a JPEG screenshot while newer projects have a WebP screenshot
const SCREENSHOT_FILENAMES = {
  'screenshot.webp': 'webp',
  'screenshot.jpg': 'jpeg',
  'screenshot.jpeg': 'jpeg',
};

// Root
// Return the project screenshot in the requested format, converting it if necessary
router.route('/').get(
  handler({
    supportedArguments: ['format'],
    async retriever(request) {
      // Get the requested format
      const format = request.query.format || DEFAULT_FORMAT;
      if (!SUPPORTED_FORMATS.includes(format)) return {
        headerError: BAD_REQUEST,
        error: `Not supported format "${format}". Supported formats are: ${SUPPORTED_FORMATS.join(', ')}`
      };
      // Stablish database connection and retrieve our custom handler
      const database = await getDatabase(request);
      // Find the requested project data
      const project = await database.getProject();
      // If there was any problem then return the errors
      if (project.error) return project;
      // Find the screenshot file descriptor
      // Screenshots already in the requested format are tried first, so no conversion is needed
      const candidates = Object.keys(SCREENSHOT_FILENAMES)
        .sort((a, b) => (SCREENSHOT_FILENAMES[b] === format) - (SCREENSHOT_FILENAMES[a] === format));
      let descriptor;
      for (const candidate of candidates) {
        const found = await project.getFileDescriptor(candidate);
        if (found.error && found.headerError !== NOT_FOUND) return found;
        if (!found.error) {
          descriptor = found;
          break;
        }
      }
      if (!descriptor) return {
        headerError: NOT_FOUND,
        error: 'This project has no screenshot'
      };
      // Read the whole screenshot, which is small
      const original = await consumeStream(database.bucket.openDownloadStream(descriptor._id));
      // Convert it only if it is not in the requested format already
      const image = SCREENSHOT_FILENAMES[descriptor.filename] === format
        ? original
        : await sharp(original).toFormat(format).toBuffer();
      // Set the output filename
      const filename = setOutputFilename(project.data, descriptor, format);
      return { image, format, filename };
    },
    // Handle the response header
    headers(response, retrieved) {
      // If there is any specific header error in the retrieved then send it
      if (retrieved.headerError) return response.status(retrieved.headerError);
      response.set('content-type', CONTENT_TYPES[retrieved.format]);
      response.set('content-length', retrieved.image.length);
      // Display the image inline (e.g. in an img tag) rather than downloading it
      response.setHeader('Content-disposition', `inline; filename=${retrieved.filename}`);
    },
    // Handle the response body
    body(response, retrieved) {
      // If there is any error in the body then just send the error
      if (retrieved.error) return response.json(retrieved.error);
      response.end(retrieved.image);
    },
  }),
);

module.exports = router;
