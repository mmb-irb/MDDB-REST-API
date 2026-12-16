const Router = require('express').Router;
// A standard request and response handler used widely in most endpoints
const handler = require('../../utils/generic-handler');
// Parse pagination arguments
const getPagination = require('../../utils/get-pagination');
// Get the database handler
const getDatabase = require('../../database');
// Get the project formatter
const projectFormatter = require('../../utils/project-formatter');
// Get the standard HTTP response status codes
const { BAD_REQUEST } = require('../../utils/status-codes');
// Get the function to keep only some fields of an object
const pickFields = require('../../utils/pick-fields');
// Get auxiliar functions
const { parseJSON, getConfig, getSearchQuery, getRequestedIds } = require('../../utils/auxiliar-functions');
// Get the filter and return parsers
const { parseReturn, checkNoReferenceFields } = require('mddb-database/utils/query-fields');

const projectRouter = Router();

// Root
// Note that projects may be requested both through GET and POST methods
// POST method was implemented to allow long lists of ids
const rootHandler = handler({
  supportedArguments: ['ids', 'search', 'filter', 'return', 'get', 'sort', 'raw', 'countMds', 'page', 'limit'],
  async retriever(request) {
    // Get the skip (page) and limit of projects to be returned
    const pagination = getPagination(request);
    if (pagination.error) return pagination;
    const { skip, limit } = pagination;
    // Get the requested project accessions, if any
    const ids = getRequestedIds(request);
    if (ids && ids.error) return ids;
    // Stablish database connection and retrieve our custom handler
    const database = await getDatabase(request);
    // Set an object with all the parameters to performe the mongo query
    // Start filtering by published projects only if we are in production environment
    const finder = database.getBaseFilter();
    // Filter by the requested accessions
    if (ids) {
      const idsQuery = { accession: { $in: ids } };
      if (!finder.$and) finder.$and = [ idsQuery ];
      else finder.$and.push(idsQuery);
    }
    // Then, search by 'search' parameters
    // Look for the search text in the accession and some metadata/pdbInfo fields
    const search = request.query.search;
    if (search) {
      // Parse the search text to a predefined smart query
      const searchQuert = getSearchQuery(search);
      if (!finder.$and) finder.$and = [ searchQuert ];
      else finder.$and.push(searchQuert);
    }
    // Then, filter by 'filter' parameters
    // Every filter is a field (or its alias), an operator and a value (e.g. 'organism=Homo sapiens')
    const filterQueries = await database.processProjectsFilter(request.query.filter);
    if (filterQueries.error) return filterQueries;
    if (filterQueries.length > 0) finder.$and = (finder.$and || []).concat(filterQueries);
    // Set the projection object for the mongo query
    // Note that when fields to be returned are requested the project data is not formatted
    const returnedFields = parseReturn(request.query.return);
    if (returnedFields.error) return returnedFields;
    const referencesError = checkNoReferenceFields(returnedFields);
    if (referencesError) return referencesError;
    // Get the fields to be kept after formatting the projects
    // Unlike 'return', this does not affect the mongo query, so these fields are paths of the formatted project
    const getFields = parseReturn(request.query.get);
    if (getFields.error) return getFields;
    const getReferencesError = checkNoReferenceFields(getFields);
    if (getReferencesError) return getReferencesError;
    // Both arguments do the same in different ways, so using them together makes no sense
    if (returnedFields.length > 0 && getFields.length > 0) return {
      headerError: BAD_REQUEST,
      error: "The 'return' and 'get' arguments are incompatible. Use only one of them"
    };
    const projector = Object.fromEntries(returnedFields.map(field => [ field, true ]));
    // Set option to be passed
    const options = {};
    // The "score" refers to how similar is the result to the provided search terms (the string)
    // This is a standarized protocol in mongo to sort ".find" results according to their score
    // WARNING: It must be only used when a '$text' query command is passed
    // WARNING: Otherwise it will make the query fail for mongo version >= 4.4
    // DANI: Actualmente no se usa '$text' sino '$regex', de manera que esto no hace nada
    // DANI: Algun día podríamos necesitar usar '$text' así que mejor que esto se quede así
    if (finder.$text) {
      options.score = { $meta: 'textScore' };
      projector.score = { $meta: 'textScore' };
    }
    // Parse sort parameter if provided. 
    // To see why _id is always included, see below when cursor limit is set
    let sortOptions = { accession: 1, _id: 1 }; // Default sort
    if (request.query.sort) {
      const customSort = parseJSON(request.query.sort);
      sortOptions = customSort || sortOptions;
      // Add _id as secondary for documents that might not have updateDate
      if (sortOptions.updateDate !== undefined) {
        sortOptions._id = sortOptions.updateDate; // Use same direction as updateDate
      }
      // Otherwise preserve the _id secondary sort for consistency
      else {
        sortOptions._id = sortOptions._id || 1;
      }
    }
    // Get the number of projects to be matched with the current query
    let filteredCount = await database.projects.countDocuments(finder);
    // Finally, perform the mongo query
    // WARNING: If the query is wrong it will not make the code fail until the cursor in consumed
    // e.g. cursor.toArray()
    let cursor = await database.projects
      .find(finder, options)
      .project(projector)
       // For case-insensitive sorting
      .collation({ locale: 'en', strength: 2 })
      .sort(sortOptions);
    // If there are no results, we try it with the mongo internal ids
    // This only works with the full object id, not partial ids
    if (filteredCount === 0 && /[a-z0-9]{24}/.test(search)) {
      const id = new database.constructor.ObjectId(search.match(/[a-z0-9]{24}/)[0]);
      const newFinder = { _id: id };
      filteredCount = await database.projects.countDocuments(newFinder);
      cursor = await database.projects.find(newFinder);
    }
    // If we still having no results then return here
    if (filteredCount === 0) return { filteredCount: 0, totalMdsCount: 0, projects: [] };

    // Check if the raw flag has been passed
    // Besides, we use the raw project data if fields to be returned are passed
    const raw = request.query.raw;
    const isRaw = (raw !== undefined && raw !== 'false') || returnedFields.length > 0;

    // Set the project mapping function
    // If it must be raw the the mapping function dos nothing
    const projectMapping = isRaw ? project => project : projectFormatter;

    // Count total MDs across all matching projects
    // RUBEN: remove when mdcount is in all the databases
    const countTotalMds = async () => {
      const aggregation = await database.projects.aggregate([
        { $match: finder },
        { $project: { mdsCount: { $size: { $ifNull: ["$mds", []] } } } },
        { $group: { _id: null, totalMds: { $sum: "$mdsCount" } } }
      ]).toArray();
      
      return aggregation.length > 0 ? aggregation[0].totalMds : 0;
    };
    // Only calculate if explicitly requested
    const shouldCountMds = request.query.countMds === 'true';
    const totalMdsCount = shouldCountMds ? await countTotalMds() : null;

    // If the limit is set to 0 then return here
    if (limit === 0) return { filteredCount, totalMdsCount, projects: [] };

    // Finally consume the cursor
    const projects = await cursor
      // WARNING: Sorting by _id in second place is crucial for projects without accession, no never remove it
      // WARNING: Otherwise the sort may be totally inconsistent, which is very dangerous in combination with the 'skip'
      // We sort again. This time alphabetically by accession (*previous sort may be redundant)
      .sort(sortOptions)
      // Allow mongo to create temporally local files to handle the sort operation when reaching its 100Mb memory limit
      .allowDiskUse()
      // Avoid the first results when a page is provided in the request (URL)
      .skip(skip)
      // Avoid the last results when a limit is provided in the request query (URL)
      .limit(limit)
      // Each project is cleaned (some attributes are renamed or removed)
      // WARNING: Do not leave this line as 'map(projectMapping)' or you will have a bug
      // WARNING: The map function index is passed as requested MD index to the projectFormatter function
      .map(project => {
        const mappedProject = projectMapping(project);
        // Projects which failed to be formatted are returned as they are
        if (getFields.length === 0 || mappedProject.error) return mappedProject;
        return pickFields(mappedProject, getFields);
      })
      // Changes the type from Cursor into Array, then saving data in memory
      .toArray();
    return { filteredCount, totalMdsCount, projects };
  }
});
projectRouter.route('/').get(rootHandler).post(rootHandler);

