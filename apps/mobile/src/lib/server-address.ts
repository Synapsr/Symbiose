/**
 * The address of a server, as people type it: with or without `https://`.
 * Without it, a name on the internet is tried in https first: a server there
 * redirects http to https, and a redirect loses the sign-in on the way (iOS
 * even refuses plain http outside the local network). At home, http comes first.
 */

const clean = (input: string) => input.trim().replace(/\/+$/, '');

/** On the person's own network: an IP, a name without a dot, `.local`… or a port typed by hand. */
function atHome(address: string): boolean {
  const authority = address.split(/[/?#]/)[0]!.toLowerCase();
  if (authority.startsWith('[') || /:\d+$/.test(authority)) return true;
  return !authority.includes('.') || /^\d{1,3}(\.\d{1,3}){3}$/.test(authority) || /\.(local|lan|home|internal|home\.arpa)$/.test(authority);
}

/** The addresses to try, in order; none for an empty field. */
export function serverCandidates(input: string): string[] {
  const typed = clean(input);
  const address = typed.replace(/^https?:(\/\/|$)/i, '');
  if (!address) return [];
  if (/^https:/i.test(typed)) return [typed];
  if (!atHome(address)) return [`https://${address}`, `http://${address}`];
  return address === typed ? [`http://${address}`, `https://${address}`] : [typed];
}

/** The first address where `probe` finds a Symbiose server, with what it answered; null when none does. */
export async function findServer<T>(input: string, probe: (url: string) => Promise<T | null>): Promise<{ url: string; info: T } | null> {
  for (const url of serverCandidates(input)) {
    const info = await probe(url).catch(() => null);
    if (info) return { url, info };
  }
  return null;
}
