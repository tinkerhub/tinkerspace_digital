import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { Switch } from '../../components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../components/ui/select';
import { useToast } from '../../components/ui/toast';
import { toEmbedUrl, exceedsLinkLimit, MAX_LINKS_PER_SPACE } from '../../utils/rotation';

const ALL = 'all';
const NEW_SLIDE = { title: '', url: '', durationSec: 20, space: ALL, enabled: true };

// null when the text is not a usable https link
function parseLink(raw) {
  try {
    const url = toEmbedUrl(raw);
    return url.startsWith('https://') ? url : null;
  } catch {
    return null;
  }
}

export default function SlidesPage() {
  const showToast = useToast();
  const [slides, setSlides] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [draft, setDraft] = useState(null); // null = dialog closed
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [{ data: slidesData, error }, { data: spacesData }] = await Promise.all([
      supabase.from('slides').select('*').order('id'),
      supabase.from('spaces').select('*').order('id'),
    ]);
    if (error) console.error('slides query failed:', error);
    setSlides(slidesData ?? []);
    setSpaces(spacesData ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Row level security makes a refused update/delete succeed with no rows,
  // so every write asks for the affected rows back.
  const write = async (query, message) => {
    const { data, error } = await query.select();
    const ok = !error && data.length > 0;
    showToast(ok ? message : 'Not saved. Is your account an admin?', ok ? undefined : 'error');
    load();
    return ok;
  };

  const update = (slide, changes, message) =>
    write(supabase.from('slides').update(changes).eq('id', slide.id), message);

  const checkLimit = (candidate) => {
    if (!exceedsLinkLimit(slides, spaces, candidate)) return true;
    showToast(`Limit is ${MAX_LINKS_PER_SPACE} enabled links per space`, 'error');
    return false;
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const url = parseLink(draft.url);
    if (!url) return showToast('Enter a full https:// link', 'error');
    if (new URL(url).origin === window.location.origin) return showToast('This app cannot show itself', 'error');

    const row = {
      title: draft.title.trim(),
      url,
      duration_ms: draft.durationSec * 1000,
      space_id: draft.space === ALL ? null : Number(draft.space),
      enabled: draft.enabled,
    };
    if (!checkLimit({ ...row, id: draft.id })) return;

    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke('check-embed', {
        body: { url, appOrigin: window.location.origin },
      });
      if (data?.blocked) {
        showToast('This website does not allow being shown inside another page', 'error');
        return;
      }
      if (error || !data?.ok) {
        const reason = data?.reason ?? 'the check service did not answer';
        // Timeouts mean the check could not run, not that the site refuses framing: save and warn.
        if (/timed out|did not answer/i.test(reason)) showToast('Link saved, but could not be checked. Verify it on the TV.', 'error');
        else if (!window.confirm(`Could not check this link (${reason}). The TV may show a blank screen. Save anyway?`)) return;
      }
      const table = supabase.from('slides');
      const saved = await write(draft.id ? table.update(row).eq('id', draft.id) : table.insert(row), 'Slide saved');
      if (saved) setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const edit = (slide) =>
    setDraft({
      id: slide.id,
      title: slide.title,
      url: slide.url,
      durationSec: slide.duration_ms / 1000,
      space: slide.space_id === null ? ALL : String(slide.space_id),
      enabled: slide.enabled,
    });

  const spaceName = (id) => (id === null ? 'All spaces' : spaces.find((s) => s.id === id)?.name ?? '—');
  const field = (key) => ({ value: draft[key], onChange: (e) => setDraft({ ...draft, [key]: e.target.value }) });
  const previewUrl = draft && parseLink(draft.url);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="text-lg font-semibold">Slides</h1>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Website links</CardTitle>
          <Button variant="outline" onClick={() => setDraft(NEW_SLIDE)}>
            <Plus size={14} /> Add link
          </Button>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
            Screens show Makers, then Calendar, then these links in order. A link loads once and stays loaded.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Space</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>On</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {slides.map((slide) => (
                <TableRow key={slide.id}>
                  <TableCell>
                    <div className="font-medium">{slide.title}</div>
                    <div className="max-w-xs truncate text-xs text-gray-400">{slide.url}</div>
                  </TableCell>
                  <TableCell>{spaceName(slide.space_id)}</TableCell>
                  <TableCell>{slide.duration_ms / 1000} sec</TableCell>
                  <TableCell>
                    <Switch
                      aria-label={`Show ${slide.title}`}
                      checked={slide.enabled}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        if (checkLimit({ ...slide, enabled })) update(slide, { enabled }, 'Slide updated');
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => update(slide, { reload_version: slide.reload_version + 1 }, 'TVs are reloading the page')}
                      >
                        <RefreshCw size={14} /> Reload on TVs
                      </Button>
                      <Button variant="outline" aria-label="Edit link" onClick={() => edit(slide)}>
                        <Pencil size={14} />
                      </Button>
                      <Button
                        variant="destructive"
                        aria-label="Delete link"
                        onClick={() => {
                          if (window.confirm(`Delete "${slide.title}"?`)) {
                            write(supabase.from('slides').delete().eq('id', slide.id), 'Slide deleted');
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        {draft && (
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{draft.id ? 'Edit link' : 'Add link'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="flex flex-col gap-3 text-sm">
              <label className="flex flex-col gap-1">
                Title
                <Input required {...field('title')} />
              </label>
              <label className="flex flex-col gap-1">
                Website link
                <Input type="url" required placeholder="https://" {...field('url')} />
              </label>
              <label className="flex flex-col gap-1">
                Duration (seconds)
                <Input type="number" required min="5" step="1" {...field('durationSec')} />
              </label>
              <label className="flex flex-col gap-1">
                Show in
                <Select value={draft.space} onValueChange={(space) => setDraft({ ...draft, space })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All spaces</SelectItem>
                    {spaces.map((space) => (
                      <SelectItem key={space.id} value={String(space.id)}>
                        {space.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              {previewUrl && new URL(previewUrl).origin !== window.location.origin && (
                <iframe
                  src={previewUrl}
                  title="Preview"
                  sandbox="allow-scripts allow-same-origin"
                  allow="screen-wake-lock"
                  className="h-48 w-full rounded-md border border-gray-200 bg-white dark:border-white/10"
                />
              )}
              <Button type="submit" disabled={saving}>
                {saving ? 'Checking…' : 'Save'}
              </Button>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
