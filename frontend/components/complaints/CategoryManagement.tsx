'use client';

import { useState } from 'react';
import { ComplaintCategory } from '@/lib/types';
import { complaintApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import {
  AlertCircle,
  Plus,
  Loader2,
  Trash2,
} from 'lucide-react';

interface CategoryManagementProps {
  categories: ComplaintCategory[];
  onClose: () => void;
  onSuccess: () => void;
}

export function CategoryManagement({ categories, onClose, onSuccess }: CategoryManagementProps) {
  const [categoriesList] = useState(categories);
  const [showAddForm, setShowAddForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  const handleAdd = async () => {
    if (!newName.trim()) return;
    setLoading(true);
    setActionError('');
    try {
      await complaintApi.createCategory({
        name: newName.toLowerCase().replace(/\s+/g, '_'),
        description: newDescription,
      });
      setNewName('');
      setNewDescription('');
      setShowAddForm(false);
      onSuccess();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to add category. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this category?')) return;
    setLoading(true);
    setActionError('');
    try {
      await complaintApi.deleteCategory(id);
      onSuccess();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete category. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Complaint Categories</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {actionError && (
            <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {actionError}
            </div>
          )}

          {/* Add new category form */}
          {showAddForm ? (
            <div className="p-4 bg-slate-50 rounded-lg space-y-3">
              <div>
                <Label>Category Name</Label>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., infrastructure"
                />
                <p className="text-xs text-slate-500 mt-1">Will be saved as: {newName.toLowerCase().replace(/\s+/g, '_')}</p>
              </div>
              <div>
                <Label>Description</Label>
                <Input
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="What type of complaints"
                />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={handleAdd} disabled={loading || !newName.trim()}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setShowAddForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" onClick={() => setShowAddForm(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Category
            </Button>
          )}

          {/* Existing categories */}
          <div className="space-y-2">
            <h4 className="font-medium text-sm text-slate-600">Existing Categories</h4>
            {categoriesList.length === 0 ? (
              <p className="text-sm text-slate-500">No categories yet</p>
            ) : (
              categoriesList.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-3 bg-white border rounded-lg"
                >
                  <div>
                    <p className="font-medium text-slate-900 capitalize">{cat.name.replace(/_/g, ' ')}</p>
                    {cat.description && (
                      <p className="text-xs text-slate-500">{cat.description}</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(cat.id)}
                    className="text-red-500 hover:text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
