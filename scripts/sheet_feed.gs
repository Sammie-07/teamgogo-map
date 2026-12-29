/**
 * Map roster feed: returns the active-agents tab as CSV to callers with the token.
 * Reference copy. The running copy is the standalone Apps Script project
 * "Map roster feed", owned by the account that owns the roster sheet.
 *
 * Setup from scratch:
 * 1. Sign in as the sheet owner, open https://script.google.com/create and paste
 *    this file. Keep it a separate project (not Extensions > Apps Script in the
 *    sheet) and do not share it: anyone who can edit it can read the token.
 * 2. Run `setup` once and approve access.
 * 3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 4. In the GitHub repo, save the web app URL as the secret SHEET_FEED_URL, and
 *    FEED_TOKEN (Project Settings > Script Properties) as SHEET_FEED_TOKEN.
 *
 * After an edit: Deploy > Manage deployments > Edit > New version keeps the URL.
 */
const SHEET_ID = '1AuNeVPAhWvdFvHiSIIz1UW6sgTMYSmIy05wTo42uVdY';
const TAB_ID = 644049566; // Active (Offboarded-FALSE)

function setup() {
  SpreadsheetApp.openById(SHEET_ID).getName(); // asks for sheet access
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('FEED_TOKEN')) {
    props.setProperty('FEED_TOKEN', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
}

function doPost(e) {
  const token = PropertiesService.getScriptProperties().getProperty('FEED_TOKEN');
  const sent = e && e.parameter && e.parameter.token;
  if (!token || sent !== token) return ContentService.createTextOutput('denied');

  const tab = SpreadsheetApp.openById(SHEET_ID).getSheets()
    .find((s) => s.getSheetId() === TAB_ID);
  if (!tab) return ContentService.createTextOutput('tab not found');

  const csv = tab.getDataRange().getDisplayValues()
    .map((row) => row.map((v) => '"' + v.replace(/"/g, '""') + '"').join(','))
    .join('\r\n');
  return ContentService.createTextOutput(csv);
}
