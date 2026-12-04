# Supplemental video sitemap

Squarespace's sitemap remains the authoritative published URL list. The generator reads individual film pages and the existing retirement list in js/films-retired.js. It extracts public metadata and Vimeo embed URLs, omits retired/noindex/non-Vimeo pages, and rejects extraction errors and substantial unexpected reductions in entries. It does not verify playback or thumbnail availability; optional video runtime and publication date are deliberately omitted.

Run from the repository root:

    python3 tools/generate-video-sitemap.py

The GitHub Actions workflow runs daily, on generator/retirement-list changes, and manually. Its report is available as a workflow artifact. Only the generated XML is committed. The existing Cloudflare build copies dist/ unchanged.

Expected asset URL after deployment:

    https://markthomasfilms.mark-a7f.workers.dev/dist/video-sitemap.xml

Verify the HTTP response and search-engine acceptance before submission. A separately verified sitemap hostname may be necessary. Do not alter Squarespace DNS merely for this feature. If automatic Cloudflare deployment does not run for bot commits, configure a deployment trigger separately. No frontend assets or Squarespace code injection changes are necessary.

A failed run retains the last successful XML. Review the workflow logs and report before addressing missing or ambiguous video metadata.
