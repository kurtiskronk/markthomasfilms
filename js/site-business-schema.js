/* Consolidate the site's redundant top-level business JSON-LD.
 * Only the known Squarespace declarations and the existing custom entity
 * are touched. All other schema and page markup are preserved.
 */
(function () {
  'use strict';
  const id = 'https://www.markthomasfilms.com/#organization';
  const name = 'Mark Thomas Films';
  const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
  const isType = (value, type) => [].concat(value || []).some(t =>
    typeof t === 'string' && (t === type || t === 'https://schema.org/' + type || t === 'http://schema.org/' + type));
  const isName = value => normalize(value) === normalize(name);
  const isPlain = x => x && typeof x === 'object' && !Array.isArray(x) && !x['@graph'];
  function role(value) {
    if (!isPlain(value)) return '';
    if (value['@id'] === id && isName(value.name) && isType(value['@type'], 'Organization')) return 'canonical';
    if (value['@id']) return '';
    if (isType(value['@type'], 'Organization') && isName(value.legalName) &&
        (!value.name || isName(value.name)) && value.email === 'mark@markthomasfilms.com') return 'native-org';
    if (isType(value['@type'], 'LocalBusiness') && isName(value.name) &&
        typeof value.address === 'string' && /Seguin,\s*TX/i.test(value.address)) return 'native-local';
    return '';
  }
  function merge(canonical, org, local) {
    if (role(canonical) !== 'canonical') return null;
    const out = {...canonical};
    for (const source of [org, local]) {
      if (!source) continue;
      for (const [key, value] of Object.entries(source)) {
        if (!key.startsWith('@') && key !== 'address' && key !== 'sameAs' &&
            (out[key] == null || out[key] === '')) out[key] = value;
      }
    }
    if (local) {
      out['@type'] = 'LocalBusiness';
      if (!out.priceRange) out.priceRange = '$3,500+'; // Confirmed starting price.
    }
    // This exact native business image was also declared by Squarespace as
    // the Article publisher logo in Google's tested film HTML. Reuse it
    // as a logo only when it matches the verified asset, not arbitrary images.
    const verifiedLogo = 'https://static1.squarespace.com/static/6a93177fab3bb776e4354e2b/t/6abd63632124f02c452bdaed/1796316926560/';
    if (!out.logo && out.image === verifiedLogo) out.logo = verifiedLogo;
    out.sameAs = [...new Set([].concat(canonical.sameAs || [], org?.sameAs || [], local?.sameAs || [])
      .filter(x => typeof x === 'string').map(x => x.replace(/^http:\/\//, 'https://')))];
    if (isPlain(canonical.address)) {
      out.address = {...canonical.address};
      const raw = local?.address || org?.address || '';
      if (!out.address.postalCode && typeof raw === 'string' && /Seguin,\s*TX,\s*78155\b/i.test(raw)) out.address.postalCode = '78155';
    }
    // Do not discard the existing declarations unless the merged entity
    // retains the verified business image and address.
    if (!out.name || !out.image || !out.address) return null;
    return out;
  }
  function init() {
    const entries = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(node => {
      try { const value = JSON.parse(node.textContent); return {node, value, role: role(value)}; }
      catch (_) { return {node, role: ''}; }
    });
    const canonical = entries.filter(x => x.role === 'canonical');
    const org = entries.filter(x => x.role === 'native-org');
    const local = entries.filter(x => x.role === 'native-local');
    if (canonical.length !== 1 || org.length > 1 || local.length > 1) return false;
    if (!org.length && !local.length) return false;
    const merged = merge(canonical[0].value, org[0]?.value, local[0]?.value);
    if (!merged) return false;
    canonical[0].node.textContent = JSON.stringify(merged).replace(/</g, '\\u003c');
    for (const entry of [...org, ...local]) entry.node.remove();
    return true;
  }
  window.MTF = window.MTF || {};
  window.MTF.businessSchema = {init, merge, role};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
