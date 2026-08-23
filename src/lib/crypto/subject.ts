/** The distinguished-name fields the UI collects, in the order OpenSSL shows them. */
export type Subject = {
  commonName?: string;
  organization?: string;
  organizationalUnit?: string;
  locality?: string;
  state?: string;
  country?: string;
  emailAddress?: string;
};

export const SUBJECT_FIELDS: {
  key: keyof Subject;
  label: string;
  abbr: string;
  placeholder: string;
}[] = [
  { key: "commonName", label: "Common Name", abbr: "CN", placeholder: "example.com" },
  { key: "organization", label: "Organization", abbr: "O", placeholder: "Example Inc." },
  { key: "organizationalUnit", label: "Organizational Unit", abbr: "OU", placeholder: "IT" },
  { key: "locality", label: "Locality", abbr: "L", placeholder: "Cleveland" },
  { key: "state", label: "State / Province", abbr: "ST", placeholder: "Ohio" },
  { key: "country", label: "Country", abbr: "C", placeholder: "US" },
  { key: "emailAddress", label: "Email Address", abbr: "E", placeholder: "admin@example.com" },
];

/** DN attribute order, most specific last — the conventional X.500 ordering. */
const DN_ORDER: [keyof Subject, string][] = [
  ["country", "C"],
  ["state", "ST"],
  ["locality", "L"],
  ["organization", "O"],
  ["organizationalUnit", "OU"],
  ["commonName", "CN"],
  ["emailAddress", "E"],
];

/**
 * Converts the subject into the array-of-attributes form the X.509 layer takes.
 * Using the structured form rather than a "CN=..., O=..." string means values
 * containing commas or equals signs need no escaping.
 */
export function toJsonName(subject: Subject): Record<string, string[]>[] {
  return DN_ORDER.flatMap(([key, type]) => {
    const value = subject[key]?.trim();
    return value ? [{ [type]: [value] }] : [];
  });
}

export function isSubjectEmpty(subject: Subject): boolean {
  return toJsonName(subject).length === 0;
}
