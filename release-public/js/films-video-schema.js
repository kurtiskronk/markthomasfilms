/* Mark Thomas Films — individual-film VideoObject JSON-LD.
 * Uses generated sitemap metadata. No Vimeo API calls in the browser.
 */
(function () {
  'use strict';
  const MTF = window.MTF = window.MTF || {};
  const origin = 'https://www.markthomasfilms.com';
  const pathPattern = /^\/films\/(?!tag\/?$|category\/?$)[^/]+\/?$/i;

  function containsVideoObject(value) {
    if (!value || typeof value !== 'object') return false;
    if (Array.isArray(value)) return value.some(containsVideoObject);
    const types = [].concat(value['@type'] || []);
    if (types.some(t => typeof t === 'string' && /(^|[/#:])VideoObject$/.test(t))) return true;
    return Object.values(value).some(containsVideoObject);
  }

  function durationISO(seconds) {
    if (!Number.isInteger(seconds) || seconds <= 0) return '';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    const remainder = seconds % 60;
    return 'PT' + (hours ? hours + 'H' : '') +
      (minutes ? minutes + 'M' : '') + (remainder ? remainder + 'S' : '');
  }

  function buildSchema(record) {
    if (!record || !record.title || !record.description || !record.thumbnail ||
        !record.player || !record.uploadDate || !record.url) return null;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(record.uploadDate) ||
        !Number.isFinite(Date.parse(record.uploadDate))) return null;
    try {
      const page = new URL(record.url);
      const player = new URL(record.player);
      const thumbnail = new URL(record.thumbnail);
      if (page.origin !== origin || !pathPattern.test(page.pathname) ||
          player.origin !== 'https://player.vimeo.com' ||
          !/^\/video\/\d+$/.test(player.pathname) || thumbnail.protocol !== 'https:') return null;
    } catch (_) { return null; }
    const data = {
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      '@id': record.url + '#video',
      name: record.title,
      description: record.description,
      thumbnailUrl: [record.thumbnail],
      uploadDate: record.uploadDate,
      embedUrl: record.player,
      url: record.url,
      mainEntityOfPage: record.url,
      publisher: {'@type': 'Organization', name: 'Mark Thomas Films', url: origin + '/'}
    };
    const duration = durationISO(record.duration);
    if (duration) data.duration = duration;
    return data;
  }

  function playerPresent(content, player) {
    const id = new URL(player).pathname.split('/').pop();
    const pattern = new RegExp('(?:player\\.vimeo\\.com/video/|vimeo\\.com/)' + id + '(?!\\d)');
    return Array.from(content.querySelectorAll('.sqs-block-video, iframe, [data-html], [data-url]'))
      .some(node => pattern.test((node.outerHTML || '').replace(/\\\//g, '/')));
  }

  function hasNativeVideoSchema() {
    if (document.querySelector('[itemtype$="/VideoObject"], [typeof~="VideoObject"], [typeof~="schema:VideoObject"]')) return true;
    return Array.from(document.querySelectorAll('script[type="application/ld+json"]:not([data-mtf-video-schema])'))
      .some(node => {
        try { return containsVideoObject(JSON.parse(node.textContent)); }
        catch (_) { return false; }
      });
  }

  function init() {
    if (!pathPattern.test(window.location.pathname)) return null;
    const existing = document.querySelector('script[data-mtf-video-schema]');
    if (existing) return existing;
    const canonical = document.querySelector('link[rel="canonical"]')?.href ||
      document.querySelector('meta[property="og:url"]')?.content;
    if (!canonical) return null;
    const key = canonical.replace(/\/$/, '');
    const records = MTF.videoMetadata || {};
    const record = records[canonical] || records[key] || records[key + '/'];
    if (!record || key !== origin + window.location.pathname.replace(/\/$/, '')) return null;
    if (document.querySelector('.mtf-retired-film, [data-mtf-retired-film]')) return null;
    if (hasNativeVideoSchema()) return null;
    const content = document.querySelector('.blog-item-content');
    const schema = buildSchema(record);
    if (!content || !schema || !playerPresent(content, record.player)) return null;
    const node = document.createElement('script');
    node.type = 'application/ld+json';
    node.setAttribute('data-mtf-video-schema', '');
    node.textContent = JSON.stringify(schema).replace(/</g, '\\u003c');
    document.head.appendChild(node);
    return node;
  }

  MTF.filmVideoSchema = { init, buildSchema, durationISO, containsVideoObject, playerPresent };
  function start() {
    if (init()) return;
    if (!pathPattern.test(window.location.pathname)) return;
    const content = document.querySelector('.blog-item-content');
    if (!content || document.querySelector('.mtf-retired-film, [data-mtf-retired-film]') ||
        hasNativeVideoSchema()) return;
    const observer = new MutationObserver(() => { if (init()) observer.disconnect(); });
    observer.observe(content, {childList: true, subtree: true, attributes: true,
      attributeFilter: ['src', 'data-src', 'data-html', 'data-url']});
    setTimeout(() => observer.disconnect(), 8000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {once: true});
  } else {
    start();
  }
})();
