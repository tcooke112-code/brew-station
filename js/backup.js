/* ==========================================================================
   Working Dog Brewery — backup.js
   --------------------------------------------------------------------------
   Getting recipes out of the app and back in again.

   The actual work of gathering and merging recipes lives in storage.js,
   where the data belongs. This file is only the plumbing either side of
   it: handing the browser a file to save, and reading one back.

   WHY A FILE AND NOT A CLOUD

   The brief wants this app to work in a barn with no internet, and to
   leave no trace of Joel's recipes on anybody's server. A plain JSON file
   satisfies both. It can be emailed to himself, dropped on a memory stick,
   or left in a folder, and because it is readable text, it will still make
   sense in ten years even if this app has long stopped running.
   ========================================================================== */

import * as storage from './storage.js';


/** "2026-11-30" in the device's own date, not UTC. */
function today() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}


/**
 * Save every recipe to a file the brewer chooses.
 *
 * There is no browser command for "save this text as a file". The way it
 * is done is to wrap the text in a Blob, ask the browser for a temporary
 * URL pointing at it, make an invisible link to that URL carrying the
 * `download` attribute, and click it. Roundabout, but it is the standard
 * approach and it works offline.
 *
 * @returns {{filename: string, count: number}}
 */
export function exportToFile() {
  const data = storage.exportAll();

  // `null, 2` indents the JSON. It makes the file bigger, and makes it
  // readable in any text editor — which matters for something whose whole
  // job is to still be useful when something has gone wrong.
  const text = JSON.stringify(data, null, 2);
  // Also deliberately unchanged. .gitignore excludes `brew-barn-*.json`
  // so a backup saved into this folder by a mis-aimed Save dialog cannot
  // be committed by accident. Renaming the file would step out from
  // behind that guard, and Joel's recipes are the one thing that must
  // never reach a public repository.
  const filename = `brew-barn-backup-${today()}.json`;

  const blob = new Blob([text], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();

  // Let go of the temporary URL, or the browser holds the whole file in
  // memory until the page is closed.
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename, count: data.recipes.length };
}


/**
 * Read a backup file the brewer picked.
 *
 * @param {File} file
 * @returns {Promise<{ok: boolean, data?: object, error?: string}>}
 */
export async function readBackupFile(file) {
  if (!file) return { ok: false, error: 'No file chosen.' };

  let text;
  try {
    text = await file.text();
  } catch (err) {
    return { ok: false, error: 'That file could not be read.' };
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return {
      ok: false,
      error: `"${file.name}" is not a backup file — it is not even JSON. `
           + `Backups are named like brew-barn-backup-2026-11-30.json.`,
    };
  }

  if (!data || !Array.isArray(data.recipes)) {
    return {
      ok: false,
      error: `"${file.name}" is a JSON file, but not one of ours — there is `
           + `no list of recipes in it.`,
    };
  }

  return { ok: true, data };
}


/**
 * A plain-language summary of what an import did.
 * @param {{added: number, skipped: number, problems: string[]}} result
 * @param {'merge'|'replace'} mode
 */
export function describeImport(result, mode) {
  const parts = [];

  if (mode === 'replace') {
    parts.push(
      result.added === 1
        ? 'Replaced everything with the 1 recipe in that file.'
        : `Replaced everything with the ${result.added} recipes in that file.`
    );
  } else {
    parts.push(
      result.added === 0 ? 'Nothing new to add.'
      : result.added === 1 ? 'Added 1 recipe.'
      : `Added ${result.added} recipes.`
    );

    if (result.skipped > 0) {
      parts.push(
        result.skipped === 1
          ? '1 was already here in a newer version, so it was left alone.'
          : `${result.skipped} were already here in newer versions, so they `
            + `were left alone.`
      );
    }
  }

  parts.push(...result.problems);
  return parts.join(' ');
}
