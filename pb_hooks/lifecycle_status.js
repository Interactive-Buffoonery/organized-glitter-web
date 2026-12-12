/// <reference path="../pb_data/types.d.ts" />

function applyCompletionStatus(e, dateField, isUpdate) {
  const record = e.record;
  const date = record.getString(dateField);
  const status = record.getString('status');
  if (
    require(`${__hooks}/app_context.js`)
      .eventContext(e)
      .value('organized_glitter_archive_restore') !== true &&
    date &&
    (!isUpdate || date !== record.original().getString(dateField)) &&
    status !== 'archived' &&
    status !== 'destashed'
  ) {
    record.set('status', 'completed');
  }
}

function setColoringPageCompletionIntent(record, patch, mobileStatusOnly = false) {
  if (mobileStatusOnly) {
    record.setRaw('coloringCompletionIntent', 'mobileStatusOnly');
  } else if (Object.prototype.hasOwnProperty.call(patch, 'completed_at')) {
    record.setRaw('coloringCompletionIntent', 'explicitDate');
  }
}

function applyColoringPageCompletion(e, isUpdate) {
  applyCompletionStatus(e, 'completed_at', isUpdate);

  const record = e.record;
  const intent = record.getString('coloringCompletionIntent');
  const previous = isUpdate ? record.original() : null;
  const isArchiveRestore =
    require(`${__hooks}/app_context.js`)
      .eventContext(e)
      .value('organized_glitter_archive_restore') === true;
  const status = record.getString('status');
  const completedAt = record.getString('completed_at');
  const explicitlyEditedDate = intent === 'explicitDate';
  const keepsGeneratedDate =
    !isArchiveRestore &&
    !explicitlyEditedDate &&
    previous?.getBool('mobile_completion_date_generated') === true &&
    status === previous.getString('status') &&
    completedAt === previous.getString('completed_at');
  record.set('mobile_completion_date_generated', keepsGeneratedDate);
  if (
    isArchiveRestore ||
    explicitlyEditedDate ||
    status !== 'completed' ||
    previous?.getString('status') === 'completed' ||
    completedAt
  ) {
    return;
  }

  const book = e.app.findRecordById('coloring_books', record.getString('book'));
  const owner = e.app.findRecordById('users', book.getString('user'));
  const timezone = owner.getString('timezone');
  const today = new DateTime()
    .time()
    .in(new Timezone(timezone === 'Local' ? 'UTC' : timezone))
    .format('2006-01-02');
  record.set('completed_at', today);
  record.set('mobile_completion_date_generated', intent === 'mobileStatusOnly');
}

module.exports = {
  applyCompletionStatus,
  applyColoringPageCompletion,
  setColoringPageCompletionIntent,
};
