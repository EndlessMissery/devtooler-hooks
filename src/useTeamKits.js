import { useState, useEffect, useCallback } from 'react';

const CACHE_KEY = 'app_team_kits_cache';
const CACHE_TTL = 5 * 60 * 1000;

export const TEAM_ERR = {
  REPO_NOT_FOUND: 'REPO_NOT_FOUND',
  PATH_NOT_FOUND: 'PATH_NOT_FOUND',
  NO_KITS:        'NO_KITS',
  AUTH:           'AUTH',
  RATE_LIMIT:     'RATE_LIMIT',
  UNKNOWN:        'UNKNOWN',
};

class TeamKitError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function parseRepoInput(raw) {
  if (!raw?.trim()) return null;
  let str = raw.trim().replace(/^https?:\/\/github\.com\//, '');
  const parts = str.split('/');
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo  = parts[1];
  const path  = parts.slice(2).join('/') || 'kits';
  return { owner, repo, path };
}

function toBase64(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function ghHeaders(token) {
  const h = { Accept: 'application/vnd.github.v3+json', 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function fetchContents(owner, repo, path, token) {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}`,
    { headers: ghHeaders(token) }
  );
  if (!res.ok) {
    if (res.status === 404) {
      const repoRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}`,
        { headers: ghHeaders(token) }
      );
      if (!repoRes.ok) {
        throw new TeamKitError(
          `Repository "${owner}/${repo}" not found`,
          TEAM_ERR.REPO_NOT_FOUND
        );
      }
      throw new TeamKitError(
        `Folder "${path}" not found in ${owner}/${repo}`,
        TEAM_ERR.PATH_NOT_FOUND
      );
    }
    if (res.status === 401) throw new TeamKitError('GitHub token missing or invalid', TEAM_ERR.AUTH);
    if (res.status === 403) throw new TeamKitError('GitHub API rate limit — add a token in Settings', TEAM_ERR.RATE_LIMIT);
    throw new TeamKitError(`GitHub API error ${res.status}`, TEAM_ERR.UNKNOWN);
  }
  return res.json();
}

async function fetchTeamKitsFromGitHub(repoStr, token) {
  const parsed = parseRepoInput(repoStr);
  if (!parsed) throw new TeamKitError('Invalid repo format — use "owner/repo" or "owner/repo/path"', TEAM_ERR.UNKNOWN);
  const { owner, repo, path } = parsed;

  const entries = await fetchContents(owner, repo, path, token);
  if (!Array.isArray(entries)) throw new TeamKitError('Expected a directory at the specified path', TEAM_ERR.UNKNOWN);

  const jsonFiles = entries.filter((e) => e.type === 'file' && e.name.endsWith('.json'));

  const kits = await Promise.all(
    jsonFiles.map(async (f) => {
      const res = await fetch(f.download_url);
      if (!res.ok) throw new Error(`Failed to fetch ${f.name}`);
      const kit = await res.json();
      return { ...kit, id: kit.id || f.sha, _team: true, _repoFile: f.path, _sha: f.sha };
    })
  );

  return kits;
}

export async function createTeamRepo(repoStr, token) {
  const parsed = parseRepoInput(repoStr);
  if (!parsed) throw new Error('Invalid repo format');
  const { owner, repo, path } = parsed;
  const headers = ghHeaders(token);

  const repoBody = JSON.stringify({
    name: repo,
    description: 'Team code standards — kit files',
    private: false,
    auto_init: true,
  });

  let createRes = await fetch('https://api.github.com/user/repos', {
    method: 'POST', headers, body: repoBody,
  });

  if (!createRes.ok && createRes.status !== 422) {
    createRes = await fetch(`https://api.github.com/orgs/${owner}/repos`, {
      method: 'POST', headers, body: repoBody,
    });
    if (!createRes.ok && createRes.status !== 422) {
      const err = await createRes.json().catch(() => ({}));
      throw new Error(err.message || `Could not create repository (${createRes.status})`);
    }
  }

  const readmeContent = toBase64(
    `# ${repo} - Kit Files\n\nAdd your team's kit .json files to this folder.\n`
  );
  const fileRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}/README.md`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({ message: 'Initialize team kits folder', content: readmeContent }),
    }
  );

  if (!fileRes.ok && fileRes.status !== 422) {
    const err = await fileRes.json().catch(() => ({}));
    throw new Error(err.message || `Could not create kits folder (${fileRes.status})`);
  }
}

export async function publishKitToRepo(kit, repoStr, token) {
  const parsed = parseRepoInput(repoStr);
  if (!parsed) throw new Error('Invalid repo format');
  const { owner, repo, path } = parsed;

  const filename = `${kit.name.replace(/[^a-z0-9-_]/gi, '_').toLowerCase()}.json`;
  const content = toBase64(JSON.stringify(kit, null, 2));

  let sha;
  const checkRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}/${filename}`,
    { headers: ghHeaders(token) }
  );
  if (checkRes.ok) {
    const existing = await checkRes.json();
    sha = existing.sha;
  }

  const body = {
    message: sha ? `Update kit: ${kit.name}` : `Add kit: ${kit.name}`,
    content,
    ...(sha ? { sha } : {}),
  };

  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}/${filename}`,
    { method: 'PUT', headers: ghHeaders(token), body: JSON.stringify(body) }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Publish failed (${res.status})`);
  }

  return filename;
}

