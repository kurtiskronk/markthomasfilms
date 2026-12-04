
/* =========================================================
	 MARK THOMAS FILMS — CLOUDFLARE JAVASCRIPT LOADER

	 Compiled CSS loads directly from Squarespace's header.
	 Keep the asset version synchronized with the CSS URL.
	 ========================================================= */

(function () {
		'use strict';

		const baseURL =
				'https://markthomasfilms.mark-a7f.workers.dev';

		const assetVersion =
				'2026-12-04-video-schema-r017';

		const jsFiles = [
				'js/films-tag-context.js',
				'js/films-cities-list.js',
				'js/films-testimonials.js',
				'js/films-footer-shared.js',

				'js/films-related-index.js',
				'js/films-related-config.js',

				/* Shared breadcrumb renderer + Films hierarchy */

				'js/site-breadcrumbs.js',
				'js/films-breadcrumbs.js',

				'js/films-browser.js',
				'js/films-cards.js',
				'js/films-testimonials-ui.js',
				'js/films-header.js',
				'js/films-detail-header.js',
				'js/films-retired.js',
				'js/films-footer.js',
				'js/films-seo.js',

				'js/films-related.js',
				'js/films-related-ui.js',

				/* Journal components */

				'js/journal-detail-header.js',
				'js/journal-series-header.js',
				'js/journal-related.js',
				'js/journal-archive.js',

				/* Shared components */

				'js/films.js',
				'js/films-archive-pagination.js',
				'js/forms.js',
				'js/site.js'
		];

		if (/^\/films\/(?!tag\/?$|category\/?$)[^/]+\/?$/i.test(window.location.pathname)) {
				jsFiles.push('dist/video-metadata.js', 'js/films-video-schema.js');
		}

		function assetURL(filename) {
				return (
						baseURL +
						'/' +
						filename +
						'?v=' +
						encodeURIComponent(assetVersion)
				);
		}

		let completed = 0;

		jsFiles.forEach(function (filename) {
				const script =
						document.createElement('script');

				script.src = assetURL(filename);
				script.async = false;

				script.setAttribute(
						'data-mtf-asset',
						filename
				);

				function finish() {
						completed += 1;

						if (completed === jsFiles.length) {
								console.info(
										'Mark Thomas Films: Cloudflare assets loaded.'
								);
						}
				}

				script.onload = finish;

				script.onerror = function () {
						console.error(
								'Mark Thomas Films: failed to load',
								filename
						);

						finish();
				};

				document.head.appendChild(script);
		});
})();
