const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** The tests write and delete rows, so they may only ever run against a database on this machine. */
export function assertLocalDatabase(url: string | undefined) {
  let host = "";
  let override = false;
  try {
    const parsed = new URL(url ?? "");
    host = parsed.hostname;
    // Postgres drivers let these replace the host in the address.
    override = [...parsed.searchParams.keys()].some((key) => /^host(addr)?$/i.test(key));
  } catch {
    // Missing or unreadable: refused below.
  }
  if (!override && LOCAL_HOSTS.includes(host)) return;
  // The URL holds a password, so name the host only.
  const found = override ? "a host parameter" : host ? `"${host}"` : "no readable host";
  throw new Error(`Tests refused to run: DATABASE_URL must point to localhost, 127.0.0.1 or ::1, found ${found}.`);
}
