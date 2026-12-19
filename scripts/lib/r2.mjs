// R2 access for the local scripts. Keys come from .env and never leave this machine.
import { AwsClient } from 'aws4fetch';

export const R2_KEYS = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL'];

/** null when no R2 key is set (local mode); throws when only some are. */
export function r2FromEnv(env) {
  const set = R2_KEYS.filter(k => env[k]);
  if (!set.length) return null;
  if (set.length < R2_KEYS.length)
    throw new Error(`R2 is half configured. Set all of ${R2_KEYS.join(', ')} in .env, or none for local mode.`);
  const client = new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
  });
  const base = `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}`;
  const request = async (key, init = {}) => {
    // dropped connections and 5xx replies happen over hundreds of requests: retry those twice, with a pause
    for (let attempt = 1; ; attempt++) {
      let res;
      try {
        res = await client.fetch(`${base}/${key}`, init);
      } catch (err) {
        if (attempt < 3) {
          await new Promise(r => setTimeout(r, 500 * attempt));
          continue;
        }
        throw new Error(`R2 ${init.method ?? 'GET'} ${key} failed: ${err.message}`);
      }
      if (res.status >= 500 && attempt < 3) {
        await new Promise(r => setTimeout(r, 500 * attempt));
        continue;
      }
      if (!res.ok && !(init.method === 'DELETE' && res.status === 404))
        throw new Error(`R2 ${init.method ?? 'GET'} ${key} failed: ${res.status} ${await res.text()}`);
      return res;
    }
  };
  return {
    bucket: env.R2_BUCKET,
    publicUrl: env.R2_PUBLIC_URL.replace(/\/$/, ''),
    request,
    /** Every key under a prefix, following continuation pages. */
    async list(prefix) {
      const keys = [];
      let token = '';
      do {
        const q = new URLSearchParams({ 'list-type': '2', prefix });
        if (token) q.set('continuation-token', token);
        const res = await client.fetch(`${base}?${q}`);
        if (!res.ok) throw new Error(`R2 list ${prefix} failed: ${res.status} ${await res.text()}`);
        const page = parseList(await res.text());
        keys.push(...page.keys);
        token = page.next;
      } while (token);
      return keys;
    },
  };
}

const unescapeXml = s =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** Reads one ListObjectsV2 XML page. */
export function parseList(xml) {
  const keys = [...xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map(m => unescapeXml(m[1]));
  const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
  const next = truncated
    ? unescapeXml(xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1] ?? '')
    : '';
  return { keys, next };
}
