
/* =========================================================
	 MARK THOMAS FILMS — RETIRED WEDDING FILMS

	 Replaces obsolete video players on specifically listed
	 film pages with their thumbnail and an archive notice.

	 Does not create navigation arrows.
	 ========================================================= */

(function () {
	'use strict';

	window.MTF = window.MTF || {};

	const retiredTitles = [
		'Addison & Austin',
		'Alexandra & Jesus',
		'Aileen & Ryan',
		'Aileen + Ryan',
		'Alexa & Matthew',
		'Ashley & Stephen',
		'Amanda and Bazan',
		'Amanda & Bazan',
		'Amanda & Jordan',
		'Amanda & Scott',
		'Amy & John',
		'Anna & Bradley',
		'Clarissa & Seth',
		'Kayle & Lance',
		'Kelly & Alejandro',
		'Kelly & Jason',
		'Colleen & Brent',
		'Anna & Christopher',
		'Ashley & Neil',
		'Aly & Nathan',
		'Grace & Daniel',
		'Henley & Nathan',
		'Janice & Colin',
		'Jeff & Courtney',
		'Jennifer & Gerardo',
		'Jenna & Colton',
		'Jonahlyn & Joe',
		'Katherine & Jacob',
		'Katie & David',
		'Katie & Owen',
		'Katie & Trevor',
		'Katy & Colby',
		'Kelli & Stephen',
		'Kimberly & Justin',
		'Korey & Katie',
		'Kryzta & Fabio',
		'Lauren & Ryan',
		'Madeline and Greg',
		'Madeline & Greg',
		'Ricky & Emily',
		'Bailey & Landon',
		'Courtney & Jeffrey',
		'Craig & Amanda',
		'Desiree & Richie',
		'Emily & John',
		'Emily & Robert',
		'Erin & John',
		'Eva & Ricardo',
		'Fallon & Carl',
		'Gloria & Gabe',
		'Hillary & Michael',
		'Bethany & Stuart',
		'Brent & Hillary',
		'Brianne & Matthew',
		'Brittany & Jacoby',
		'Calley & Scott',
		'Candace & Adam',
		'Casey & Ashley',
		'Catalina & Thomas',
		'Rosalie & Jesus',
		'Caitlin & Austin',
		'Sara & Austin'
	];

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


	// Exact public route, heading, preserved native original block and approved
	// replacement. These are not title aliases and do not create a player.
	const approvedNativeReplacements = new Map([
		["/films/aly-nathan-geronimo-oaks-wedding-film",["Aly & Nathan","block-yui_3_17_2_1_1788642842094_1672","538801776","1258610114"]],
		["/films/amanda-scott-la-cantera-resort-wedding-film",["Amanda & Scott","block-yui_3_17_2_1_1789142199582_1677","1225465369","1258627006"]],
		["/films/ashley-stephen-the-milestone-new-braunfels-wedding-film",["Ashley & Stephen","block-yui_3_17_2_1_1789307252386_1663","1225390859","1258632993"]],
		["/films/jonahlyn-joe-western-sky-bulverde-wedding-film",["Jonahlyn & Joe","block-yui_3_17_2_1_1789392627802_1670","1226269720","1258635881"]],
		["/films/brianne-matthew-la-cantera-resort-wedding-film",["Brianne & Matthew","block-yui_3_17_2_1_1789318366061_1657","1225807717","1258638279"]],
		["/films/brittany-jacoby-milestone-georgetown-wedding-film",["Brittany & Jacoby","block-yui_3_17_2_1_1789320200895_1657","1225812892","1258639574"]],
		["/films/kelly-jason-nativity-bvm-kosciusko-hall-wedding-film",["Kelly & Jason","block-yui_3_17_2_1_1789429369827_1668","1226303084","1258642549"]]
	]);
	const approvedTitles = new Set([...approvedNativeReplacements.values()].map(row => normalize(row[0])));
	const previouslyReleased = new WeakSet();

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

	function releaseApprovedNative(content, title, expected) {
		const [expectedTitle, oldBlockId, oldVideoId, approvedVideoId] = expected;
		const blocks = [...content.querySelectorAll('.sqs-block-video')];
		const extraPlayers = [...content.querySelectorAll('iframe[src*="vimeo.com"], iframe[src*="youtube.com"], iframe[src*="youtu.be"], video')]
			.filter(player => !player.closest('.sqs-block-video'));
		const approved = blocks.filter(block => approvedVideoId && block.id !== oldBlockId && nativeVideoId(block) === approvedVideoId);
		const originals = blocks.filter(block => oldVideoId && block.id === oldBlockId && nativeVideoId(block) === oldVideoId);
		const firstRelease = blocks.length === 2 && originals.length === 1 && approved.length === 1;
		const repeatRelease = blocks.length === 1 && approved.length === 1 && previouslyReleased.has(approved[0]);
		if (title === expectedTitle && !extraPlayers.length && (firstRelease || repeatRelease)) {
			if (firstRelease) originals[0].remove();
			previouslyReleased.add(approved[0]);
			content.querySelectorAll('.mtf-retired-film, [data-mtf-retired-film]').forEach(notice => notice.remove());
			return;
		}
		// Fail closed for the seven verified routes only. Remove players from the
		// visitor DOM (not the saved Squarespace content), preserving the notice
		// and non-video content. Never expose a stale, duplicate or wrong video.
		const notices = [...content.querySelectorAll('.mtf-retired-film, [data-mtf-retired-film]')];
		const notice = notices[0] || createNotice(title);
		notices.slice(1).forEach(duplicate => duplicate.remove());
		if (!notices.length) {
			if (blocks.length) blocks[0].before(notice);
			else content.prepend(notice);
		}
		blocks.forEach(block => block.remove());
		extraPlayers.forEach(player => (player.closest('.sqs-block') || player).remove());
	}

	function init() {
		if (!isIndividualFilm()) return;

		const title = getFilmTitle();

		const content = document.querySelector(
			'.blog-item-content'
		);

		if (!content) return;
		const path = window.location.pathname.replace(/\/+$/, '');
		const expected = approvedNativeReplacements.get(path);
		if (expected) {
			releaseApprovedNative(content, title, expected);
			return;
		}
		if (approvedTitles.has(normalize(title))) {
			// Same title on any unapproved route remains retired, even if a
			// matching replacement was mistakenly added there.
			releaseApprovedNative(content, title, [null, '', '', '']);
			return;
		}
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
