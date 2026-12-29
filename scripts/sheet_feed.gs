/**
 * Private roster feed for the map.
 *
 * Lives in the roster spreadsheet: Extensions > Apps Script. This copy is for
 * reference. It returns ONE tab as CSV, only to callers that send the token.
 *
 * Setup: run setup() once, then Deploy > New deployment > Web app,
 * "Execute as: Me", "Who has access: Anyone". The token is in
 * Project Settings > Script Properties > FEED_TOKEN.
 */
const TAB_ID = 644049566; // Active (Offboarded-FALSE)

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('FEED_TOKEN')) {
    props.setProperty('FEED_TOKEN', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  props.setProperty('SHEET_ID', SpreadsheetApp.getActiveSpreadsheet().getId());
}

function doPost(e) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('FEED_TOKEN');
  const sent = e && e.parameter && e.parameter.token;
  if (!token || sent !== token) return ContentService.createTextOutput('denied');

  const tab = SpreadsheetApp.openById(props.getProperty('SHEET_ID'))
    .getSheets()
    .find((s) => s.getSheetId() === TAB_ID);
  if (!tab) return ContentService.createTextOutput('tab not found');

  // Display values match what Google's own CSV export writes.
  const csv = tab.getDataRange().getDisplayValues()
    .map((row) => row.map((v) => '"' + v.replace(/"/g, '""') + '"').join(','))
    .join('\r\n');
  return ContentService.createTextOutput(csv);
}
