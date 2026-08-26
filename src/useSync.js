import { useState, useCallback } from 'react';
import * as gistApi from './services/gist';
import * as db from './services/db';

const SETUP_SEEN_KEY = 'app_setup_seen';

function mergeItems(local, remote) {
  const map = new Map(local.map((x) => [x.id, x]));
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function useSync({ notes, projects, onMerge }) {
  const [isConfigured, setIsConfigured] = useState(() => Boolean(gistApi.getToken()));
  const [hasGistId, setHasGistId] = useState(() => Boolean(gistApi.getGistId()));
  const [githubUser, setGithubUser] = useState(() => gistApi.getUsername() || '');
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const [showSetup, setShowSetup] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(
    () => !gistApi.getToken() && !localStorage.getItem(SETUP_SEEN_KEY)
  );

  const dismissOnboarding = useCallback(() => {
    localStorage.setItem(SETUP_SEEN_KEY, '1');
    setShowOnboarding(false);
  }, []);

  const setOk = (msg) => { setStatus('success'); setMessage(msg); };
  const setErr = (msg) => { setStatus('error'); setMessage(msg); };

  const saveToken = useCallback(async (raw) => {
    setStatus('syncing');
    setMessage('Verifying token...');
    try {
      const user = await gistApi.testToken(raw.trim());
      gistApi.saveToken(raw.trim());
      gistApi.saveUsername(user.login);
      setGithubUser(user.login);
      setIsConfigured(true);
      setShowSetup(false);
      dismissOnboarding();

      setMessage('Looking for existing data on GitHub...');
      const existing = await gistApi.findExistingGist(raw.trim());

      if (existing) {
        gistApi.saveGistId(existing.id);
        setHasGistId(true);

        const remote = await gistApi.pull();
        const mergedNotes = mergeItems(notes, remote.notes ?? []);
        const mergedProjects = mergeItems(projects, remote.projects ?? []);
        await Promise.all(mergedNotes.map((n) => db.putNote(n)));
        await Promise.all(mergedProjects.map((p) => db.putProject(p)));
        onMerge(mergedNotes, mergedProjects);
        setOk(`Synced — ${mergedNotes.length} notes`);
      } else {
        setOk('Connected — push data from your main device');
      }
    } catch {
      setErr('Invalid token — check the "gist" scope');
    }
  }, [notes, projects, onMerge]);

  const push = useCallback(async () => {
    setStatus('syncing');
    setMessage('');
    try {
      await gistApi.push(notes, projects);
      setHasGistId(true);
      setOk(`Pushed ${new Date().toLocaleTimeString()}`);
    } catch (e) {
      setErr(e.message);
    }
  }, [notes, projects]);

  const pull = useCallback(async () => {
    setStatus('syncing');
    setMessage('');
    try {
      const remote = await gistApi.pull();
      const mergedNotes = mergeItems(notes, remote.notes ?? []);
      const mergedProjects = mergeItems(projects, remote.projects ?? []);
      await Promise.all(mergedNotes.map((n) => db.putNote(n)));
      await Promise.all(mergedProjects.map((p) => db.putProject(p)));
      onMerge(mergedNotes, mergedProjects);
      setOk(`Synced ${new Date().toLocaleTimeString()}`);
    } catch (e) {
      setErr(e.message);
    }
  }, [notes, projects, onMerge]);

  const disconnect = useCallback(() => {
    gistApi.disconnect();
    setIsConfigured(false);
    setHasGistId(false);
    setGithubUser('');
    setStatus('idle');
    setMessage('');
  }, []);

  return { isConfigured, hasGistId, githubUser, status, message, showSetup, setShowSetup, showOnboarding, dismissOnboarding, saveToken, push, pull, disconnect };
}
