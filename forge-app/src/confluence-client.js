import api, { route } from '@forge/api';

function stripHtmlTags(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSearchKeywords(summary) {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'add', 'fix', 'update', 'create',
  ]);
  return String(summary || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w))
    .slice(0, 3);
}

/**
 * Discovers relevant Confluence spec/architecture pages for a Jira issue via CQL.
 * Fails gracefully (never throws) when Confluence is not installed on the site.
 */
export async function discoverConfluenceDocs(issueKey, summary, { useAppAuth = false } = {}) {
  const keywords = extractSearchKeywords(summary);
  const terms = [issueKey, ...keywords]
    .map((t) => String(t).replace(/"/g, '').trim())
    .filter(Boolean);

  if (terms.length === 0) {
    return { status: 'skipped', docs: [] };
  }

  const cqlClauses = terms.map((term) => `text ~ "${term}"`).join(' OR ');
  const cql = `type = page AND (${cqlClauses}) order by lastmodified desc`;

  try {
    const client = useAppAuth ? api.asApp() : api.asUser();
    const res = await client.requestConfluence(
      route`/wiki/rest/api/search?cql=${cql}&limit=4&excerpt=highlight`,
      {
        headers: { Accept: 'application/json' },
      }
    );

    if (!res.ok) {
      return {
        status: res.status === 401 || res.status === 403 ? 'not-installed' : `error-${res.status}`,
        docs: [],
      };
    }

    const data = await res.json();
    const baseUrl = data._links?.base || '';
    const docs = (data.results || []).map((item) => {
      const content = item.content || {};
      const webui = content._links?.webui || item.url || '';
      const url = webui.startsWith('http') ? webui : `${baseUrl}${webui}`;
      return {
        id: content.id || item.title,
        title: stripHtmlTags(item.title || content.title || 'Confluence Page'),
        space: item.resultGlobalContainer?.title || content.space?.name || 'Confluence',
        excerpt: stripHtmlTags(item.excerpt || '').slice(0, 220),
        url,
        lastModified: item.lastModified || null,
      };
    });

    return { status: 'connected', docs };
  } catch {
    return { status: 'not-installed', docs: [] };
  }
}
