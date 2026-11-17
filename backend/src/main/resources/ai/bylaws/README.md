# Association Bylaws Markdown Guide (دليل لوائح الجمعية)

This directory contains the knowledge base files used by the AI RAG (Retrieval-Augmented Generation) pipeline.

## File Structure & Markdown Format

The `BylawDocumentLoader` splits each markdown file into discrete searchable articles based on markdown headings:

1. **Document Title**:
   The very first line must be an H1 heading with the name of the bylaw or regulation:
   ```markdown
   # لائحة العضويات
   ```

2. **Articles**:
   Each article must start with `## المادة N: <العنوان>`:
   ```markdown
   ## المادة 1: التعريفات
   يقصد بالعضو كل شخص طبيعي أو اعتباري قُبل طلب انتسابه...

   ## المادة 2: فئات العضوية
   تتكون العضوية من ثلاث فئات: منتسب، وسفير، وداعم...
   ```

3. **Article Metadata**:
   Each article becomes a document in the vector store with:
   - `source`: Document title (e.g. `لائحة العضويات`)
   - `article`: Article heading (e.g. `المادة 2: فئات العضوية`)
   - `file`: Markdown file name (e.g. `membership-bylaw.md`)

## Reindexing

- Files are parsed and indexed automatically on application boot when `ATHAR_AI_ENABLED=true`.
- Staff members can also trigger a hot reload without restarting the server:
  ```bash
  curl -X POST http://localhost:8080/api/ai/admin/bylaws/reindex -H "Cookie: JSESSIONID=..."
  ```
