/// <reference path="../pb_data/types.d.ts" />

// PocketBase 0.43 removed the hook event `context` field and the app
// `*WithContext` methods in favor of `app.context()` and
// `app.withContext(ctx)`. Production runs 0.43 while local validation still
// pins 0.40, so these helpers support both.
// ponytail: drop the 0.40 branches once the pinned binary reaches 0.43.

function eventContext(e) {
  return typeof e.app.context === 'function' ? e.app.context() : e.context;
}

function saveWithContext(app, context, model) {
  if (typeof app.withContext === 'function') {
    app.withContext(context).save(model);
  } else {
    app.saveWithContext(context, model);
  }
}

function deleteWithContext(app, context, model) {
  if (typeof app.withContext === 'function') {
    app.withContext(context).delete(model);
  } else {
    app.deleteWithContext(context, model);
  }
}

module.exports = { eventContext, saveWithContext, deleteWithContext };