// Options
projectRouter.use('/options', require('./options'));

// Summary
projectRouter.use('/summary', require('./summary'));

// Set the maximum (and default) number of project dates to be returned per page
// This limit is much greater than in other endpoints since every result is small
const MAX_DATES_LIMIT = 100000;

// Dates
// Return the number of projects and an object with project accessions as keys and their update dates as values
projectRouter.route('/dates').get(
  handler({
    supportedArguments: ['page', 'limit'],
    async retriever(request) {
      // Get the skip (page) and limit of projects to be returned
      const pagination = getPagination(request,
        { defaultLimit: MAX_DATES_LIMIT, maxLimit: MAX_DATES_LIMIT });
      if (pagination.error) return pagination;
      const { skip, limit } = pagination;
      // Stablish database connection and retrieve our custom handler
      const database = await getDatabase(request);
      // Start filtering by published projects only if we are in production environment
      // Projects with no accession are skipped since accessions are the keys of the response
      const finder = database.getBaseFilter();
      const accessionQuery = { accession: { $type: 'string' } };
      if (!finder.$and) finder.$and = [ accessionQuery ];
      else finder.$and.push(accessionQuery);
      // Get the number of projects to be matched after all
      const projectsCount = await database.projects.countDocuments(finder);
      // Get the update date of every paginated project, sorted by accession
      const projects = await database.projects
        .find(finder)
        .project({ _id: false, accession: true, updateDate: true })
        .sort({ accession: 1 })
        .allowDiskUse()
        .skip(skip)
        .limit(limit)
        .toArray();
      // Projects with no update date are set as null
      const dates = {};
      projects.forEach(project => dates[project.accession] = project.updateDate || null);
      return { projectsCount, dates };
    }
  }),
);

