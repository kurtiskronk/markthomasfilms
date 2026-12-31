(function () {
	'use strict';

	window.MTF = window.MTF || {};

	function normalizeExcerptSpaces(excerpt) {

		const walker =
			document.createTreeWalker(
				excerpt,
				NodeFilter.SHOW_TEXT
			);

		let textNode =
			walker.nextNode();

		while (textNode) {

			textNode.nodeValue =
				textNode.nodeValue.replace(
					/\u00A0/g,
					' '
				);

			textNode =
				walker.nextNode();

		}
	}

	function normalizeArchiveHref(
		link,
		text
	) {

		const href =
			link.href;

		if (!href) {
			return '';
		}

		try {

			const url =
				new URL(
					href,
					window.location.origin
				);

			const match =
				url.pathname.match(
					/^\/(films|blog)\/(tag|category)\/[^/]+\/?$/i
				);

			/*
			 * Only normalize Squarespace film/blog
			 * tag and category archive URLs.
			 *
			 * All other links remain untouched.
			 */

			if (!match) {
				return href;
			}

			/*
			 * Squarespace archive URLs use +
			 * in place of spaces.
			 *
			 * Example:
			 * Kendall Point
			 * → Kendall+Point
			 *
			 * A genuine plus sign remains safely
			 * encoded as %2B.
			 */

			const encodedName =
				encodeURIComponent(
					text.trim()
				).replace(
					/%20/g,
					'+'
				);

			url.pathname =
				'/' +
				match[1] +
				'/' +
				match[2] +
				'/' +
				encodedName;

			return url.href;

		}

		catch (error) {

			return href;

		}
	}

	function collectUniqueLinks(
		root,
		selector
	) {

		if (!root) {
			return [];
		}

		const items =
			[];

		root
			.querySelectorAll(
				selector
			)
			.forEach(function (link) {

				const text =
					link.textContent
						.trim();

				if (!text) {
					return;
				}

				const href =
					normalizeArchiveHref(
						link,
						text
					);

				if (!href) {
					return;
				}

				const exists =
					items.some(function (item) {

						return (
							item.text
								.toLowerCase() ===
							text.toLowerCase()
						);

					});

				if (!exists) {

					items.push({
						text: text,
						href: href
					});

				}

			});

		return items;
	}

	function hideEnteredAllCapsTags(items) {

		return items.filter(function (item) {

			const originalText =
				item.text.trim();

			const lettersOnly =
				originalText.replace(
					/[^A-Za-z]/g,
					''
				);

			/*
			 * CSS text-transform does not alter textContent.
			 * This therefore checks how the tag was actually
			 * entered in Squarespace.
			 *
			 * Three or more letters in ALL CAPS are hidden.
			 * TX remains visible.
			 */

			const wasEnteredAllCaps =
				lettersOnly.length >= 3 &&
				lettersOnly ===
					lettersOnly.toUpperCase();

			return !wasEnteredAllCaps;

		});
	}

	function renderMetaLine(
		parent,
		items,
		lineClass,
		separatorClass
	) {

		if (
			!parent ||
			!items.length ||
			parent.querySelector(
				'.' + lineClass
			)
		) {
			return;
		}

		if (
			lineClass ===
				'mtf-film-tags'
		) {

			items =
				hideEnteredAllCapsTags(
					items
				);

		}

		if (!items.length) {
			return;
		}

		const line =
			document.createElement(
				'div'
			);

		line.className =
			lineClass;

		items.forEach(
			function (item, index) {

				if (index > 0) {

					const separator =
						document.createElement(
							'span'
						);

					separator.className =
						separatorClass;

					separator.textContent =
						' · ';

					line.appendChild(
						separator
					);

				}

				const link =
					document.createElement(
						'a'
					);

				link.href =
					item.href;

				link.textContent =
					item.text;

				line.appendChild(
					link
				);

			}
		);

		parent.appendChild(
			line
		);
	}

	async function loadPostTags(postURL) {

		try {

			const response =
				await fetch(
					postURL,
					{
						credentials:
							'same-origin'
					}
				);

			if (!response.ok) {
				return [];
			}

			const html =
				await response.text();

			const postDocument =
				new DOMParser()
					.parseFromString(
						html,
						'text/html'
					);

			return collectUniqueLinks(
				postDocument,
				'.blog-item-tag, ' +
				'a[href*="/films/tag/"], ' +
				'a[href*="/blog/tag/"]'
			);

		}

		catch (error) {

			console.warn(
				'Mark Thomas Films: unable to retrieve tags for',
				postURL,
				error
			);

			return [];

		}
	}

	function normalizeArchiveCardHeading(post, titleLink) {

		/*
		 * Squarespace renders film-card titles as H1s on tag/category
		 * archive pages. Once our archive header supplies the page H1,
		 * each individual film card should be a subordinate H2.
		 *
		 * Scope this conversion to pages where films-header.js has
		 * actually rendered the archive H1. This intentionally leaves
		 * the main /films listing unchanged in this targeted patch.
		 */

		const pageHeading =
			document.querySelector(
				'.mtf-archive-context-title:is(h1)'
			);

		if (!pageHeading || !titleLink) {
			return;
		}

		const heading =
			titleLink.closest(
				'h1.blog-title'
			);

		if (!heading) {
			return;
		}

		const replacement =
			document.createElement(
				'h2'
			);

		Array.from(
			heading.attributes
		).forEach(function (attribute) {

			replacement.setAttribute(
				attribute.name,
				attribute.value
			);

		});

		while (heading.firstChild) {

			replacement.appendChild(
				heading.firstChild
			);

		}

		heading.replaceWith(
			replacement
		);

	}



	// Only restore verified cover frames for the listed film cards.
	// A native Squarespace cover always takes precedence.
	const archiveCoverFallbacks = Object.freeze({
		'/films/michaela-kyle-st-hedwig-wedding-film':
			'https://i.vimeocdn.com/video/2200767705-26837b98c7a241e5d1185575956f804857c520dbe8b6c12f26459e9b7ede0a00-d_1280?region=us',
		'/films/mark-irma-westin-riverwalk-wedding-film':
			'https://i.vimeocdn.com/video/2200762457-2d6a5fe0408758cfeadb05382421c07611c6cc03cd34fefe720151b58f92be24-d_1280?region=us',
		'/films/mary-anne-stephen-bridal-veil-falls-wedding-film':
			'https://i.vimeocdn.com/video/2200765588-67d57d0a1c9cda0f0928e3518ec1a9110c7c6fc5952a37870d421a5a82d7f1f0-d_1280?region=us',
		'/films/wycoda-vince-panna-maria-yorktown-wedding-film':
			'https://i.vimeocdn.com/video/2209068221-a0844309cd6e3e35f402a204278e7f59c9448204dc9c8bdff22c8b49c8768358-d_1280?region=us',
		'/films/marianne-arturo-stonehaven-new-braunfels-wedding-film':
			'https://i.vimeocdn.com/video/2200761935-41493128a80539dc07c3a49fd89c53a7d3e8e64b1644d91c23d8dc6198c49127-d_1280?region=us',
		'/films/niki-ken-parker-chapel-weston-centre-wedding-film':
			'https://i.vimeocdn.com/video/2200769905-ac2e19984265e857a5148bd33cb2b5d94361fced49e6b45858b359804baba529-d_1280?region=us',
		'/films/megan-paulo-sacred-heart-chapel-alzafar-wedding-film':
			'https://i.vimeocdn.com/video/2200764614-ea23de10e87138f254cd5dd2d3fe715f4235732d24425d237f3883d30dc647b4-d_1280?region=us',
		'/films/michelle-calvin-chateau-cocomar-wedding-film':
			'https://i.vimeocdn.com/video/2200768037-fec67fc8faf80f5a19d57a401b08ffe1b135429f108d5457369a5ff3fd716995-d_1280?region=us',
		'/films/michael-jamie-japanese-tea-garden-wedding-film':
			'https://i.vimeocdn.com/video/2200766977-a9ef693d2199dcba0524d925973889e74490529f26d6d7f2132b0d0eb59f5c75-d_1280?region=us',
	});

	function buildArchiveCoverFallback(post, titleLink, postURL) {
		if (!/^\/films(?:\/(?:tag|category)\/[^/]+)?\/?$/i.test(window.location.pathname) ||
			!post.matches('article.blog-basic-grid--container') ||
			!post.closest('.blog-basic-grid.collection-content-wrapper') ||
			post.querySelector('a.image-wrapper, img, picture')) {
			return null;
		}

		const url = new URL(postURL, window.location.origin);
		if (url.origin !== window.location.origin ||
			!Object.prototype.hasOwnProperty.call(archiveCoverFallbacks, url.pathname)) {
			return null;
		}
		const cardText = titleLink.closest('.blog-basic-grid--text');
		if (!cardText || cardText.parentElement !== post || post.firstElementChild !== cardText) {
			return null;
		}

		const wrapper = document.createElement('a');
		wrapper.className = 'image-wrapper';
		wrapper.href = url.pathname;
		wrapper.setAttribute('aria-label', 'Watch ' + titleLink.textContent.trim());
		wrapper.setAttribute('data-animation-role', 'image');
		wrapper.setAttribute('data-mtf-cover-fallback', 'true');

		const image = document.createElement('img');
		image.className = 'image';
		image.alt = '';
		image.width = 1280;
		image.height = 720;
		image.loading = 'lazy';
		image.decoding = 'async';
		wrapper.appendChild(image);
		const mediaSlot = document.createElement('div');
		mediaSlot.appendChild(wrapper);
		const spacer = document.createElement('div');
		spacer.className = 'blog-article-spacer';
		image.addEventListener('error', function () { mediaSlot.remove(); spacer.remove(); }, { once: true });
		post.insertBefore(mediaSlot, cardText);
		post.insertBefore(spacer, cardText);
		image.src = archiveCoverFallbacks[url.pathname];
		return wrapper;
	}

	function process(post) {

		const titleLink =
			post.querySelector(
				'.blog-title a'
			);

		const metaSection =
			post.querySelector(
				'.blog-meta-section'
			);

		const readMore =
			post.querySelector(
				'.blog-more-link'
			);

		const excerpt =
			post.querySelector(
				'.blog-excerpt'
			);

		if (!titleLink) {
			return;
		}

		normalizeArchiveCardHeading(
			post,
			titleLink
		);

		const postURL =
			titleLink.href;

		const imageWrapper = post.querySelector('a.image-wrapper') ||
			buildArchiveCoverFallback(post, titleLink, postURL);

		post.classList.add(
			'mtf-film-card',
			'mtf-clickable-card'
		);

		if (imageWrapper) {

			imageWrapper.classList.add(
				'mtf-film-media'
			);

			const image =
				imageWrapper.querySelector(
					'img'
				);

			if (image) {

				image.classList.add(
					'mtf-film-image'
				);

			}
		}

		if (excerpt) {

			excerpt.classList.add(
				'mtf-film-excerpt'
			);

			normalizeExcerptSpaces(
				excerpt
			);

		}

		if (readMore) {

			readMore.textContent =
				'Watch the Film';

			readMore.classList.add(
				'mtf-watch-film'
			);

		}

		const categories =
			collectUniqueLinks(
				metaSection,
				'.blog-categories, ' +
				'a[href*="/films/category/"], ' +
				'a[href*="/blog/category/"]'
			);

		const existingTags =
			collectUniqueLinks(
				post,
				'.blog-item-tag, ' +
				'a[href*="/films/tag/"], ' +
				'a[href*="/blog/tag/"]'
			);

		if (metaSection) {

			metaSection.innerHTML =
				'';

			metaSection.classList.add(
				'mtf-film-meta'
			);

			renderMetaLine(
				metaSection,
				categories,
				'mtf-film-categories',
				'mtf-category-separator'
			);

			if (existingTags.length) {

				renderMetaLine(
					metaSection,
					existingTags,
					'mtf-film-tags',
					'mtf-tag-separator'
				);

			}

			else {

				loadPostTags(
					postURL
				)
					.then(function (tags) {

						if (!tags.length) {
							return;
						}

						renderMetaLine(
							metaSection,
							tags,
							'mtf-film-tags',
							'mtf-tag-separator'
						);

					});

			}

		}

		post.addEventListener(
			'click',
			function (event) {

				if (
					event.target.closest(
						'a, button, input, textarea, select, iframe, [role="button"]'
					)
				) {
					return;
				}

				const selection =
					window.getSelection();

				if (
					selection &&
					selection
						.toString()
						.trim()
				) {
					return;
				}

				window.location.href =
					postURL;

			}
		);
	}

	window.MTF.filmCards = {
		process:
			process
	};

})();