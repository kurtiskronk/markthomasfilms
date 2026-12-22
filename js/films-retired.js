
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
		'Anne & Ryan',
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
		'Chase & Amy',
		'Chasity & Cody',
		'Eric & Darling',
		'Fallon & Landry',
		'Heidi & Clayton',
		'Holly & Cade',
		'Jason & Camille',
		'Jennifer & Randy',
		'Jessica & Michael',
		'Jessie & James',
		'Latha & Ryan',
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


	// Holly & Cade only: keep the archived notice as a fail-closed fallback.
	// The exact old native block is replaced, never exposed by a list edit.
	const hollyCadePath = '/films/holly-cade-lodge-bridal-veil-falls-wedding-film';
	const vimeoOrigin = 'https://player.vimeo.com';
	const hollyCadeId = '1257452019';

	function isHollyCadeOriginal(title, block) {
		if (window.location.pathname !== hollyCadePath ||
			normalize(title) !== 'holly & cade' ||
			block?.id !== 'block-yui_3_17_2_1_1789352498588_1660') return false;

		const wrapper = block.querySelector('.sqs-video-wrapper[data-provider-name="Vimeo"]');
		if (!wrapper) return false;
		const stored = document.createElement('template');
		stored.innerHTML = wrapper.getAttribute('data-html') || '';
		const source = (stored.content.querySelector('iframe') ||
			wrapper.querySelector('iframe'))?.getAttribute('src');
		if (!source) return false;
		try {
			const url = new URL(source);
			return url.origin === vimeoOrigin && url.pathname === '/video/1226079202';
		} catch (_) {
			return false;
		}
	}

	function stageHollyCadePlayer(oldBlock, notice) {
		const surface = document.createElement('div');
		surface.dataset.mtfHollyCadeRelease = 'pending';
		surface.style.cssText = 'position:relative;width:100%';

		const frame = document.createElement('iframe');
		frame.title = 'Holly & Cade | The Lodge at Bridal Veil Falls Wedding Film';
		frame.src = vimeoOrigin + '/video/' + hollyCadeId +
			'?autoplay=0&playsinline=1&controls=1&dnt=1';
		frame.referrerPolicy = 'strict-origin-when-cross-origin';
		frame.allow = 'fullscreen; picture-in-picture';
		frame.setAttribute('allowfullscreen', '');
		frame.setAttribute('aria-hidden', 'true');
		frame.tabIndex = -1;
		frame.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;border:0;' +
			'opacity:0;pointer-events:none';

		let ready = false;
		let exactVideo = false;
		let hasVideo = false;
		let timeout;
		const send = method => frame.contentWindow?.postMessage({ method }, vimeoOrigin);
		const ping = () => send('ping');

		function clean() {
			window.clearTimeout(timeout);
			window.removeEventListener('message', receive);
			frame.removeEventListener('load', ping);
		}

		function fail() {
			clean();
			if (surface.isConnected) surface.replaceWith(notice);
		}

		function receive(event) {
			if (event.origin !== vimeoOrigin || event.source !== frame.contentWindow) return;
			let msg = event.data;
			if (typeof msg === 'string') {
				try { msg = JSON.parse(msg); } catch (_) { return; }
			}
			if (!msg || typeof msg !== 'object') return;

			if (msg.event === 'error' && ['ready', 'getVideoId', 'getDuration'].includes(msg.data?.method)) {
				fail();
				return;
			}
			if ((msg.event === 'ready' || msg.method === 'ping') && !ready) {
				ready = true;
				send('getVideoId');
				send('getDuration');
			}
			if (!ready) return;
			if (msg.method === 'getVideoId') {
				if (String(msg.value) !== hollyCadeId) { fail(); return; }
				exactVideo = true;
			}
			if (msg.method === 'getDuration') {
				if (!Number.isFinite(msg.value) || msg.value <= 0) { fail(); return; }
				hasVideo = true;
			}
			if (!exactVideo || !hasVideo || !frame.isConnected) return;
			clean();

			// Reveal the same iframe, without detaching/reloading it.
			surface.style.aspectRatio = '426 / 240';
			surface.style.background = '#111';
			surface.dataset.mtfHollyCadeRelease = 'ready';
			frame.style.removeProperty('opacity');
			frame.style.removeProperty('pointer-events');
			frame.removeAttribute('aria-hidden');
			frame.removeAttribute('tabindex');
			notice.remove();
		}

		window.addEventListener('message', receive);
		frame.addEventListener('load', ping, { once: true });
		timeout = window.setTimeout(fail, 15000);
		surface.append(notice, frame);
		oldBlock.replaceWith(surface);
	}

	function init() {
		if (!isIndividualFilm()) return;

		const title = getFilmTitle();
		if (!retired.has(normalize(title))) return;

		const content = document.querySelector(
			'.blog-item-content'
		);

		if (!content) return;

		if (window.location.pathname === hollyCadePath &&
			content.querySelector('[data-mtf-holly-cade-release]')) return;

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

		if (isHollyCadeOriginal(title, videoBlock)) {
			stageHollyCadePlayer(videoBlock, notice);
			return;
		}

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
