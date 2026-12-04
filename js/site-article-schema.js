/* Complete Squarespace's existing Article and BlogPosting metadata.
 * No new top-level Article, no changes to visible content.
 * Only use the existing article author, canonical URL and image.
 */
(function () {
  'use strict';
  const home = 'https://www.markthomasfilms.com/';
  const organizationId = home + '#organization';
  const businessName = 'Mark Thomas Films';
  const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
  const ownAuthor = value => normalize(typeof value === 'string' ? value : value?.name) === normalize(businessName);
  const articleType = value => [].concat(value || []).some(t =>
    typeof t === 'string' && /^(?:(?:https?:\/\/schema\.org\/)|schema:)?(?:Article|BlogPosting)$/.test(t));

  function canonicalPage(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const u = new URL(value, home);
      if (u.origin !== new URL(home).origin || u.search || u.hash) return '';
      return u.href.replace(/\/$/, '');
    } catch (_) { return ''; }
  }
  function httpsImage(value) {
    const list = Array.isArray(value) ? value : [value];
    for (const item of list) {
      const raw = typeof item === 'string' ? item : item?.url || item?.contentUrl;
      if (typeof raw !== 'string' || !/^(?:https?:)?\/\//i.test(raw)) continue;
      try {
        const u = new URL(raw, home);
        if (!['http:', 'https:'].includes(u.protocol)) continue;
        // Squarespace image CDN serves the same paths over HTTPS.
        if (u.protocol === 'http:' && !/(^|\.)squarespace\.com$|(^|\.)squarespace-cdn\.com$/i.test(u.hostname)) continue;
        u.protocol = 'https:';
        return u.href;
      } catch (_) { /* try next image */ }
    }
    return '';
  }
  function author(value, sharedEntity = false) {
    if (!ownAuthor(value)) return value;
    if (typeof value === 'object' && (value.url || value['@id'] || (value['@type'] && !['Thing','Organization'].includes(value['@type'])))) {
      return value;
    }
    if (sharedEntity) return {'@id': organizationId};
    return {...(typeof value === 'object' ? value : {}), '@type': 'Organization',
      name: businessName, url: home};
  }
  function updateArticle(value, canonical, sharedEntity = false) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value['@graph'] ||
        !articleType(value['@type']) || !canonical ||
        canonicalPage(value.url || value.mainEntityOfPage?.['@id'] || value.mainEntityOfPage) !== canonical ||
        !ownAuthor(value.author)) return null;
    const corrected = author(value.author, sharedEntity);
    const image = httpsImage(value.image);
    return {value: {...value, author: corrected}, image,
      changed: corrected !== value.author};
  }
  function scopedProperty(root, prop) {
    return Array.from(root.querySelectorAll('[itemprop~="' + prop + '"]')).some(node =>
      node.parentElement?.closest('[itemscope]') === root);
  }
  function supplementBlogPosting(root, image, verifiedAuthor, sharedEntity = false) {
    if (verifiedAuthor && !scopedProperty(root, 'author')) {
      const visible = root.querySelector('.blog-item-top-wrapper .blog-author-name');
      // Never replace or infer a different byline.
      if (!visible || ownAuthor(visible.textContent)) {
        const span = document.createElement('span');
        span.hidden = true;
        span.setAttribute('itemprop', 'author');
        span.setAttribute('itemscope', '');
        span.setAttribute('itemtype', 'https://schema.org/Organization');
        if (sharedEntity) {
          // The referenced organization already supplies name and URL.
          // Repeating its URL in microdata creates Google's duplicate warning.
          span.setAttribute('itemid', organizationId);
        } else {
          const name = document.createElement('meta');
          name.setAttribute('itemprop', 'name');
          name.setAttribute('content', businessName);
          const url = document.createElement('link');
          url.setAttribute('itemprop', 'url');
          url.href = home;
          span.append(name, url);
        }
        root.appendChild(span);
      }
    }
    if (image && !scopedProperty(root, 'image')) {
      const link = document.createElement('link');
      link.setAttribute('itemprop', 'image');
      link.href = image;
      root.appendChild(link);
    }
  }
  function init() {
    const canonical = canonicalPage(document.querySelector('link[rel="canonical"]')?.href ||
      document.querySelector('meta[property="og:url"]')?.content || '');
    if (!canonical || canonical !== canonicalPage(window.location.href) &&
        canonical !== canonicalPage(window.location.origin + window.location.pathname)) return;
    const sharedEntity = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).some(node => {
      try {
        const v = JSON.parse(node.textContent);
        return v['@id'] === organizationId && ownAuthor(v) && v.url === home;
      } catch (_) { return false; }
    });
    const articles = [];
    for (const node of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const result = updateArticle(JSON.parse(node.textContent), canonical, sharedEntity);
        if (!result) continue;
        articles.push(result);
        if (result.changed) node.textContent = JSON.stringify(result.value).replace(/</g, '\\u003c');
      } catch (_) { /* preserve unrecognized markup */ }
    }
    // Only supplement microdata when a unique matching native JSON-LD
    // article establishes its actual author and article image.
    if (articles.length !== 1) return;
    const roots = document.querySelectorAll('article[itemscope][itemtype="https://schema.org/BlogPosting"], article[itemscope][itemtype="http://schema.org/BlogPosting"]');
    if (roots.length !== 1) return;
    const root = roots[0];
    if (!root.querySelector('.blog-item-content')) return;
    supplementBlogPosting(root, articles[0].image, true, sharedEntity);
  }
  window.MTF = window.MTF || {};
  window.MTF.articleSchema = {init, updateArticle, httpsImage, supplementBlogPosting};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
