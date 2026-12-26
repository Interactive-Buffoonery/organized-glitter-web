/// <reference path="../pb_data/types.d.ts" />

// Lets browsers reuse a CORS preflight answer instead of asking before every
// request. PocketBase's own CORS step answers OPTIONS and stops there, so the
// header has to be set before it runs. Everything else in the answer is its.
routerAdd(
  'OPTIONS',
  '/api/{path...}',
  e => e.noContent(204),
  new Middleware(e => {
    e.response.header().set('Access-Control-Max-Age', '7200');
    return e.next();
  }, -99999)
);