export async function importKitFromUrl(rawUrl, token) {
  let url = rawUrl.trim();

  const blobMatch = url.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/
  );
  if (blobMatch) {
    const [, owner, repo, branch, path] = blobMatch;
    url = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  }

  const gistMatch = url.match(/^https?:\/\/gist\.github\.com\/([^/]+)\/([a-f0-9]+)/);
  if (gistMatch) {
    const [, , gistId] = gistMatch;
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`https://api.github.com/gists/${gistId}`, { headers });
    if (!res.ok) throw new Error(`Could not fetch Gist (${res.status})`);
    const gist = await res.json();
    const files = Object.values(gist.files);
    const jsonFile = files.find((f) => f.filename.endsWith('.json'));
    if (jsonFile) {
      const kit = JSON.parse(jsonFile.content);
      return { ...kit, id: crypto.randomUUID() };
    }
    return {
      id: crypto.randomUUID(),
      name: gist.description || 'Imported kit',
      description: '',
      framework: '',
      files: files.map((f) => ({
        id: crypto.randomUUID(),
        name: f.filename,
        language: f.language?.toLowerCase() || 'plaintext',
        content: f.content,
      })),
    };
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not fetch URL (${res.status})`);
  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('json') || url.endsWith('.json')) {
    const kit = await res.json();
    return { ...kit, id: crypto.randomUUID() };
  }

  const text     = await res.text();
  const filename = url.split('/').pop() || 'imported.js';
  const ext      = filename.split('.').pop()?.toLowerCase();
  const langMap  = { jsx: 'jsx', tsx: 'tsx', js: 'javascript', ts: 'typescript', css: 'css', py: 'python' };
  return {
    id: crypto.randomUUID(),
    name: filename.replace(/\.[^.]+$/, ''),
    description: `Imported from ${url}`,
    framework: ['jsx', 'tsx'].includes(ext) ? 'react' : '',
    files: [{ id: crypto.randomUUID(), name: filename, language: langMap[ext] || 'plaintext', content: text }],
  };
}

export function useTeamKits({ repoStr, token }) {
  const [kits,      setKits]      = useState([]);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [lastSync,  setLastSync]  = useState(null);

  const load = useCallback(async (force = false) => {
    if (!repoStr?.trim()) { setKits([]); setError(null); setErrorCode(null); return; }

    if (!force) {
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        if (cached && cached.repo === repoStr && Date.now() - cached.ts < CACHE_TTL) {
          setKits(cached.kits);
          setLastSync(new Date(cached.ts));
          setError(null);
          setErrorCode(null);
          return;
        }
      } catch {}
    }

    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const fetched = await fetchTeamKitsFromGitHub(repoStr, token);
      setKits(fetched);
      setLastSync(new Date());
      localStorage.setItem(CACHE_KEY, JSON.stringify({ repo: repoStr, ts: Date.now(), kits: fetched }));
    } catch (e) {
      setError(e.message);
      setErrorCode(e.code ?? TEAM_ERR.UNKNOWN);
    } finally {
      setLoading(false);
    }
  }, [repoStr, token]);

  useEffect(() => { load(); }, [load]);

  const refresh = useCallback(() => load(true), [load]);

  return { kits, loading, error, errorCode, lastSync, refresh };
}