// When the request (URL) contains a project parameter
// It is expected to be a project ID (e.g. .../projects/MCNS00001)
projectRouter.route('/:project').get(
  handler({
    supportedArguments: ['raw'],
    async retriever(request) {
      // Stablish database connection and retrieve our custom handler
      const database = await getDatabase(request);
      // Check if the raw flag has been passed
      const raw = request.query.raw;
      const isRaw = raw !== undefined && raw !== 'false';
      // Get project data, either raw or already formatted
      const projectData = isRaw
        ? await database.getRawProjectData()
        : await database.getProjectData();
      // Return project data as is
      return projectData;
    }
  }),
);

// Children routes (e.g. .../projects/A0001/files)

// Set a new local router for this
const localRouter = Router();

// The structure
localRouter.use('/:project/structure', require('./structure'));
// The trajectory
localRouter.use('/:project/trajectory', require('./trajectory'));
// Files
localRouter.use('/:project/files', require('./files'));
// Filenotes
localRouter.use('/:project/filenotes', require('./filenotes'));
// Extract (project data and filenotes together, for the monitor)
localRouter.use('/:project/extract', require('./extract'));
// Analyses
localRouter.use('/:project/analyses', require('./analyses'));
// References
localRouter.use('/:project/references', require('./references'));
// Inputs
localRouter.use('/:project/inputs', require('./inputs'));
// Topology
localRouter.use('/:project/topology', require('./topology'));
// Versions
localRouter.use('/:project/versions', require('./versions'));
// Screenshot
localRouter.use('/:project/screenshot', require('./screenshot'));

// If we are using the global API then any further query is mapped to the corresponding database
// Set a handler to be used for both GET and POST methods
const redirectHandler = handler({
  // Arguments are checked by the API the request is redirected to
  supportedArguments: null,
  async retriever(request) {
    // Stablish database connection and retrieve our custom handler
    const database = await getDatabase(request);
    // Get the project
    const projectData = await database.getProjectData();
    if (projectData.error) return projectData;
    // Set the local id to ask
    let localAccession = projectData.local;
    // Get the requested MD and add it to the local accession, if any
    const requestedMdIndex = database.requestedMdIndex;
    if (requestedMdIndex !== null) localAccession += `.${requestedMdIndex + 1}`;
    // Find the database thes project belongs to
    const nodeAlias = projectData.node;
    // Get the corresponding node
    const node = await database.getNode(nodeAlias);
    if (node.error) return node;
    // Get url path removing the first slash
    const urlPath = request.originalUrl.substring(1);
    // Replace the global id by the local id
    const splittedPath = urlPath.split('/');
    splittedPath[3] = localAccession;
    const replacedPath = splittedPath.join('/');
    // Build the new forwarded URL using the corresponding node API url
    const forwardedRef = node.apiUrl + replacedPath;
    // The response code must change depending on the request method
    let code;
    if (request.method === 'GET') code = 302;
    else if (request.method === 'POST') code = 307;
    else throw new Error(`Unsupported method ${request.method}`);
    return { code, url: forwardedRef };
  },
  // Handle the response body
  body(response, retrieved) {
    // If nothing is retrieved then end the response
    // Note that the header should end the response already, but just in case
    if (!retrieved) return response.end();
    // If there is any error in the body then just send the error
    if (retrieved.error) return response.json(retrieved.error);
    // Send the response
    response.redirect(retrieved.code, retrieved.url);
  },
});

// Now depending on the request host:
// Redirect to children routes if this is a local request
// Redirect to other APIs if this is a global request
const hostRedirection = (request, response, next) => {
  // Find out if the request host is configured as global
  const config = getConfig(request);
  const isGlobal = config && config.global;
  // Redirect accordingly
  if (isGlobal) return redirectHandler(request, response, next);
  return localRouter(request, response, next)
};
projectRouter.route('/:project/*').get(hostRedirection);
projectRouter.route('/:project/*').post(hostRedirection);

module.exports = projectRouter;
