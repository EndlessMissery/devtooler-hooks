import { useState, useEffect, useCallback } from 'react';
import { getKits, putKit, removeKit } from './services/db';
import { getTutorialKit } from './data/kitTemplates';
import { useLocale } from './contexts/LocaleContext';
import { DEFAULT_STANDARDS } from './components/KitStandardsForm';

function diffKit(old, next) {
  const changes = [];
  if (next.name !== old.name) changes.push(`Renamed to "${next.name}"`);
  if ((next.framework || '') !== (old.framework || '')) changes.push(`Framework: ${old.framework || 'none'} → ${next.framework || 'none'}`);

  const os = old.standards || {};
  const ns = next.standards || {};
  if (os.language !== ns.language)       changes.push(`Language: ${os.language} → ${ns.language}`);
  if (os.tsStrict !== ns.tsStrict)       changes.push(`TS strict: ${os.tsStrict ? 'on' : 'off'} → ${ns.tsStrict ? 'on' : 'off'}`);
  if (os.structure !== ns.structure)     changes.push(`File structure: ${os.structure} → ${ns.structure}`);
  if (JSON.stringify(os.splitFiles) !== JSON.stringify(ns.splitFiles)) changes.push('Split files updated');
  if (os.styling !== ns.styling)         changes.push(`Styling: ${os.styling} → ${ns.styling}`);
  if (os.functionStyle !== ns.functionStyle) changes.push(`Functions: ${os.functionStyle} → ${ns.functionStyle}`);
  if (os.exportStyle !== ns.exportStyle) changes.push(`Exports: ${os.exportStyle} → ${ns.exportStyle}`);
  if (os.comments !== ns.comments)       changes.push(`Comments: ${os.comments ? 'on' : 'off'} → ${ns.comments ? 'on' : 'off'}`);
  if (os.codeLanguage !== ns.codeLanguage) changes.push(`Code language: ${os.codeLanguage} → ${ns.codeLanguage}`);
  if ((os.customRules || '') !== (ns.customRules || '')) changes.push('Custom rules updated');

  const oldCount = old.files?.length ?? 0;
  const newCount = next.files?.length ?? 0;
  if (oldCount !== newCount) changes.push(`Files: ${oldCount} → ${newCount}`);
  else if (JSON.stringify(old.files) !== JSON.stringify(next.files)) changes.push('Example files updated');

  return changes.length ? changes.join(' · ') : 'Minor update';
}

const TUTORIAL_SEEDED_KEY = 'app_kits_seeded';

export function useKits() {
  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState(null);
  const { locale } = useLocale();

  useEffect(() => {
    getKits().then((stored) => {
      const sorted = stored.sort((a, b) => b.updatedAt - a.updatedAt);
      if (sorted.length === 0 && !localStorage.getItem(TUTORIAL_SEEDED_KEY)) {
        localStorage.setItem(TUTORIAL_SEEDED_KEY, '1');
        const tutorial = { ...getTutorialKit(locale), createdAt: Date.now(), updatedAt: Date.now() };
        putKit(tutorial);
        setKits([tutorial]);
        setSelectedKit(tutorial);
      } else {
        setKits(sorted);
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createKit = useCallback(async (data = {}) => {
    const kit = {
      id: crypto.randomUUID(),
      name: data.name || 'New kit',
      description: data.description || '',
      framework: data.framework || '',
      standards: data.standards ?? { ...DEFAULT_STANDARDS },
      files: data.files || [],
      customizations: data.customizations ?? null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await putKit(kit);
    setKits((prev) => [kit, ...prev]);
    setSelectedKit(kit);
    return kit;
  }, []);

  const updateKit = useCallback(async (id, patch) => {
    setKits((prev) =>
      prev.map((k) => {
        if (k.id !== id) return k;
        const summary = diffKit(k, patch);
        const entry = { at: Date.now(), summary };
        const changelog = [entry, ...(k.changelog || [])].slice(0, 50);
        const updated = { ...k, ...patch, id, updatedAt: Date.now(), changelog };
        putKit(updated);
        return updated;
      })
    );
    setSelectedKit((prev) => {
      if (prev?.id !== id) return prev;
      const summary = diffKit(prev, patch);
      const entry = { at: Date.now(), summary };
      const changelog = [entry, ...(prev.changelog || [])].slice(0, 50);
      return { ...prev, ...patch, updatedAt: Date.now(), changelog };
    });
  }, []);

  const deleteKit = useCallback(async (id) => {
    await removeKit(id);
    setKits((prev) => prev.filter((k) => k.id !== id));
    setSelectedKit((prev) => (prev?.id === id ? null : prev));
  }, []);

  return { kits, selectedKit, setSelectedKit, createKit, updateKit, deleteKit };
}
