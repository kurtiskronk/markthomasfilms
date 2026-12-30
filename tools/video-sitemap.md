# Supplemental video sitemap

Squarespace's sitemap remains the authoritative published URL list. The generator reads individual film pages and the existing retirement list in js/films-retired.js. It extracts public metadata and Vimeo embed URLs, omits retired/noindex/non-Vimeo pages, and rejects extraction errors and substantial unexpected reductions in entries. It does not verify playback or thumbnail availability; optional video runtime and publication date are deliberately omitted.

Run from the repository root:

    python3 tools/generate-video-sitemap.py

The GitHub Actions workflow runs daily, on generator/retirement-list changes, and manually. Its report is available as a workflow artifact. Only the generated XML is committed. The existing Cloudflare build copies dist/ unchanged.

Expected asset URL after deployment:

    https://markthomasfilms.mark-a7f.workers.dev/dist/video-sitemap.xml

Verify the HTTP response and search-engine acceptance before submission. A separately verified sitemap hostname may be necessary. Do not alter Squarespace DNS merely for this feature. If automatic Cloudflare deployment does not run for bot commits, configure a deployment trigger separately. No frontend assets or Squarespace code injection changes are necessary.

A failed run retains the last successful XML. Review the workflow logs and report before addressing missing or ambiguous video metadata.

## Metadata enrichment

The generator normalizes encoded HTML in titles/descriptions, prefers the named SEO description, and retrieves Vimeo upload dates and durations through oEmbed when available. Known dates and durations are reused for the identical player URL. The generated dist/video-metadata.json contains the same film records for subsequent structured-data work. Missing Vimeo metadata is reported, not fabricated; it does not block XML publication. Vimeo upload date is not necessarily first public publication date. Playback remains unverified.

## Film-page VideoObject

The three suspected removed Vimeo uploads (1225352791, 1225595539, 1225670781) are explicitly excluded by ID, not page URL; replacement uploads with new IDs may qualify. Existing page presentation is unchanged. The generator writes dist/video-metadata.js from the same records as the XML and JSON. loader.js loads this data and js/films-video-schema.js only on individual film pages. The module checks the canonical URL, matching embed, retirement notice and existing video schema before adding JSON-LD. It omits incomplete records. Vimeo upload timestamps are used as the best available publication proxy; no timezone is fabricated. Actual public playback and Google rendered-page eligibility must be checked separately. Both sitemap submissions retain https://seo.markthomasfilms.com/dist/video-sitemap.xml.

## Final schema cleanup

Vimeo's embedded player independently exposes a valid VideoObject, as confirmed in Google's rendered Rich Results Test. The custom video module is retained for future explicit fallback use but is no longer loaded automatically; cross-origin iframe schema cannot reliably be detected by parent-page JavaScript. The sitemap continues to use website SEO titles/descriptions and preserves Vimeo hashes when present in source markup or verified oEmbed iframe HTML. Cached metadata without a prior oEmbed player check is refreshed. The business cleanup module conservatively merges the identified native Organization and LocalBusiness JSON-LD into the existing custom #organization entity only when all required identity/image/address checks succeed. No other schema is removed. Optional price range is intentionally omitted.

## Optional structured-data completion

The site article module enriches the existing native Article author and matching BlogPosting microdata from the verified native author and article image. It does not replace article content, add another top-level Article, or alter unrelated authors. Business logo is filled only when the native image matches the previously verified publisher logo. Optional priceRange is left unset without authoritative pricing. Existing VideoObject and breadcrumbs are unchanged. Verify rendered rich results after deployment; optional warnings do not invalidate otherwise valid items.

Confirmed starting price: $3,500+. Added to the consolidated LocalBusiness when no priceRange already exists. The Article and BlogPosting author reference the shared organization by ID where available, rather than duplicating its URL. No street address is supplied without confirmed public business address information. Google rendered-page validation remains necessary.


## Route-specific native film restorations

The retirement title list remains intact. For explicitly approved replacements,
the generator reads the exact `approvedNativeReplacements` map from
`js/films-retired.js` (the same map used by the visitor-facing guard).
It includes only the approved Vimeo ID at the exact canonical route when
the published native film content contains the identified original block
and exactly one distinct replacement block with the matching approved ID.
Missing, duplicate, wrong, malformed, ambiguous, same-title alias or
cross-route approved-player data are excluded. No player is created or
native Squarespace content changed by the generator.

For those restored routes only, an explicit timezone-aware native page
`dateModified` supplies the last-modified calendar date when present;
otherwise the existing native sitemap value is used. The rest of the
catalog retains the original extraction and retirement behavior. Verify
actual rendered playback separately from metadata extraction and oEmbed.
