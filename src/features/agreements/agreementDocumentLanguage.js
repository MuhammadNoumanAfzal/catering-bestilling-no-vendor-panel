// Presigned URLs must remain byte-for-byte unchanged or their signatures can fail.
export function agreementDocumentLanguage(url, language) {
  const parsed = new URL(url);
  const signed = [...parsed.searchParams.keys()].some((key) => /^(x-amz-|x-goog-|signature$|sig$|token$|policy$|key-pair-id$|expires$)/i.test(key));
  if (signed) return url;
  parsed.searchParams.set("lang", String(language || "").toLowerCase().startsWith("en") ? "en" : "nb");
  return parsed.toString();
}
