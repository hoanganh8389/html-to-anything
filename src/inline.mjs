// JSON that is safe inside an inline <script>: no "</script>", no U+2028 / U+2029 line breaks.
const BACKSLASH = String.fromCharCode(92);
export function inlineJson(value) {
  return JSON.stringify(value).replace(/[<\u2028\u2029]/g, (c) => BACKSLASH + 'u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
