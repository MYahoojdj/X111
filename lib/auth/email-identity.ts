function emailPrefix(email: string) {
  return email.trim().toLowerCase().split("@")[0]?.split("+")[0] ?? "";
}

/** Build a friendly name and handle from the text before an email's @ sign. */
export function identityFromEmail(email: string) {
  const prefix = emailPrefix(email);
  const words = prefix
    .replace(/([a-z])([0-9])/g, "$1 $2")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  const displayName = words.length
    ? words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ").slice(0, 40)
    : "Player";
  const username = (words.join("_") || "player").slice(0, 20);

  return { displayName, username };
}
