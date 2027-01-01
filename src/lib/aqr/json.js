/* Rows written before the database connection was fixed (see the note on
   `prepare: false` in db.js) hold their JSON encoded twice, so they arrive as
   text instead of objects. */

/** @template T
 *  @param {T} value
 *  @returns {T} */
export function asJson(value) {
  let out = /** @type {unknown} */ (value);
  for (let i = 0; i < 3 && typeof out === "string"; i++) {
    try {
      out = JSON.parse(out);
    } catch {
      return value;
    }
  }
  return /** @type {T} */ (out);
}
