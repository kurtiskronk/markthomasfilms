
/* =========================================================
	 MARK THOMAS FILMS — RETIRED WEDDING FILMS

	 Replaces obsolete video players on specifically listed
	 film pages with their thumbnail and an archive notice.

	 Does not create navigation arrows.
	 ========================================================= */

(function () {
	'use strict';

	window.MTF = window.MTF || {};

	const retiredTitles = [];

	function normalize(value) {
		return String(value || '')
			.trim()
			.replace(/\s+/g, ' ')
			.toLowerCase();
	}

	const retired = new Set(
		retiredTitles.map(normalize)
	);

	function isIndividualFilm() {
		const path = window.location.pathname
			.replace(/\/+$/, '');

		return /^\/films\/(?!tag\/|category\/)[^/]+$/i
			.test(path);
	}

	function getFilmTitle() {
		const heading = document.querySelector(
			'.blog-item-top-wrapper h1.entry-title, ' +
			'.blog-item-top-wrapper h1, ' +
			'.blog-item-wrapper h1.entry-title'
		);

		return heading ? heading.textContent.trim() : '';
	}

	function createNotice(title) {
		const notice = document.createElement('div');
		notice.className = 'mtf-retired-film';
		notice.dataset.mtfRetiredFilm = 'true';

		const imageMeta = document.querySelector(
			'meta[property="og:image"]'
		);

		if (imageMeta && imageMeta.content) {
			const imageWrap = document.createElement('div');
			imageWrap.className = 'mtf-retired-film__image';

			const image = document.createElement('img');
			image.src = imageMeta.content;
			image.alt = title + ' wedding film';
			image.loading = 'eager';

			imageWrap.appendChild(image);
			notice.appendChild(imageWrap);
		}

		const message = document.createElement('div');
		message.className = 'mtf-retired-film__message';

		const heading = document.createElement('h2');
		heading.className = 'mtf-retired-film__heading';
		heading.textContent = 'This Film Has Been Retired';

		const copy = document.createElement('p');
		copy.className = 'mtf-retired-film__copy';
		copy.textContent =
			'Some of our older wedding films have been retired ' +
			'from our online archive. We’ve kept this page as ' +
			'part of the Mark Thomas Films story and wedding archive.';

		message.append(heading, copy);
		notice.appendChild(message);

		return notice;
	}

	// Exact legacy duplicate pairs only; the retirement title list stays empty.
	// Preserve native content; suppress only a superseded visitor block when
	// the actual route, heading and both exact verified native IDs agree.
	const supersededNativePlayers = {
	  "/films/aly-nathan-geronimo-oaks-wedding-film": {
	    "title": "Aly & Nathan",
	    "oldBlock": "block-yui_3_17_2_1_1788642842094_1672",
	    "oldId": "538801776",
	    "newBlock": "block-yui_3_17_2_1_1798594167222_2012",
	    "newId": "1258610114"
	  },
	  "/films/amanda-scott-la-cantera-resort-wedding-film": {
	    "title": "Amanda & Scott",
	    "oldBlock": "block-yui_3_17_2_1_1789142199582_1677",
	    "oldId": "1225465369",
	    "newBlock": "block-yui_3_17_2_1_1798594400800_2010",
	    "newId": "1258627006"
	  },
	  "/films/ashley-stephen-the-milestone-new-braunfels-wedding-film": {
	    "title": "Ashley & Stephen",
	    "oldBlock": "block-yui_3_17_2_1_1789307252386_1663",
	    "oldId": "1225390859",
	    "newBlock": "block-yui_3_17_2_1_1798594531966_2010",
	    "newId": "1258632993"
	  },
	  "/films/jonahlyn-joe-western-sky-bulverde-wedding-film": {
	    "title": "Jonahlyn & Joe",
	    "oldBlock": "block-yui_3_17_2_1_1789392627802_1670",
	    "oldId": "1226269720",
	    "newBlock": "block-yui_3_17_2_1_1798594628354_2010",
	    "newId": "1258635881"
	  },
	  "/films/brianne-matthew-la-cantera-resort-wedding-film": {
	    "title": "Brianne & Matthew",
	    "oldBlock": "block-yui_3_17_2_1_1789318366061_1657",
	    "oldId": "1225807717",
	    "newBlock": "block-yui_3_17_2_1_1798594703949_1963",
	    "newId": "1258638279"
	  },
	  "/films/brittany-jacoby-milestone-georgetown-wedding-film": {
	    "title": "Brittany & Jacoby",
	    "oldBlock": "block-yui_3_17_2_1_1789320200895_1657",
	    "oldId": "1225812892",
	    "newBlock": "block-yui_3_17_2_1_1798594772187_1962",
	    "newId": "1258639574"
	  },
	  "/films/kelly-jason-nativity-bvm-kosciusko-hall-wedding-film": {
	    "title": "Kelly & Jason",
	    "oldBlock": "block-yui_3_17_2_1_1789429369827_1668",
	    "oldId": "1226303084",
	    "newBlock": "block-yui_3_17_2_1_1798594849249_1964",
	    "newId": "1258642549"
	  },
	  "/films/caitlin-austin-st-johns-lutheran-san-antonio-wedding-film": {
	    "title": "Caitlin & Austin",
	    "oldBlock": "block-yui_3_17_2_1_1789320913101_1667",
	    "oldId": "1225828858",
	    "newBlock": "block-yui_3_17_2_1_1797954027150_2281",
	    "newId": "1255796363"
	  }
	};

	function vimeoPlayerId(src) {
		try {
			const url = new URL(src);
			if (url.origin !== 'https://player.vimeo.com' || url.username || url.password) return '';
			return (/^\/video\/(\d+)$/).exec(url.pathname)?.[1] || '';
		} catch (_) {
			return '';
		}
	}

	function nativeVideoId(block) {
		if (!block.matches('.sqs-block-video[data-sqsp-block="video"]') || !block.id) return '';
		const wrappers = block.querySelectorAll('.sqs-video-wrapper');
		if (wrappers.length !== 1 || wrappers[0].getAttribute('data-provider-name') !== 'Vimeo') return '';
		// Squarespace's actual lazy native blocks carry an HTML-encoded iframe
		// attribute. getAttribute returns decoded markup; never insert or execute it.
		const wrapper = wrappers[0];
		const tags = (wrapper.getAttribute('data-html') || '').match(/<iframe\b[^>]*>/gi) || [];
		if (tags.length !== 1) return '';
		const srcs = [...tags[0].matchAll(/\s+src\s*=\s*(["'])(.*?)\1/gi)];
		if (srcs.length !== 1) return '';
		const id = vimeoPlayerId(srcs[0][2]);
		const iframes = block.querySelectorAll('iframe');
		if (!id || iframes.length > 1 || [...iframes].some(frame => vimeoPlayerId(frame.getAttribute('src')) !== id)) return '';
		return id;
	}

	function removeSupersededNative(content, title) {
		const route = window.location.pathname.replace(/[/]+$/, '');
		const expected = supersededNativePlayers[route];
		if (!expected || title !== expected.title) return;
		const blocks = [...content.querySelectorAll('.sqs-block-video')];
		if (blocks.length !== 2) return;
		const oldBlock = blocks.find(block => block.id === expected.oldBlock);
		const replacement = blocks.find(block => block.id === expected.newBlock);
		if (oldBlock && replacement && nativeVideoId(oldBlock) === expected.oldId &&
			nativeVideoId(replacement) === expected.newId) oldBlock.remove();
	}

	function init() {
		if (!isIndividualFilm()) return;

		const title = getFilmTitle();
		const content = document.querySelector(
			'.blog-item-content'
		);

		if (!content) return;
		removeSupersededNative(content, title);
		if (!retired.has(normalize(title))) return;

		// Do not duplicate an existing retired-film notice.
		if (
			content.querySelector(
				'.mtf-retired-film, [data-mtf-retired-film]'
			)
		) {
			return;
		}

		// Prefer replacing the entire native Squarespace
		// video block, including its player and wrapper.
		const videoBlock =
			content.querySelector('.sqs-block-video') ||
			content.querySelector(
				'iframe[src*="vimeo.com"]'
			)?.closest('.sqs-block') ||
			content.querySelector(
				'iframe[src*="youtube.com"]'
			)?.closest('.sqs-block') ||
			content.querySelector('video')?.closest('.sqs-block');

		const notice = createNotice(title);

		if (videoBlock) {
			videoBlock.replaceWith(notice);
		} else {
			// Preserve any other unique content on the page.
			content.prepend(notice);
		}
	}

	window.MTF.filmsRetired = {
		init: init
	};

	if (document.readyState === 'loading') {
		document.addEventListener(
			'DOMContentLoaded',
			init,
			{ once: true }
		);
	} else {
		init();
	}

})();
