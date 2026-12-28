# Uploads and fillable documents

## Uploading

One component, `components/app/FileField.tsx`, is used wherever a person picks a file: Documents, a family's page, the resource library, the family portal's documents, form answers, photos and highlights. (The website editor prepares its own small photos.)

1. The file starts uploading as soon as it's picked, in 1 MB parts to `/api/uploads`. Vercel refuses any request over 4.5 MB, so whole files can't be sent in one go.
2. A part that fails is sent again, up to six times with growing waits. When the device is offline it waits for the connection. "Try again" continues from the parts already received.
3. The form carries only the upload's id. The server action calls `takeUploads()`, which puts the parts together, checks the contents (`sniff()`), and deletes the parts in the same transaction as the save. If the save fails, the upload is still there.
4. Unused uploads are deleted a day later, the next time anyone starts an upload.

Limits: 20 MB a document, 10 MB a photo, 10 files at a time, 200 MB of unfinished uploads a person. They live in `lib/uploadRules.ts` and migration 0011; change both together, and the bucket limit.

Only the uploader can reach an unfinished upload, enforced by row-level security. Office files with macros are refused.

## Fillable versions

`lib/fillable.ts` reads a PDF or .docx on our own server (no outside service) and rebuilds it as a **draft** form. Ways in:

- Forms, "Start from a document": the headings and instructions come along with the questions.
- "Make fillable" beside a resource library file: the same.
- "Make fillable" beside a family's document: **questions only**, with a neutral title. Forms are visible to the whole team, a family's document isn't, so its text and name are never copied.

Owners and admins only. Families see nothing until someone publishes the form and sends it.

What it recognises: underscores and dotted lines, tick boxes, circles, Yes / No, questions, "Label:" lines, empty table cells (Word), signature lines, and real form fields in PDFs and Word.

What it can't do: read scans and photos, see lines drawn as graphics in a PDF, or rebuild tables from a PDF. Word files come through best.
