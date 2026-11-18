# Soft Delete Implementation Guide

This document outlines the soft delete implementation in KatIMS, covering both backend architecture and frontend integration.

## Overview

Soft delete is a pattern where records are not permanently removed from the database but are instead marked as deleted. This allows for data recovery, auditing, and maintaining historical integrity, especially for financial and asset-related records.

## Backend Implementation

The backend uses a standardized utility and database schema to handle soft deletes.

### 1. Database Schema

Tables that support soft delete include the following columns:
- `deleted_at`: Timestamp when the record was deleted (NULL if active).
- `deleted_by`: UUID of the user who performed the deletion (NULL if active).

Additionally, a central audit table `deleted_items` tracks all deletions:
```sql
CREATE TABLE deleted_items (
    id UUID PRIMARY KEY,
    entity_type VARCHAR(50), -- e.g., 'project', 'asset'
    entity_id UUID,
    deleted_by UUID,
    deleted_at TIMESTAMP,
    original_data TEXT, -- JSON snapshot of the record
    deletion_reason TEXT
);
```

### 2. Utility Class

The `SoftDeleteUtility` in `src/utils/softDelete.ts` handles the logic:
- **softDelete**: Updates the record's `deleted_at` and inserts an audit log.
- **restore**: Resets `deleted_at` to NULL and removes the audit log.
- **permanentDelete**: Hard deletes the record and its audit log (use with caution).

### 3. API Implementation

Controllers use the utility to perform deletions.

**Example (Asset Controller):**
```typescript
async delete(req: Request, res: Response) {
    const { id } = req.params;
    const userId = req.user.id;
    await AssetService.delete(id, userId);
    res.json({ message: 'Asset moved to recycling bin' });
}
```

## Frontend Implementation

The frontend provides a user-friendly interface for deleting items, preventing accidental actions via confirmation dialogs.

### 1. API Client

Each entity's API client (`frontend/lib/api/*.api.ts`) must include a `delete` method.

**Example:**
```typescript
async delete(id: string) {
    return api.delete<{ message: string }>(`/assets/${id}`).then(r => r.data);
}
```

### 2. UI Pattern

To implement delete on a page (e.g., `AdminAssetsPage`):

1.  **Imports:**
    ```typescript
    import { Trash2 } from 'lucide-react';
    import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
    ```

2.  **State:**
    ```typescript
    const [itemToDelete, setItemToDelete] = useState<ItemType | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    ```

3.  **Handlers:**
    ```typescript
    const handleDelete = async () => {
        if (!itemToDelete) return;
        setIsDeleting(true);
        try {
            await api.delete(itemToDelete.id);
            await refreshList();
            setItemToDelete(null);
        } catch (error) {
            console.error(error);
        } finally {
            setIsDeleting(false);
        }
    };
    ```

4.  **Component:**
    ```tsx
    // Delete Button
    <button onClick={() => setItemToDelete(item)}>
        <Trash2 className="h-4 w-4" />
    </button>

    // Confirmation Dialog
    <ConfirmDialog
        open={!!itemToDelete}
        onOpenChange={(open) => !open && setItemToDelete(null)}
        title="Delete Item"
        description="Are you sure? This action moves the item to the recycling bin."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDelete}
        loading={isDeleting}
    />
    ```

## Supported Entities

Soft delete is currently implemented for:
- **Projects**: `frontend/app/dashboard/admin/projects/page.tsx`
- **Requisitions**: `frontend/app/dashboard/admin/requisitions/page.tsx`
- **Assets**: `frontend/app/dashboard/admin/assets/page.tsx`
- **Complaints**: `frontend/app/dashboard/admin/complaints/page.tsx`

## Restoration

Restoration is an **Admin-only** feature. Deleted items can be viewed and restored via specific endpoints (e.g., `GET /api/assets/deleted`) or directly through the database if a UI is not yet available for that specific entity.
