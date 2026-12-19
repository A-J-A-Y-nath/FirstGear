# FirstGear Data Cleanup, Reset & Future Deletion Prompt

## Safe Manual Cleanup Procedure

Normal application startup **never** deletes data or resets tables.

To clean development/demo data manually:

```bash
node scripts/cleanup_reset_db.mjs
```

The script displays the exact database file path and current record counts before offering:
1. **Remove development/demo data only** (`DELETE-DEMO` confirmation required) — preserves real learners, courses, settings, and financial transactions.
2. **Remove a specific enquiry or ticket by ID** (`DELETE-<ID>` confirmation required).
3. **Archive and reset development database** (`RESET-DEV-DB` confirmation required; blocked when `NODE_ENV=production`).

Uploaded documents inside `data/uploads/` are never automatically deleted by the script.

For PostgreSQL deployments, review dependent foreign keys before executing any manual `DELETE` inside a `BEGIN; ... COMMIT;` transaction.

---

## Ready-to-Copy Prompt for Future Deletions

Copy and paste the block below when asking a future AI assistant to remove specific records or features:

```text
Before deleting or resetting anything in my FirstGear project, follow these rules strictly:
1. Inspect the project codebase and active database first. Do not assume schema or record IDs.
2. Identify the exact records or feature components I asked to remove.
3. Explain all foreign-key relationships and code dependencies that would be affected.
4. Present a clear list of every affected database record/table and source file.
5. Explicitly distinguish between DATA deletion (removing rows/files) and FEATURE removal (removing routes/UI/logic).
6. Stop and ask for my explicit confirmation before making any destructive modification or deletion.
7. Preserve all unrelated learner records, financial transactions, audit logs, uploaded documents, and working features.
8. Never run a destructive reset during application startup.
9. After confirmed execution, provide a concise summary of every file or record changed or removed.
```
