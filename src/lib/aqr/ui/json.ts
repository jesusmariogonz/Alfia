/* Rows written before the database connection was fixed (see the note on
   `prepare: false` in db.js) hold their JSON encoded twice, so they arrive as
   text instead of objects. */
export function asJson<T>(value: T): T {
  let out: unknown = value;
  for (let i = 0; i < 3 && typeof out === "string"; i++) {
    try {
      out = JSON.parse(out);
    } catch {
      return value;
    }
  }
  return out as T;
}
