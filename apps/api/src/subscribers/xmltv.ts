export function parseXmltvTime(value: string) {
  const match = value?.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/,
  );
  if (!match) throw new Error(`Invalid XMLTV time: ${value}`);
  const [, year, month, day, hour, minute, second, sign, offHour, offMinute] =
    match;
  let timestamp = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  if (sign) {
    const offset = (+offHour * 60 + +offMinute) * 60000;
    timestamp += sign === "+" ? -offset : offset;
  }
  return new Date(timestamp);
}
export function xmlEscape(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
