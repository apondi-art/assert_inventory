# KatIMS Developer Guide

This guide covers the new features implemented in KatIMS including soft delete, file utilities, and data export (Excel, PDF). Follow these steps to set up and test each feature.

---

## Table of Contents

1. [Installation & Setup](#installation--setup)
2. [Database Migration](#database-migration)
3. [Soft Delete Feature](#soft-delete-feature)
4. [File Utility Testing](#file-utility-testing)
5. [Excel Export Testing](#excel-export-testing)
6. [PDF Export Testing](#pdf-export-testing)
7. [API Testing with Postman/cURL](#api-testing-with-postmancurl)
8. [Troubleshooting](#troubleshooting)

---

## Installation & Setup

### 1. Install Dependencies

Navigate to the backend directory and install the required libraries:

```bash
cd backend
npm install exceljs pdfkit
npm install -D @types/exceljs
```

### 2. Verify Installation

Check that libraries are in your package.json:

```bash
cat package.json | grep -E "(exceljs|pdfkit)"
```

Expected output:
```json
"exceljs": "^4.4.0",
"pdfkit": "^0.15.0"
```

---

## Database Migration

### Running the Migration

To apply the soft delete migration, run:

```bash
npm run migrate
```

### Migration Details

The migration `026_soft_delete.ts` adds:

1. **Main Tables - Soft Delete Columns**:
   - `requisitions` - added `deleted_at`, `deleted_by`
   - `projects` - added `deleted_at`, `deleted_by`
   - `assets` - added `deleted_at`, `deleted_by`
   - `complaints` - added `deleted_at`, `deleted_by`

2. **Child Tables - Soft Delete Columns**:
   - `milestones` - added `deleted_at`, `deleted_by`
   - `project_payments` - added `deleted_at`, `deleted_by`
   - `project_documents` - added `deleted_at`
   - `asset_documents` - added `deleted_at`
   - `complaint_attachments` - added `deleted_at`

3. **New Audit Table**:
   - `deleted_items` - tracks all deletions with original data snapshot

### Verify Migration

Check that tables have the new columns:

```sql
-- In PostgreSQL (via psql or pgAdmin)
\d requisitions
-- Should show: deleted_at, deleted_by columns

\d deleted_items
-- Should show the new table exists
```

### Rolling Back Migration

```bash
npm run migrate:rollback
```

---

## Soft Delete Feature

### How It Works

1. **Before**: `DELETE FROM requisitions WHERE id = 'xxx'`
2. **After**: 
   ```sql
   UPDATE requisitions 
   SET deleted_at = NOW(), deleted_by = 'user-uuid' 
   WHERE id = 'xxx';
   ```

3. **Queries Automatically Filter**: All SELECT queries exclude deleted items by default unless `includeDeleted: true` is passed.

### Testing Soft Delete

#### Test 1: Delete a Requisition

```bash
# Login first to get token
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Password123!"}'
```

```bash
# Delete a requisition (replace TOKEN and REQUISITION_ID)
curl -X DELETE http://localhost:5000/api/requisitions/REQUISITION_ID \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Testing soft delete"}'
```

Expected Response:
```json
{
  "message": "Requisition deleted successfully"
}
```

#### Test 2: View Deleted Requisitions

```bash
curl -X GET http://localhost:5000/api/requisitions/deleted \
  -H "Authorization: Bearer TOKEN"
```

Expected Response:
```json
{
  "requisitions": [
    {
      "id": "...",
      "requisition_number": "REQ-2026-03-04-001",
      "deleted_at": "2026-03-04T12:00:00.000Z",
      "deleted_by": "user-uuid",
      "deleted_by_name": "Admin User",
      ...
    }
  ]
}
```

#### Test 3: Restore a Requisition

```bash
curl -X POST http://localhost:5000/api/requisitions/REQUISITION_ID/restore \
  -H "Authorization: Bearer TOKEN"
```

Expected Response:
```json
{
  "message": "Requisition restored successfully"
}
```

#### Test 4: Verify Activity Log

```bash
curl -X GET http://localhost:5000/api/requisitions/REQUISITION_ID/audit \
  -H "Authorization: Bearer TOKEN"
```

Should show a "deleted" action in the audit trail.

### Testing Other Entities

| Entity | Delete | View Deleted | Restore |
|--------|--------|--------------|---------|
| Requisitions | `DELETE /api/requisitions/:id` | `GET /api/requisitions/deleted` | `POST /api/requisitions/:id/restore` |
| Projects | `DELETE /api/projects/:id` | `GET /api/projects/deleted` | `POST /api/projects/:id/restore` |
| Assets | `DELETE /api/assets/:id` | `GET /api/assets/deleted` | `POST /api/assets/:id/restore` |
| Complaints | `DELETE /api/complaints/:id` | `GET /api/complaints/deleted` | `POST /api/complaints/:id/restore` |

### Delete with Reason

All delete endpoints now accept an optional `reason` in the body:

```bash
curl -X DELETE http://localhost:5000/api/requisitions/ID \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Duplicate entry"}'
```

---

## File Utility Testing

### How It Works

The new `FileUtility` provides:
- `serveFile()` - View files inline in browser
- `downloadFile()` - Force file download
- `archiveFile()` - Move to archive instead of delete
- `isViewable()` - Check if file can be viewed inline

### Testing File View

#### Test 1: View Project File

```bash
# View a file inline
curl -X GET http://localhost:5000/api/files/projects/PROJECT_ID/filename.pdf \
  -H "Authorization: Bearer TOKEN" \
  -o downloaded_file.pdf
```

#### Test 2: Download Project File

```bash
# Force download
curl -X GET http://localhost:5000/api/files/projects/PROJECT_ID/filename.pdf/download \
  -H "Authorization: Bearer TOKEN" \
  -o downloaded_file.pdf
```

#### Test 3: View Asset File

```bash
curl -X GET http://localhost:5000/api/files/assets/ASSET_ID/filename.png \
  -H "Authorization: Bearer TOKEN" \
  -o image.png
```

### File Types

| Extension | Viewable Inline | Downloadable |
|-----------|----------------|--------------|
| `.pdf` | ✓ | ✓ |
| `.png` | ✓ | ✓ |
| `.jpg` | ✓ | ✓ |
| `.jpeg` | ✓ | ✓ |
| `.gif` | ✓ | ✓ |
| `.svg` | ✓ | ✓ |
| `.txt` | ✓ | ✓ |
| `.doc` | - | ✓ |
| `.docx` | - | ✓ |
| `.xls` | - | ✓ |
| `.xlsx` | - | ✓ |

### Testing Access Control

1. **Admin User**: Should access all files
2. **Department User**: Should only access files from their department
3. **Unauthorized**: Should get 403 Forbidden

```bash
# Test unauthorized access
curl -X GET http://localhost:5000/api/files/projects/OTHER_DEPT_PROJECT_ID/file.pdf \
  -H "Authorization: Bearer USER_TOKEN"
```

Expected: `{"error": "Access denied to this project's files"}`

---

## Excel Export Testing

### How It Works

The `ExcelExportUtility` generates Excel files server-side with:
- Pre-built templates for each module
- Custom column headers
- Title and formatting
- Proper Excel formatting

### Testing Excel Export

#### Test 1: Export Requisitions (via API - needs implementation)

You can use the utility directly in code:

```typescript
import { ExcelExportUtility } from './utils/excelExport.js';
import { RequisitionModel } from './models/Requisition.js';

// Get data
const requisitions = await RequisitionModel.findAll();

// Generate Excel
const buffer = await ExcelExportUtility.exportRequisitions(requisitions);

// Send to client
res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
res.setHeader('Content-Disposition', 'attachment; filename="requisitions.xlsx"');
res.send(buffer);
```

#### Test 2: Verify Excel File

1. Generate an Excel file using the utility
2. Open in Excel or LibreOffice
3. Verify:
   - ✓ Title row exists
   - ✓ Column headers are correct
   - ✓ Data is populated
   - ✓ Formatting (bold headers, alternating rows)

### Export Templates Available

| Template | Function | Columns |
|----------|----------|---------|
| Requisitions | `exportRequisitions()` | Number, Department, Description, Quantity, Unit, Budget, Status, Requested By, Created At |
| Projects | `exportProjects()` | Number, Title, Department, Manager, Status, Progress, Budget, Start Date, End Date |
| Assets | `exportAssets()` | Number, Name, Category, Department, Condition, Status, Verification, Created By |
| Complaints | `exportComplaints()` | Number, Description, Category, Department, Priority, Status, Assigned To, Created At |

### Custom Export Example

```typescript
const buffer = await ExcelExportUtility.exportToBuffer({
  sheetName: 'My Report',
  title: 'Custom Report Title',
  columns: [
    { header: 'ID', key: 'id', width: 10 },
    { header: 'Name', key: 'name', width: 25 },
    { header: 'Email', key: 'email', width: 30 },
  ],
  data: [
    { id: 1, name: 'John Doe', email: 'john@example.com' },
    { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
  ],
  filename: 'custom_report.xlsx'
});
```

---

## PDF Export Testing

### How It Works

The `PDFExportUtility` generates PDF files server-side with:
- Professional table layouts
- Automatic page breaks
- Headers and footers
- Alternating row colors

### Testing PDF Export

#### Test 1: Export Requisitions to PDF

Use the utility directly in code:

```typescript
import { PDFExportUtility } from './utils/pdfExport.js';
import { RequisitionModel } from './models/Requisition.js';

// Get data
const requisitions = await RequisitionModel.findAll();

// Generate PDF
const buffer = await PDFExportUtility.exportRequisitions(requisitions);

// Send to client
res.setHeader('Content-Type', 'application/pdf');
res.setHeader('Content-Disposition', 'attachment; filename="requisitions.pdf"');
res.send(buffer);
```

#### Test 2: Verify PDF File

1. Generate a PDF file using the utility
2. Open in PDF reader (Adobe, Chrome, etc.)
3. Verify:
   - ✓ Title is displayed
   - ✓ Column headers are visible
   - ✓ Data is populated
   - ✓ Table has alternating row colors
   - ✓ Page numbers in footer

### PDF Export Templates Available

| Template | Function | Orientation | Columns |
|----------|----------|-------------|---------|
| Requisitions | `exportRequisitions()` | Landscape | 8 columns |
| Projects | `exportProjects()` | Landscape | 9 columns |
| Assets | `exportAssets()` | Landscape | 8 columns |
| Complaints | `exportComplaints()` | Landscape | 8 columns |

### Custom PDF Export Example

```typescript
const buffer = await PDFExportUtility.exportToBuffer({
  title: 'Custom PDF Report',
  orientation: 'landscape',
  columns: [
    { header: 'ID', key: 'id', width: 30 },
    { header: 'Name', key: 'name', width: 80 },
    { header: 'Email', key: 'email', width: 100 },
  ],
  data: [
    { id: 1, name: 'John Doe', email: 'john@example.com' },
    { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
  ],
  filename: 'custom_report.pdf'
});
```

### Image Handling

The system handles images in two ways:

1. **Viewing/Downloading Uploaded Images**:
   - Images uploaded as attachments can be viewed inline
   - Use `/api/files/...` endpoints
   
2. **Exporting Image Data**:
   - Images stored in database (base64) can be included in exports
   - Use Excel export for images in spreadsheets

### CSV Export

For simple data export without formatting:

```typescript
// Simple CSV export
const csv = data.map(row => 
  columns.map(col => `"${row[col.key] || ''}"`).join(',')
).join('\n');

res.setHeader('Content-Type', 'text/csv');
res.setHeader('Content-Disposition', 'attachment; filename="export.csv"');
res.send(csv);
```

---

## API Testing with Postman/cURL

### Complete Test Script

Save as `test-soft-delete.sh`:

```bash
#!/bin/bash

BASE_URL="http://localhost:5000/api"
TOKEN="YOUR_JWT_TOKEN"

echo "=== Testing Soft Delete Features ==="

echo ""
echo "1. View Deleted Requisitions..."
curl -s -X GET "$BASE_URL/requisitions/deleted" \
  -H "Authorization: Bearer $TOKEN" | jq .

echo ""
echo "2. View Deleted Projects..."
curl -s -X GET "$BASE_URL/projects/deleted" \
  -H "Authorization: Bearer $TOKEN" | jq .

echo ""
echo "3. View Deleted Assets..."
curl -s -X GET "$BASE_URL/assets/deleted" \
  -H "Authorization: Bearer $TOKEN" | jq .

echo ""
echo "4. View Deleted Complaints..."
curl -s -X GET "$BASE_URL/complaints/deleted" \
  -H "Authorization: Bearer $TOKEN" | jq .

echo ""
echo "=== Testing File Utilities ==="

echo ""
echo "5. View Project File..."
curl -s -X GET "$BASE_URL/files/projects/PROJECT_ID/filename.pdf" \
  -H "Authorization: Bearer $TOKEN" \
  -o test_download.pdf

echo ""
echo "6. Download Project File..."
curl -s -X GET "$BASE_URL/files/projects/PROJECT_ID/filename.pdf/download" \
  -H "Authorization: Bearer $TOKEN" \
  -o test_download2.pdf

echo ""
echo "=== Tests Complete ==="
```

### Postman Collection

Import this collection:

```json
{
  "info": {
    "name": "KatIMS Soft Delete Tests",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "View Deleted Requisitions",
      "request": {
        "method": "GET",
        "url": "{{baseUrl}}/requisitions/deleted",
        "header": [
          { "key": "Authorization", "value": "Bearer {{token}}" }
        ]
      }
    },
    {
      "name": "Restore Requisition",
      "request": {
        "method": "POST",
        "url": "{{baseUrl}}/requisitions/{{requisitionId}}/restore",
        "header": [
          { "key": "Authorization", "value": "Bearer {{token}}" }
        ]
      }
    },
    {
      "name": "Delete Requisition with Reason",
      "request": {
        "method": "DELETE",
        "url": "{{baseUrl}}/requisitions/{{requisitionId}}",
        "header": [
          { "key": "Authorization", "value": "Bearer {{token}}" },
          { "key": "Content-Type", "value": "application/json" }
        ],
        "body": {
          "mode": "raw",
          "raw": "{\"reason\": \"Testing soft delete\"}"
        }
      }
    },
    {
      "name": "View Project File",
      "request": {
        "method": "GET",
        "url": "{{baseUrl}}/files/projects/{{projectId}}/{{filename}}",
        "header": [
          { "key": "Authorization", "value": "Bearer {{token}}" }
        ]
      }
    },
    {
      "name": "Download Project File",
      "request": {
        "method": "GET",
        "url": "{{baseUrl}}/files/projects/{{projectId}}/{{filename}}/download",
        "header": [
          { "key": "Authorization", "value": "Bearer {{token}}" }
        ]
      }
    }
  ]
}
```

---

## Troubleshooting

### Migration Issues

**Problem**: Migration fails with "relation already exists"

```bash
# Check current migrations
npm run migrate:rollback
npm run migrate
```

**Problem**: Column already exists

```sql
-- Manual fix in PostgreSQL
ALTER TABLE requisitions DROP COLUMN IF EXISTS deleted_at;
ALTER TABLE requisitions DROP COLUMN IF EXISTS deleted_by;
-- Then run migrate again
```

### Soft Delete Issues

**Problem**: Deleted items still appear in normal queries

- Check that the model uses `.whereNull('deleted_at')`
- Verify the migration ran successfully
- Check database directly:
  ```sql
  SELECT * FROM requisitions WHERE deleted_at IS NOT NULL;
  ```

**Problem**: Can't restore item

- Verify item exists with deleted_at set
- Check user has admin role for restore

### File Utility Issues

**Problem**: File not found (404)

- Check file exists in uploads directory
- Verify file path is correct
- Check file permissions

**Problem**: Access denied (403)

- Verify user has correct role
- Check user belongs to correct department

### Excel Export Issues

**Problem**: Excel file won't open

- Check buffer is properly converted
- Verify Content-Type header is correct
- Ensure no extra data in response

**Problem**: Empty Excel file

- Verify data exists in database
- Check model query returns data

---

## Testing Checklist

Use this checklist to verify all features:

- [ ] Migration runs successfully
- [ ] Deleted items table created
- [ ] Can delete requisition with reason
- [ ] Can view deleted requisitions
- [ ] Can restore deleted requisition
- [ ] Audit trail shows deletion
- [ ] Same for projects
- [ ] Same for assets
- [ ] Same for complaints
- [ ] Can view image file inline (.png, .jpg, .gif, .svg)
- [ ] Can view PDF file inline
- [ ] Can download any file type
- [ ] Access control works (403 for unauthorized)
- [ ] Excel export generates valid .xlsx file
- [ ] Excel has correct formatting (bold headers)
- [ ] Excel has correct data
- [ ] PDF export generates valid .pdf file
- [ ] PDF has title and headers
- [ ] PDF has alternating row colors
- [ ] PDF handles multiple pages correctly

---

## API Reference

### New Endpoints

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | `/api/requisitions/deleted` | List deleted requisitions | Admin/Dept Head |
| POST | `/api/requisitions/:id/restore` | Restore requisition | Admin |
| GET | `/api/projects/deleted` | List deleted projects | Admin/Dept Head |
| POST | `/api/projects/:id/restore` | Restore project | Admin |
| GET | `/api/assets/deleted` | List deleted assets | Admin/Dept Head |
| POST | `/api/assets/:id/restore` | Restore asset | Admin |
| GET | `/api/complaints/deleted` | List deleted complaints | Admin/Dept Head |
| POST | `/api/complaints/:id/restore` | Restore complaint | Admin |
| GET | `/api/files/:type/:id/:file/download` | Download file | Auth |

### Delete Request Format

```json
{
  "reason": "Optional reason for deletion"
}
```

### Deleted Item Response Format

```json
{
  "id": "uuid",
  "deleted_at": "2026-03-04T12:00:00.000Z",
  "deleted_by": "user-uuid",
  "deleted_by_name": "Admin User",
  "deletion_reason": "Testing",
  // ... other fields
}
```
