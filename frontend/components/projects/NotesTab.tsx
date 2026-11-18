'use client';

import { useState, useEffect } from 'react';
import { ProjectNote, NoteType, ProjectStatus } from '@/lib/types';
import { noteApi, projectApi } from '@/lib/api';
import { FileUploadField } from '@/components/ui/FileUploadField';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/Dialog';
import { Plus, StickyNote, Loader2, AlertCircle, Pencil, ChevronDown, ChevronUp } from 'lucide-react';
const noteTypeLabels: Record<NoteType, string> = {
  risk: 'Risk',
  challenge: 'Challenge',
  observation: 'Observation',
  general: 'General',
};

const noteTypeColors: Record<NoteType, { bg: string; text: string }> = {
  risk: { bg: 'bg-red-100', text: 'text-red-800' },
  challenge: { bg: 'bg-orange-100', text: 'text-orange-800' },
  observation: { bg: 'bg-blue-100', text: 'text-blue-800' },
  general: { bg: 'bg-gray-100', text: 'text-gray-800' },
};

interface NotesTabProps {
  projectId: string;
  isAdmin?: boolean;
  projectStatus?: ProjectStatus;
  projectManagerId?: string | null;
}

export function NotesTab({ projectId, projectStatus, projectManagerId }: NotesTabProps) {
  const { user } = useAuth();
  const isProjectActive = !['completed', 'cancelled'].includes(projectStatus || '');
  const isProjectManager = projectManagerId === user?.id;
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingNote, setEditingNote] = useState<ProjectNote | null>(null);
  const [noteType, setNoteType] = useState<NoteType>('general');
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<NoteType | 'all'>('all');
  const [expandedHistory, setExpandedHistory] = useState<string | null>(null);

  const fetchNotes = async () => {
    try {
      const data = await noteApi.getByProjectId(projectId);
      setNotes(data.notes);
    } catch (err) {
      console.error('Failed to fetch notes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, [projectId]);

  const resetForm = () => {
    setNoteType('general');
    setContent('');
    setAttachments([]);
    setEditingNote(null);
    setError(null);
  };

  const handleEdit = (note: ProjectNote) => {
    setEditingNote(note);
    setNoteType(note.note_type);
    setContent(note.content);
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!content.trim()) {
      setError('Content is required');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (editingNote) {
        await noteApi.update(projectId, editingNote.id, { note_type: noteType, content });
      } else {
        await noteApi.create(projectId, { note_type: noteType, content });
      }
      for (const file of attachments) {
        await projectApi.uploadDocument(projectId, file, 'other');
      }
      setShowForm(false);
      resetForm();
      fetchNotes();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save note');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const filteredNotes = filterType === 'all' ? notes : notes.filter(n => n.note_type === filterType);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-lg font-medium">Notes & Issues</h3>
          {isProjectActive && isProjectManager && (
            <Button size="sm" onClick={() => { resetForm(); setShowForm(true); }} className="gap-1 shrink-0">
              <Plus className="h-4 w-4" />
              Add Note
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {(['all', 'risk', 'challenge', 'observation', 'general'] as const).map(type => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                filterType === type ? 'bg-main text-white' : 'bg-muted hover:bg-muted/80'
              }`}
            >
              {type === 'all' ? 'All' : noteTypeLabels[type]}
            </button>
          ))}
        </div>
      </div>

      {filteredNotes.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-32 text-center border rounded-lg">
          <StickyNote className="h-8 w-8 text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">No notes yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotes.map((note) => (
            <div key={note.id} className="border rounded-lg p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${noteTypeColors[note.note_type].bg} ${noteTypeColors[note.note_type].text}`}>
                      {noteTypeLabels[note.note_type]}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      by {note.created_by_name} on {formatDate(note.created_at)}
                    </span>
                    {note.edit_history && note.edit_history.length > 0 && (
                      <span className="text-xs text-muted-foreground italic">(edited)</span>
                    )}
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{note.content}</p>
                </div>
                <div className="flex items-center gap-1 ml-2">
                  {isProjectActive && isProjectManager && (
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(note)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}

                </div>
              </div>

              {note.edit_history && note.edit_history.length > 0 && (
                <div className="mt-2">
                  <button
                    onClick={() => setExpandedHistory(expandedHistory === note.id ? null : note.id)}
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {expandedHistory === note.id ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    {note.edit_history.length} edit(s)
                  </button>
                  {expandedHistory === note.id && (
                    <div className="mt-2 space-y-2 pl-4 border-l-2">
                      {note.edit_history.map((entry, i) => (
                        <div key={i} className="text-xs">
                          <span className="text-muted-foreground">{formatDate(entry.edited_at)}</span>
                          <p className="mt-0.5 text-muted-foreground italic">{entry.previous_content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={(open) => { setShowForm(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingNote ? 'Edit Note' : 'Add Note'}</DialogTitle>
            <DialogDescription>
              {editingNote ? 'Update note details' : 'Add a note or issue to this project'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4" />{error}
              </div>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Type</label>
              <select
                value={noteType}
                onChange={(e) => setNoteType(e.target.value as NoteType)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="general">General</option>
                <option value="risk">Risk</option>
                <option value="challenge">Challenge</option>
                <option value="observation">Observation</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Content</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write note content..."
                rows={5}
                className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <FileUploadField files={attachments} onChange={setAttachments} />
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => { setShowForm(false); resetForm(); }}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                {editingNote ? 'Update' : 'Add Note'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>


    </div>
  );
}
