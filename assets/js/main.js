/*
	Astral by HTML5 UP
	html5up.net | @ajlkn
	Free for personal and commercial use under the CCA 3.0 license (html5up.net/license)
*/

(function($) {

	var $window = $(window),
		$body = $('body'),
		$wrapper = $('#wrapper'),
		$main = $('#main'),
		$panels = $main.children('.panel'),
		$nav = $('#nav'), $nav_links = $nav.children('a');

	// Play initial animations on page load (make immediate).
		$window.on('load', function() {
			$body.removeClass('is-preload');
		});

	// Nav.
		var search = $nav.find('.search-trigger')[0];
		if (search) {
			var mobile = window.matchMedia('(max-width: 980px)');
			var narrow = window.matchMedia('(max-width: 359px)');
			var rail = $nav[0];
			$nav.wrap('<div class="subject-nav"></div>');
			var previous = $('<button type="button" aria-label="Matières précédentes">‹</button>').insertBefore($nav);
			var next = $('<button type="button" aria-label="Matières suivantes">›</button>').insertAfter($nav);
			function updateArrows() {
				previous.prop('disabled', rail.scrollLeft <= 1);
				next.prop('disabled', rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1);
			}
			previous.add(next).on('click', function() {
				rail.scrollLeft += this === next[0] ? rail.clientWidth : -rail.clientWidth;
			});
			$nav.on('scroll', updateArrows);
			new ResizeObserver(updateArrows).observe(rail);
			function positionSearch() {
				rail.insertBefore(search, mobile.matches || $body.hasClass('reading') ? $nav_links[narrow.matches ? 1 : 2] : null);
				activateLink($nav_links.filter('.active'));
			}
			positionSearch();
			mobile.addEventListener('change', positionSearch);
			narrow.addEventListener('change', positionSearch);
		}

		function activateLink($link) {
			var oldLink = $nav.find('.active')[0];
			var offset = oldLink && $link.length ? oldLink.offsetLeft - $link[0].offsetLeft : 0;
			$nav_links.removeClass('active').removeAttr('aria-current');
			$link.addClass('active').attr('aria-current', 'page');
			if (offset && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
				$link[0].animate([{ transform: 'translateX(' + offset + 'px)' }, { transform: 'translateX(0)' }],
					{ pseudoElement: '::after', duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
			}
			if (!$link.length || $nav[0].scrollWidth <= $nav[0].clientWidth) return;
			var link = $link[0].getBoundingClientRect();
			var nav = $nav[0].getBoundingClientRect();
			$nav[0].scrollLeft += Math.min(0, link.left - nav.left) + Math.max(0, link.right - nav.right);
		}

		$nav_links
			.on('click', function(event) {

				var $link = $(this);
				var href = $link.attr('href');

				// Ignore triggers that handle their own interactions (eg. search modal).
					if ($link.is('[data-search-target]') || !href || href === '#')
						return;

				// Not a panel link? Bail.
					if (href.charAt(0) != '#'
					||	$panels.filter(href).length == 0)
						return;

				// Prevent default.
					event.preventDefault();
					event.stopPropagation();

				// Change panels.
					if (window.location.hash != href)
						window.location.hash = href;

			});

	// Panels.

		// Initialize.
			(function() {

				var $panel, $link;

				// Get panel, link.
					if (window.location.hash) {

				 		$panel = $panels.filter(window.location.hash);
						$link = $nav_links.filter('[href="' + window.location.hash + '"]');

					}

				// No panel/link? Default to first.
					if (!$panel
					||	$panel.length == 0) {

						$panel = $panels.first();
						$link = $nav_links.first();

					}

				// Deactivate all panels except this one.
					$panels.not($panel)
						.addClass('inactive')
						.hide();

				// Activate link.
					activateLink($link);

				// Reset scroll.
					$window.scrollTop(0);

			})();

		// Hashchange event.
			$window.on('hashchange', function(event) {

				var $panel, $link;

				// Get panel, link.
					if (window.location.hash) {

				 		$panel = $panels.filter(window.location.hash);
						$link = $nav_links.filter('[href="' + window.location.hash + '"]');

						// No target panel? Bail.
							if ($panel.length == 0)
								return;

					}

				// No panel/link? Default to first.
					else {

						$panel = $panels.first();
						$link = $nav_links.first();

					}

				// Deactivate all panels.
					$panels.addClass('inactive');

				// Activate target link.
					activateLink($link);

					$panels.hide();
					$panel.removeClass('inactive').show();
					$main.scrollTop(0);
					$window.scrollTop(0);
					$window.triggerHandler('--refresh');
			});

	// IE: Fixes.
		if (browser.name == 'ie') {

			// Fix min-height/flexbox.
				$window.on('--refresh', function() {

					$wrapper.css('height', 'auto');

					window.setTimeout(function() {

						var h = $wrapper.height(),
							wh = $window.height();

						if (h < wh)
							$wrapper.css('height', '100vh');

					}, 0);

				});

				$window.on('resize load', function() {
					$window.triggerHandler('--refresh');
				});

			// Fix intro pic.
				$('.panel.intro').each(function() {

					var $pic = $(this).children('.pic'),
						$img = $pic.children('img');

					$pic
						.css('background-image', 'url(' + $img.attr('src') + ')')
						.css('background-size', 'cover')
						.css('background-position', 'center');

					$img
						.css('visibility', 'hidden');

				});

		}


	// Keep the link lists usable even before JavaScript runs.
		$panels.find('label.fa-folder + .resource-list').each(function() {
			var label = this.previousElementSibling;
			var folder = document.createElement('details');
			folder.className = 'course-folder';
			folder.open = true;
			var summary = document.createElement('summary');
			summary.className = 'fa-folder';
			summary.textContent = label.textContent.trim();
			label.replaceWith(folder);
			folder.append(summary, this);
		});

		$panels.find('details > .resource-list').each(function() {
			var folder = this.parentElement;
			var summary = folder.querySelector('summary');
			var section = $(folder).parent().prevAll('h3').first().text().trim();
			if (section) folder.dataset.section = section;
			var key = 'archiveprepa.cours.' + location.pathname + '#' + this.closest('.panel').id + ':' + summary.textContent.trim() + (section ? ' · ' + section : '');
			var defaultOpen = folder.open;
			try {
				var saved = localStorage.getItem(key);
				if (saved !== null) folder.open = saved === 'open';
			} catch (err) { /* Storage can be disabled. */ }

			this.addEventListener('click', function(event) {
				if (event.target === this) summary.click();
			});
			folder.addEventListener('toggle', function() {
				try {
					if (folder.open === defaultOpen) localStorage.removeItem(key);
					else localStorage.setItem(key, folder.open ? 'open' : 'closed');
				} catch (err) { /* Native disclosure still works without storage. */ }
			});
		});

	// Page search modal.
		(function() {

			var $searchContainers = $('.page-search');

			var focusableSelector = 'a[href], area[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1")]';
			var canUseNormalize = (typeof ''.normalize === 'function');

			function normalizeTerm(str) {
				var result = (str || '').toLowerCase();

				if (canUseNormalize)
					result = result.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

				return result;
			}

		function escapeHtml(str) {
			return (str || '').replace(/[&<>"']/g, function(match) {
				switch (match) {
					case '&':
						return '&amp;';
						case '<':
							return '&lt;';
						case '>':
							return '&gt;';
						case '"':
							return '&quot;';
						default:
							return '&#39;';
					}
				});
			}

		var recentHistory = (function() {
			var storagePrefix = 'archiveprepa.history.';
			var historyLimit = 12;
			var memoryEntries = [];
			var slug = (function() {
				try {
					var path = window.location && window.location.pathname ? window.location.pathname : '';
					var match = path.match(/([\w-]+?)(?:\.html)?$/i);

					if (match && match[1])
						return match[1].toLowerCase();
				}
				catch (err) {
					// Ignore failures and fall back to default slug.
				}

				return 'index';
			})();
			var storageKey = storagePrefix + slug;
			var storageSupported = (function() {
				try {
					if (!('localStorage' in window))
						return false;

					var testKey = storagePrefix + 'support';
					window.localStorage.setItem(testKey, '1');
					window.localStorage.removeItem(testKey);

					return true;
				}
				catch (err) {
					return false;
				}
			})();

			function sanitizeHref(href) {
				if (!href)
					return '';

				if ($ && $.trim)
					return $.trim(href);

				return (href + '').trim();
			}

			function isTrackableHref(href) {
				if (!href)
					return false;

				var lower = href.toLowerCase();

				return lower !== '#' && lower.indexOf('javascript:') !== 0;
			}

			function cloneEntries(entries) {
				return entries.slice(0);
			}

			function loadEntries() {
				if (storageSupported) {
					try {
						var raw = window.localStorage.getItem(storageKey);

						if (!raw)
							return [];

						var parsed = JSON.parse(raw);

						if (Array.isArray(parsed))
							return parsed.filter(function(entry) {
								return entry && entry.href;
							});
					}
					catch (err) {
						storageSupported = false;
					}
				}

				return cloneEntries(memoryEntries);
			}

			function saveEntries(entries) {
				if (storageSupported) {
					try {
						window.localStorage.setItem(storageKey, JSON.stringify(entries));
						return;
					}
					catch (err) {
						storageSupported = false;
					}
				}

				memoryEntries = cloneEntries(entries);
			}

			function formatAbsoluteDate(timestamp) {
				if (!timestamp)
					return '';

				try {
					return new Date(timestamp).toLocaleString('fr-FR', {
						dateStyle: 'medium',
						timeStyle: 'short'
					});
				}
				catch (err) {
					return '';
				}
			}

			function escapeAttribute(str) {
				return (str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
			}

			function formatDayKey(timestamp) {
				if (!timestamp)
					return '';

				var date = new Date(timestamp);
				var y = date.getFullYear();
				var m = ('0' + (date.getMonth() + 1)).slice(-2);
				var d = ('0' + date.getDate()).slice(-2);

				return y + '-' + m + '-' + d;
			}

			function formatDayLabel(timestamp) {
				if (!timestamp)
					return '';

				var target = new Date(timestamp);
				var today = new Date();
				today.setHours(0, 0, 0, 0);

				var diffDays = Math.floor((today.getTime() - target.setHours(0, 0, 0, 0)) / 86400000);
				var options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
				var label = new Date(timestamp).toLocaleDateString('fr-FR', options);

				if (diffDays === 0)
					return "Aujourd'hui - " + label;

				if (diffDays === 1)
					return 'Hier - ' + label;

				return label.charAt(0).toUpperCase() + label.slice(1);
			}

			function formatTimeLabel(timestamp) {
				if (!timestamp)
					return '';

				try {
					return new Date(timestamp).toLocaleTimeString('fr-FR', {
						hour: '2-digit',
						minute: '2-digit'
					});
				}
				catch (err) {
					return '';
				}
			}

			function ensureContainer() {
				if (slug === 'index')
					return $();

				var $home = $('#home.panel');

				if (!$home.length)
					$home = $('.panel.intro').first();

				if (!$home.length)
					return $();

				var containerId = 'recent-history-' + slug;
				var $container = $home.find('#' + containerId);

				if ($container.length)
					return $container;

				var containerHtml = '' +
					'<section class="panel-history" id="' + containerId + '" role="region" aria-label="Consultés récemment" data-history-container>' +
						'<div class="panel-history__header">' +
							'<h3 class="panel-history__title">Consultés récemment</h3>' +
						'</div>' +
						'<div class="panel-history__selection" data-history-selection hidden aria-hidden="true">' +
							'<button type="button" class="panel-history__selection-cancel" data-history-cancel aria-label="Annuler la sélection"></button>' +
							'<span class="panel-history__selection-label">Sélectionnés&nbsp;<span class="panel-history__selection-count" data-history-selection-count>0</span></span>' +
							'<div class="panel-history__selection-actions">' +
								'<button type="button" class="panel-history__select-open" data-history-open>Ouvrir</button>' +
								'<button type="button" class="panel-history__select-delete" data-history-delete>Supprimer</button>' +
							'</div>' +
						'</div>' +
						'<ul class="panel-history__list" data-history-list aria-live="polite"></ul>' +
						'<p class="panel-history__empty" data-history-empty>Aucun document consulté pour le moment.</p>' +
					'</section>';
				$container = $(containerHtml);

				var $header = $home.find('> header').first();

				if ($header.length)
					$header.append($container);
				else
					$home.prepend($container);

				// Selection actions will be delegated later once selection logic is initialized.

				return $container;
			}

			function buildEntryRow(entry) {
				var label = escapeHtml(entry.label || entry.href || '');
				var contextText = entry.context ? escapeHtml(entry.context) : '';
				var timeLabel = formatTimeLabel(entry.viewedAt);
				var absoluteTime = entry.viewedAt ? formatAbsoluteDate(entry.viewedAt) : '';
				var hrefAttr = 'href="' + escapeAttribute(entry.href) + '"';
				var targetAttr = entry.target ? ' target="' + escapeAttribute(entry.target) + '"' : '';
				var relValue = entry.rel;

				if (!relValue && entry.target === '_blank')
					relValue = 'noopener noreferrer';

				var relAttr = relValue ? ' rel="' + escapeAttribute(relValue) + '"' : '';
				var linkTitle = absoluteTime ? ' title="' + escapeAttribute(entry.label + ' - ' + absoluteTime) + '"' : '';
				var metaHtml = contextText ? '<small class="panel-history__meta">' + contextText + '</small>' : '';
				var timeTitle = absoluteTime ? ' title="' + escapeAttribute(absoluteTime) + '"' : '';
				var timeHtml = timeLabel ? '<span class="panel-history__time"' + timeTitle + '>' + escapeHtml(timeLabel) + '</span>' : '<span class="panel-history__time"></span>';

				return '' +
					'<li class="panel-history__row" data-history-item data-href="' + escapeAttribute(entry.href) + '" role="option" aria-selected="false">' +
						'<label class="panel-history__select" aria-label="Sélectionner">' +
							'<input type="checkbox" class="panel-history__checkbox" data-history-select aria-checked="false" />' +
							'<span class="panel-history__check" aria-hidden="true"></span>' +
						'</label>' +
						timeHtml +
						'<span class="panel-history__entry">' +
							'<a class="panel-history__link" ' + hrefAttr + targetAttr + relAttr + linkTitle + '>' + label + '</a>' +
							metaHtml +
						'</span>' +
					'</li>';
			}

			function renderHistory() {
				var $container = ensureContainer();

				if (!$container.length)
					return;

				var entries = loadEntries();
				var $list = $container.find('[data-history-list]');
				var $empty = $container.find('[data-history-empty]');

				if (!$list.length || !$empty.length)
					return;

				$list.empty();

				if (!entries.length) {
					$list.attr('hidden', 'hidden');
					$empty.removeAttr('hidden');

					return;
				}

				var limitedEntries = entries.slice(0, historyLimit);
				var groups = [];
				var grouped = {};

				for (var i = 0; i < limitedEntries.length; i++) {
					var entry = limitedEntries[i];
					var key = formatDayKey(entry.viewedAt);
					var group = grouped[key];

					if (!group) {
						group = {
							label: formatDayLabel(entry.viewedAt),
							entries: []
						};
						grouped[key] = group;
						groups.push(group);
					}

					group.entries.push(entry);
				}

				var html = '';

				groups.forEach(function(group) {
					html += '<li class="panel-history__group">' +
						'<div class="panel-history__day">' + escapeHtml(group.label || '') + '</div>' +
						'<ul class="panel-history__rows">';

					for (var j = 0; j < group.entries.length; j++)
						html += buildEntryRow(group.entries[j]);

					html += '</ul></li>';
				});

				$list.html(html);
				$list.removeAttr('hidden');
				$empty.attr('hidden', 'hidden');

				initializeSelection($container);
			}
			function initializeSelection($container) {
				var $selectionBar = $container.find('[data-history-selection]');
				var $count = $container.find('[data-history-selection-count]');
				var rowSelectedClass = 'is-selected';
				var selectedSet = Object.create(null);
				var selectedCount = 0;
				var $body = $('body');

				function ensureDecoratedCheckboxes() {
					$container.find('[data-history-select]').each(function() {
						var $checkbox = $(this);
						var $label = $checkbox.closest('.panel-history__select');

						if (!$label.length)
							return;

						if (!$label.find('.panel-history__check').length)
							$('<span class="panel-history__check" aria-hidden="true"></span>').insertAfter($checkbox);
					});
				}

				function getKeyFromItem($item) {
					return ($item && $item.attr('data-href')) || '';
				}

				function applySelectionState($item, isSelected) {
					if (!$item || !$item.length)
						return;

					$item.toggleClass(rowSelectedClass, isSelected);
					$item.attr('aria-selected', isSelected ? 'true' : 'false');

					var $checkbox = $item.find('[data-history-select]').first();

					if ($checkbox.length) {
						$checkbox.prop('checked', isSelected);
						$checkbox.attr('aria-checked', isSelected ? 'true' : 'false');
						$checkbox.closest('.panel-history__select').toggleClass('is-checked', isSelected);
					}
				}

				function updateSelectionSummary() {
					if (selectedCount < 0)
						selectedCount = 0;

					$count.text(selectedCount);

					if (selectedCount > 0) {
						$selectionBar.removeAttr('hidden').addClass('is-active').attr('aria-hidden', 'false');
						$body.addClass('history-selection-active');
					} else {
						$count.text('0');
						$selectionBar.attr('hidden', 'hidden').removeClass('is-active').attr('aria-hidden', 'true');
						$body.removeClass('history-selection-active');
					}
				}

				function primeSelectionFromCheckboxes() {
					selectedSet = Object.create(null);
					selectedCount = 0;

					$container.find('[data-history-item]').each(function() {
						var $item = $(this);
						var key = getKeyFromItem($item);

						if (!key)
							return;

						var $checkbox = $item.find('[data-history-select]').first();
						var isSelected = $checkbox.length ? $checkbox.is(':checked') : false;

						if (isSelected) {
							selectedSet[key] = true;
							selectedCount++;
						}

						applySelectionState($item, isSelected);
					});

					updateSelectionSummary();
				}

				$container.off('change.pagehistoryselect').on('change.pagehistoryselect', '[data-history-select]', function() {
					var $cb = $(this);
					var $item = $cb.closest('[data-history-item]');
					var key = getKeyFromItem($item);

					if (!key)
						return;

					var isChecked = $cb.is(':checked');
					var alreadySelected = !!selectedSet[key];

					if (isChecked && !alreadySelected) {
						selectedSet[key] = true;
						selectedCount++;
					}
					else if (!isChecked && alreadySelected) {
						delete selectedSet[key];
						selectedCount = Math.max(0, selectedCount - 1);
					}

					applySelectionState($item, isChecked);
					updateSelectionSummary();
				});

				$container.off('click.pagehistoryrow').on('click.pagehistoryrow', '[data-history-item]', function(event) {
					var $target = $(event.target);

					if ($target.closest('a, button, [data-history-select], label, input').length)
						return;

					var $item = $(this);
					var $cb = $item.find('[data-history-select]').first();

					if (!$cb.length)
						return;

					var newState = !$cb.is(':checked');
					$cb.prop('checked', newState).trigger('change');
				});

				ensureDecoratedCheckboxes();
				primeSelectionFromCheckboxes();
				$container.off('click.pagehistoryopen').on('click.pagehistoryopen', '[data-history-open]', function(event) {
					event.preventDefault();
					var urls = Object.keys(selectedSet).filter(function(k) { return !!selectedSet[k]; });

					if (!urls.length)
						return;

					// Open each in a new tab/window. Try window.open first, fall back to anchor clicks if blocked.
					urls.forEach(function(u) {
						var success = false;

						var opened = null;

						try {
							opened = window.open('about:blank', '_blank');

							if (opened) {
								try { opened.opener = null; } catch (noop) {}
								success = true;

								try {
									opened.location = u;
								}
								catch (errSet) {
									success = false;
								}
							}
						}
						catch (err) {
							opened = null;
						}

						if (success) {
							return;
						}

						var link = document.createElement('a');
						link.href = u;
						link.target = '_blank';
						link.rel = 'noopener noreferrer';
						link.style.position = 'absolute';
						link.style.width = '1px';
						link.style.height = '1px';
						link.style.overflow = 'hidden';
						link.style.clip = 'rect(0 0 0 0)';
						document.body.appendChild(link);

						link.dispatchEvent(new MouseEvent('click', {
							view: window,
							bubbles: true,
							cancelable: true
						}));
						success = true;

						requestAnimationFrame(function() {
							if (link && link.parentNode)
								link.parentNode.removeChild(link);
						});
					});
				});

				$container.off('click.pagehistorydelete').on('click.pagehistorydelete', '[data-history-delete]', function(event) {
					event.preventDefault();
					var urls = Object.keys(selectedSet).filter(function(k) { return !!selectedSet[k]; });

					if (!urls.length)
						return;

					var entries = loadEntries();
					var filtered = entries.filter(function(entry) {
						return entry && urls.indexOf(entry.href) === -1;
					});

					saveEntries(filtered);
					selectedSet = Object.create(null);
					selectedCount = 0;
					renderHistory();
				});

				$container.off('click.pagehistorycancel').on('click.pagehistorycancel', '[data-history-cancel]', function(event) {
					event.preventDefault();

					$container.find('[data-history-item]').each(function() {
						applySelectionState($(this), false);
					});

					selectedSet = Object.create(null);
					selectedCount = 0;
					updateSelectionSummary();
				});

				updateSelectionSummary();
			}

			function clearHistory() {
				saveEntries([]);
				renderHistory();
			}

			function truncateContent(str, maxLength) {
				if (!str)
					return '';

				if (str.length <= maxLength)
					return str;

				return str.substr(0, maxLength - 1) + '…';
			}

			function addEntry(entry) {
				if (!entry || !entry.href)
					return;

				var href = sanitizeHref(entry.href);

				if (!isTrackableHref(href))
					return;

				entry.href = href;
				entry.viewedAt = Date.now();
				entry.label = truncateContent(entry.label || entry.href, 180);
				entry.context = truncateContent(entry.context || '', 220);

				var entries = loadEntries();
				var filtered = entries.filter(function(existing) {
					return existing && existing.href !== href;
				});

				filtered.unshift(entry);

				if (filtered.length > historyLimit)
					filtered.length = historyLimit;

				saveEntries(filtered);
				renderHistory();
			}

			function entryFromLink($link) {
				if (!$link || !$link.length)
					return null;

				var href = sanitizeHref($link.attr('href'));

				if (!isTrackableHref(href))
					return null;

				var fromHistory = $link.closest('[data-history-container]').length > 0;
				var persisted = null;

				if (fromHistory) {
					var stored = loadEntries();

					for (var i = 0; i < stored.length; i++) {
						if (stored[i] && stored[i].href === href) {
							persisted = stored[i];
							break;
						}
					}
				}

				var text = persisted ? persisted.label : ($ && $.trim ? $.trim($link.text()) : ($link.text() || ''));
				var contextInfo = persisted ? null : buildContextInfo($link);
				var context = persisted ? (persisted.context || '') : contextInfo.displayContext;
				var target = persisted ? (persisted.target || '') : ($link.attr('target') || '');
				var rel = persisted ? (persisted.rel || '') : ($link.attr('rel') || '');
				var panelId = persisted ? (persisted.panelId || null) : (contextInfo.panelId || null);

				return {
					href: href,
					label: text || context || href,
					context: context,
					panelId: panelId,
					target: target,
					rel: rel
				};
			}

			function addFromLink($link) {
				var entry = entryFromLink($link);

				if (!entry)
					return;

				addEntry(entry);
			}

			return {
				render: renderHistory,
				addFromLink: addFromLink,
				clear: clearHistory,
				isActive: function() {
					return true;
				}
			};
		})();

		if (recentHistory && recentHistory.render)
			recentHistory.render();

		if (recentHistory && recentHistory.addFromLink && $main.length) {
			$main.on('click.pagehistory', 'a[href]', function() {
				var $link = $(this);

				if ($link.closest('.page-search').length)
					return;

				recentHistory.addFromLink($link);
			});
		}

		if ($searchContainers.length === 0)
			return;

		// Reuse the subject list so disclosure state and search survive reader switches.
		var reader, handle, pin, workspace, panePicker, closeReader, origin, hoverTimer;
		var filePattern = /^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/;
		var warmTimer, viewerWarmed = false;
		function warmReader(id) {
			clearTimeout(warmTimer);
			var connection = navigator.connection;
			if (!window.readerFiles?.[id] || connection?.saveData || /2g|3g/.test(connection?.effectiveType)) return;
			warmTimer = setTimeout(function() {
				if (document.hidden) return;
				if (window.readerPreviews[id]) new Image().src = window.readerPreviews[id];
				if (viewerWarmed || document.querySelector('iframe[data-pdf][srcdoc]')) return;
				viewerWarmed = true;
				// Warm shared code only. Hovering never downloads a PDF.
				['pdf.min.mjs', 'pdf_viewer.mjs', 'pdf_viewer.css'].forEach(function(file) {
					fetch('/pdfjs/' + file, { priority: 'low' }).then(function(r) { return r.blob(); }).catch(function() {});
				});
			}, 160);
		}
		$main.on('mouseenter focusin', 'a[href]', function() {
			warmReader((this.href.match(filePattern) || [])[1]);
		}).on('mouseleave focusout', 'a[href]', function() { clearTimeout(warmTimer); });

		function expandShelf(open, pinned) {
			clearTimeout(hoverTimer);
			if (open) $body.addClass('shelf-used');
			$body.toggleClass('shelf-open', open).toggleClass('shelf-pinned', !!pinned);
			var label = mobile.matches ? 'Matières et documents' : pinned ? 'Masquer la barre latérale' : 'Épingler la barre latérale';
			pin.attr({ title: label, 'aria-label': label, 'aria-expanded': String(open), 'aria-pressed': String(mobile.matches ? open : !!pinned) });
			handle.attr('aria-expanded', String(open));
			$wrapper.prop('inert', !open);
			if (open) activateLink($nav_links.filter('.active'));
			else (mobile.matches ? pin : handle).trigger('focus');
		}

		function addPane() {
			return $('<div class="reader-pane"><div class="pane-bar"><button type="button" class="pane-title"></button><button type="button" class="pane-close">×</button></div><div class="pane-content"></div></div>').appendTo(workspace);
		}

		function syncPaneMarkers() {
			panePicker.prop('hidden', !workspace.hasClass('split'));
			$main.find('.reading-current, [data-pane]').removeClass('reading-current').removeAttr('aria-current data-pane');
			workspace.find('.reader-pane').each(function() {
				var pane = $(this), file = pane.data('file');
				var number = pane.is(':first-child') !== workspace.hasClass('reversed') ? '1' : '2';
				panePicker.find('button').eq(number - 1).attr('aria-pressed', String(pane.hasClass('selected')));
				pane.find('.pane-title').attr({ 'data-number': number, 'aria-label': 'Volet ' + number + ' : ' + file.title });
				pane.find('.pane-close').attr('aria-label', 'Fermer le volet ' + number + ' : ' + file.title);
				if (!file.link) return;
				var row = $(file.link);
				if (workspace.hasClass('split')) row.attr('data-pane', row.is('[data-pane]') ? 'both' : number);
				if (pane.hasClass('selected')) row.addClass('reading-current').attr('aria-current', 'true');
			});
		}

		function selectPane(pane) {
			if (workspace.hasClass('split') && $body.hasClass('shelf-open')) clearTimeout(hoverTimer);
			var file = pane.data('file');
			origin = file.link;
			workspace.find('.reader-pane').removeClass('selected').find('.pane-title').attr('aria-pressed', 'false');
			pane.addClass('selected').find('.pane-title').text(file.title).attr('aria-pressed', 'true');
			reader.find('strong').text(workspace.hasClass('split') ? 'Vue partagée' : file.title);
			syncPaneMarkers();
			var documents = $(origin).closest('.resource-list').find('a[href]').filter(function() { return filePattern.test(this.href); });
			var position = documents.index(origin);
			reader.find('.reader-step').each(function(index) {
				this.hidden = documents.length < 2 || position < 0;
				this.documentLink = documents[position + (index ? 1 : -1)];
				this.disabled = !this.documentLink;
			});
		}

		function makeReader() {
			$searchContainers.appendTo($body);
			reader = $('<section class="reader" aria-label="Lecture"><header><button type="button" aria-label="Quitter la lecture">‹</button><strong></strong></header><div class="reader-pages"></div></section>').appendTo($body);
			workspace = reader.find('.reader-pages');
			panePicker = $('<div class="pane-picker" role="group" aria-label="Ouvrir dans le volet" hidden>Ouvrir dans le volet <button type="button" aria-label="Volet 1">1</button><button type="button" aria-label="Volet 2">2</button></div>').insertBefore($main);
			panePicker.on('click', 'button', function() {
				selectPane(workspace.find('.pane-title[data-number="' + this.textContent + '"]').closest('.reader-pane'));
			});
			closeReader = reader.find('button').addClass('reader-back');
			var split = $('<button type="button" class="reader-split" title="Partager la vue" aria-label="Partager la vue"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="4" width="8" height="16" rx="2"/><rect x="14" y="4" width="8" height="16" rx="2"/></svg></button>').appendTo(reader.find('header'));
			var swap = $('<button hidden type="button" class="reader-swap" title="Permuter les volets" aria-label="Permuter les volets"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M4 8h16l-4-4M20 16H4l4 4"/></svg></button>').insertAfter(split);
			swap.on('click', function() {
				var container = workspace[0];
				// Ordinary DOM insertion reloads embedded PDFs. Keep the frames alive on older browsers too.
				if (container.moveBefore) {
					container.moveBefore(container.lastElementChild, container.firstElementChild);
					container.moveBefore(container.lastElementChild, container.children[1]);
				} else workspace.toggleClass('reversed');
				syncPaneMarkers();
			});
			var stacked = window.matchMedia('(max-width: 700px)');
			function resizePane(percent) {
				var ratio = Math.max(32, Math.min(68, Math.round(percent)));
				if (Math.abs(ratio - 50) <= 2) ratio = 50;
				workspace.css('--share', ratio + '%').find('.pane-divider').attr({ 'aria-valuenow': ratio, 'aria-orientation': stacked.matches ? 'horizontal' : 'vertical' });
			}
			stacked.addEventListener('change', function() { resizePane(50); });
			split.on('click', function() {
				var file = workspace.find('.reader-pane').data('file');
				split.prop('hidden', true);
				swap.prop('hidden', false);
				workspace.addClass('split');
				$('<div class="pane-divider" tabindex="0" role="separator" aria-label="Redimensionner les volets" aria-valuemin="32" aria-valuemax="68"></div>').appendTo(workspace);
				resizePane(50);
				var other = addPane();
				readFile(file.id, file.title, file.link, null, other);
				other.find('.pane-title').trigger('focus');
			});
			workspace.on('pointerdown', '.pane-divider', function(e) {
				this.setPointerCapture(e.originalEvent.pointerId);
			}).on('pointermove', '.pane-divider', function(e) {
				if (!this.hasPointerCapture(e.originalEvent.pointerId)) return;
				var box = workspace[0].getBoundingClientRect();
				resizePane(100 * (stacked.matches ? (e.clientY - box.top) / box.height : (e.clientX - box.left) / box.width));
			}).on('dblclick keydown', '.pane-divider', function(e) {
				var delta = { ArrowLeft: -5, ArrowUp: -5, ArrowRight: 5, ArrowDown: 5 }[e.key];
				if (e.type === 'keydown' && !delta && e.key !== 'Enter') return;
				e.preventDefault();
				resizePane(delta ? Number(this.getAttribute('aria-valuenow')) + delta : 50);
			}).on('click', '.pane-title, .drive-format', function() {
				selectPane($(this).closest('.reader-pane'));
			}).on('click', '.pane-close', function() {
				$(this).closest('.reader-pane').remove();
				workspace.removeClass('split reversed').find('.pane-divider').remove();
				swap.prop('hidden', true);
				selectPane(workspace.find('.reader-pane'));
				split.prop('hidden', false).trigger('focus');
			});
			function activateFrame(frame) {
				var pane = $(frame).closest('.reader-pane:not(.selected)');
				if (workspace.hasClass('split') && pane.length) selectPane(pane);
			}
			workspace.on('readeractivate', 'iframe:not([inert])', function() { activateFrame(this); });
			$window.on('blur', function() { activateFrame(document.activeElement); });
			['Document précédent', 'Document suivant'].forEach(function(label, index) {
				$('<button type="button" class="reader-step"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>')
					.attr({ 'aria-label': label, title: label }).appendTo(reader.find('header'))
					.on('click', function() {
						var target = this.documentLink;
						if (!target) return;
						target.click();
						if ($body.hasClass('shelf-pinned')) target.scrollIntoView({block:'nearest'});
						if (this.disabled) reader.find('.reader-step:enabled').trigger('focus');
					});
			});
			pin = $('<button class="reader-pin" type="button" aria-controls="wrapper"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M9 4v16"/></svg></button>').insertBefore($wrapper);
			pin.on('click', function(e) {
				var open = !$body.hasClass(mobile.matches ? 'shelf-open' : 'shelf-pinned');
				expandShelf(open, open && !mobile.matches);
				if (open && !e.detail) $nav.find('.active').trigger('focus');
			});
			function placePin() {
				if (mobile.matches) pin.insertAfter(closeReader);
				else pin.insertBefore(previous);
			}
			placePin();
			mobile.addEventListener('change', function() {
				placePin();
				if ($body.hasClass('reading')) expandShelf(false);
			});
			handle = $('<button class="reader-handle" type="button" aria-label="Matières et documents" aria-controls="wrapper"><i aria-hidden="true"></i></button>').insertBefore($wrapper);
			handle.on('pointerenter', function(e) {
				clearTimeout(hoverTimer);
				if (!mobile.matches && e.originalEvent.pointerType === 'mouse' && !$body.hasClass('shelf-open')) {
					hoverTimer = setTimeout(function() { expandShelf(true); }, 180);
				}
			}).on('click', function(e) {
				var open = !$body.hasClass('shelf-open');
				expandShelf(open);
				if (open && !e.detail) $nav.find('.active').trigger('focus');
			});
			$wrapper.on('pointerenter', function() {
				clearTimeout(hoverTimer);
			});
			$wrapper.add(handle).on('pointerleave', function(e) {
				clearTimeout(hoverTimer);
				if (!mobile.matches && e.originalEvent.pointerType === 'mouse' && $body.is('.shelf-open:not(.shelf-pinned)')) {
					hoverTimer = setTimeout(function() {
						if (!$body.hasClass('is-search-open') && !$wrapper.find(':focus-visible').length) expandShelf(false);
					}, 250);
				}
			});
			$('<button type="button" class="reader-dismiss" aria-label="Masquer les matières"></button>').insertBefore($wrapper).on('click', function() {
				expandShelf(false);
			});
			closeReader.on('click', function() {
				clearTimeout(hoverTimer);
				$body.removeClass('reading shelf-open shelf-pinned shelf-used');
				$wrapper.prop('inert', false);
				workspace.empty().removeClass('split reversed');
				swap.prop('hidden', true);
				split.prop('hidden', false);
				syncPaneMarkers();
				positionSearch();
				if (origin && origin.getClientRects().length) {
					origin.focus({preventScroll:true});
					origin.scrollIntoView({block:'nearest'});
				} else $nav.find('.active').trigger('focus');
			});
			$window.on('hashchange', function() {
				if (!$body.hasClass('reading')) return;
				if (!location.hash) closeReader.trigger('click');
				else handle.find('i').attr('class', $nav.find('.active').attr('class'));
			});
			$(document).on('keydown', function(e) {
				if (e.key !== 'Escape' || !$body.hasClass('reading') || $body.hasClass('is-search-open')) return;
				if ($body.hasClass('shelf-open')) expandShelf(false);
				else closeReader.trigger('click');
			});
		}

		function readFile(id, title, link, pointerType, destination) {
			if (!reader) makeReader();
			var first = !$body.hasClass('reading');
			var pane = destination || (first ? addPane() : workspace.find('.reader-pane.selected'));
			pane.data('file', { id: id, title: title, link: link });
			selectPane(pane);
			var pages = pane.find('.pane-content');
			var local = window.readerFiles && Object.hasOwn(window.readerFiles, id);
			pane.find('.drive-format').remove();
			if (!local) {
				var excerpt = {
					'18Y4J_SdjlUlRkzVeUoocScIfilHKjEFS': ['integration.html#ipeit', 'Exercices 1 à 9'],
					'1THGXvgry-s1JEUKayu3JePImCaxuahB0': ['integration.html#ipein', 'Exercice 4']
				}[id];
				var bar = $('<div class="drive-format"></div>').appendTo(pane);
				if (excerpt) {
					$('<a target="_blank" rel="noopener">LaTeX ↗</a>').attr('href', excerpt[0]).appendTo(bar);
					bar.append($('<span>').text(excerpt[1]));
				} else {
					bar.append('<button type="button" disabled>LaTeX</button><span>Transcription indisponible</span>');
				}
			}
			var current = pages.children(':not([inert])');
			var pending = pages.children('[inert]');
			if (current.attr('data-pdf') === id) {
				pending.not('[data-ready]').remove();
				pages.removeAttr('aria-busy');
			} else if (pending.attr('data-pdf') !== id || pending.is('[data-ready]')) {
				var cached = pending.attr('data-pdf') === id;
				if (!cached) pending.remove();
				var next = cached ? pending : $('<iframe allowfullscreen>').attr({ title: title, 'data-pdf': id });
				function showPage() {
					pages.removeAttr('aria-busy');
					current.attr('inert', '').css('z-index', 0);
					next.removeAttr('inert').css('z-index', 1);
					function retire() {
						if (current.is('[inert]:not([data-ready])')) current.remove();
					}
					if (pointerType && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
						next[0].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130, easing: 'ease-out' }).onfinish = retire;
					} else retire();
				}
				if (cached) showPage();
				else {
					if (local) next.attr('srcdoc', window.readerShell).one('painted', function() { next.attr('data-ready', ''); });
					else next.attr('src', 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview');
					if (current.length) {
						pages.attr('aria-busy', 'true');
						next.attr('inert', '').one(local ? 'painted failed' : 'load', showPage);
					}
					pages.append(next);
				}
			}
			if (link && link.closest('.panel.inactive')) location.hash = link.closest('.panel').id;
			$body.addClass('reading');
			if (first) positionSearch();
			handle.find('i').attr('class', $nav.find('.active').attr('class'));
			if (first && link && link.offsetHeight) $main.scrollTop(Math.max(0, link.getBoundingClientRect().top - $main[0].getBoundingClientRect().top - 180));
			if (!$body.hasClass('shelf-pinned') && (first || mobile.matches || pointerType !== 'mouse')) {
				expandShelf(false);
			}
		}

		$main.on('click', 'a[href]', function(e) {
			var match = this.href.match(filePattern);
			if (!match || e.isDefaultPrevented() || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button > 0) return;
			e.preventDefault();
			readFile(match[1], this.textContent.trim(), this, e.originalEvent && e.originalEvent.pointerType);
		});

		function levenshteinDistance(a, b) {
			if (a === b)
				return 0;

			var alen = a ? a.length : 0;
			var blen = b ? b.length : 0;

			if (alen === 0)
				return blen;

			if (blen === 0)
				return alen;

			var prev = new Array(blen + 1);
			var curr = new Array(blen + 1);

			for (var j = 0; j <= blen; j++)
				prev[j] = j;

			for (var i = 1; i <= alen; i++) {
				curr[0] = i;
				var ca = a.charAt(i - 1);

				for (var k = 1; k <= blen; k++) {
					var cost = (ca === b.charAt(k - 1)) ? 0 : 1;
					var insertion = curr[k - 1] + 1;
					var deletion = prev[k] + 1;
					var substitution = prev[k - 1] + cost;
					var min = insertion < deletion ? insertion : deletion;

					if (substitution < min)
						min = substitution;

					curr[k] = min;
				}

				var tmp = prev;
				prev = curr;
				curr = tmp;
			}

			return prev[blen];
		}


		function buildContextInfo($link) {
			var info = {
				panelId: null,
				panelTitle: '',
				groupTitle: '',
				listTitles: [],
				displayContext: '',
				combined: ''
			};

				var $panel = $link.closest('article.panel');

				if ($panel.length) {
					info.panelId = $panel.attr('id') || null;
					var $panelHeader = $panel.find('> header');
					var panelTitle = '';

					if ($panelHeader.length) {
						var $firstHeading = $panelHeader.find('h1, h2, h3').first();

						if ($firstHeading.length)
							panelTitle = $.trim($firstHeading.text());
						else
							panelTitle = $.trim($panelHeader.text());
					}

					info.panelTitle = panelTitle;
				}

				var $folder = $link.closest('details');
				info.panelTitle = $folder.attr('data-section') || info.panelTitle;
				info.groupTitle = $folder.children('summary').text().trim();

			var listTitles = [];

			$link.parents('li').each(function() {
				var labelText = Array.from(this.childNodes)
					.filter(function(node) { return node.nodeType === 3; })
					.map(function(node) { return node.textContent; }).join('').trim();

				if (labelText && labelText !== info.panelTitle && labelText !== info.groupTitle && listTitles.indexOf(labelText) === -1)
					listTitles.push(labelText);
			});

			if (listTitles.length)
				info.listTitles = listTitles;

			var parts = [];

			if (info.panelTitle)
				parts.push(info.panelTitle);

			if (info.groupTitle)
				parts.push(info.groupTitle);

			if (listTitles.length)
				Array.prototype.push.apply(parts, listTitles.slice().reverse());

			info.combined = parts.join(' ');
			info.displayContext = parts.join(' • ');

			return info;
		}

			$searchContainers.each(function() {

				var $container = $(this);
				var containerId = $container.attr('id');

				if (!containerId)
					return;

				var $trigger = $('[data-search-target="' + containerId + '"]');

				if ($trigger.length === 0)
					return;

				var namespace = '.pagesearch-' + containerId;
				var shortcutNamespace = '.pagesearch-shortcut-' + containerId;
				var $panel = $container.find('.page-search__panel');
				var $input = $container.find('.page-search__input');
				var $results = $container.find('.page-search__results');
				var resultsId = containerId + '-results';
				$container.removeAttr('aria-labelledby').attr('aria-label', 'Recherche');
				$results.attr({ id: resultsId, 'aria-label': 'Résultats' }).removeAttr('aria-live');
				$input.attr({ role: 'combobox', 'aria-controls': resultsId, 'aria-expanded': 'false', 'aria-autocomplete': 'list' });
				$('<button type="button" class="page-search__close" data-search-close aria-label="Fermer">×</button>').insertAfter($input);
				var $status = $('<div class="page-search__status" role="status"></div>').insertAfter($results);
				var preview = new Image();
				preview.className = 'page-search__preview';
				preview.alt = '';
				preview.referrerPolicy = 'no-referrer';
				preview.hidden = true;
				preview.onload = function() { preview.hidden = false; };
				$panel.after(preview);
				var previewTimer;
				var previewItem;
				var currentMatches = [];
				var activeIndex = -1;

				var items = buildIndex();
				var topicsUrl = $container.attr('data-topics');
				var isOpen = false;
				var previousFocus = null;
				var searchFrame = null;

				function buildIndex() {
					var list = [];
					var seen = {};
					var titles = new Map();
					var $scope = $('#main');

					if ($scope.length === 0)
						$scope = $body;

					$scope.find('a[href]').each(function() {
						var $link = $(this);

						if ($link.closest('.page-search').length)
							return;

						var text = $.trim($link.text());
						var href = $link.attr('href');

						if (!text || !href)
							return;

						var key = normalizeTerm(text) + '|' + href;

						if (seen[key])
							return;

						seen[key] = true;

					var contextInfo = buildContextInfo($link);
					var normalizedText = normalizeTerm(text);
					var combinedContext = contextInfo.combined || '';
					var contextNormalized = normalizeTerm(combinedContext);
					var combinedNormalized = normalizedText;

					if (contextNormalized)
						combinedNormalized = normalizedText ? normalizedText + ' ' + contextNormalized : contextNormalized;

					var tokenMap = {};
					var searchTokens = [];
					combinedNormalized.split(/\s+/).forEach(function(token) {
						if (!token)
							return;

						if (!tokenMap[token]) {
							tokenMap[token] = true;
							searchTokens.push(token);
						}
					});

					var item = {
						text: text,
						href: href,
						subject: contextInfo.panelTitle,
						folder: contextInfo.groupTitle,
						normalized: normalizedText,
						combinedNormalized: combinedNormalized,
						searchTokens: searchTokens,
						element: this
					};
					list.push(item);
					if (!titles.has(normalizedText)) titles.set(normalizedText, []);
					titles.get(normalizedText).push(item);
					});

					titles.forEach(function(group) {
						if (group.length < 2) return;
						var sameSubject = group.every(function(item) { return item.subject === group[0].subject; });
						group.forEach(function(item) {
							var detail = sameSubject ? item.folder.split(' · ').pop() : item.subject;
							if (detail) item.text += ' · ' + (detail === 'Résumés' ? 'Résumé' : detail);
						});
					});

					return list;
				}

				function hidePreview() {
					clearTimeout(previewTimer);
					clearTimeout(warmTimer);
					previewItem = null;
					preview.hidden = true;
					preview.removeAttribute('src');
				}

				function showPreview(pointer) {
					var item = items[currentMatches[activeIndex]];
					if (!item || !window.matchMedia('(min-width: 54rem)').matches) return;
					if (pointer && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
						var bounds = $results[0].getBoundingClientRect();
						var x = pointer.clientX + 22;
						var y = pointer.clientY - 16;
						// Keep the close button clear when pointing at the right half of a row.
						var top = x > window.innerWidth / 2 + 40 ? bounds.top + 4 : 12;
						if (y < 250) x += Math.max(0, window.innerWidth / 2 - pointer.clientX) * .8;
						preview.style.transform = 'translate(min(' + x + 'px, 100vw - 100% - 12px), max(' + top + 'px, ' + y + 'px - 100%))';
					} else {
						preview.style.removeProperty('transform');
					}
					if (previewItem === item) return;
					var switching = !!previewItem;
					hidePreview();
					previewItem = item;
					var match = item.href && item.href.match(/^https:\/\/(?:drive|docs)\.google\.com\/(?:[^?]*\/d\/|open\?id=)([\w-]+)/);
					var id = item.driveId || (match && match[1]);
					if (!id) return;
					warmReader(id);
					var delay = switching ? 45 : 120;
					if (pointer) delay = switching ? 15 : 50;
					previewTimer = setTimeout(function() {
						preview.src = window.readerPreviews?.[id] || 'https://drive.google.com/thumbnail?sz=w480&id=' + encodeURIComponent(id);
					}, delay);
				}

				function openResult(item) {
					closeModal();
					if (item.element) item.element.click();
					else readFile(item.driveId, item.text);
					if (!item.topicPage || !workspace) return;
					var id = item.driveId || (item.href.match(filePattern) || [])[1];
					var frame = workspace.find('.reader-pane.selected iframe[srcdoc]').filter(function() {
						return this.dataset.pdf === id;
					})[0];
					if (frame) {
						// A new viewer reads this at startup; a cached one is already listening.
						frame.dataset.topicPage = item.topicPage;
						frame.dispatchEvent(new Event('opentopic'));
					}
				}

				function clearResults(message) {
					hidePreview();
					currentMatches = [];
					setActiveResult(-1);
					$results.empty();
					$input.attr('aria-expanded', 'false');
					$status.text(message);
				}

			function performSearch(rawQuery) {
				window.cancelAnimationFrame(searchFrame);
				searchFrame = null;
				var query = (rawQuery || '').trim();

				if (!query) {
					clearResults('');
					return;
				}

				var tokens = query.split(/\s+/).filter(function(token) {
					return token.length > 0;
				});
				var normalizedTokens = tokens.map(normalizeTerm);
				var matches = [];

				for (var i = 0; i < items.length; i++) {
					var item = items[i];
					var haystack = item.combinedNormalized || item.normalized;
					var missing = normalizedTokens.filter(function(token) { return haystack.indexOf(token) === -1; });
					var topicTokens = missing.length ? missing : normalizedTokens;
					var topic = null;
					if (item.topics && topicTokens.some(function(token) { return token.length >= 3; })) {
						topic = item.topics.find(function(entry) {
							return topicTokens.every(function(token) { return entry.normalized.indexOf(token) !== -1; });
						});
						if (topic && missing.length) {
							matches.push({ itemIndex: i, score: 200, topic: topic });
							continue;
						}
					}
					var matched = true;
					var fuzzyPenalty = 0;
					var hadDirectMatch = false;

					for (var t = 0; t < normalizedTokens.length; t++) {
						var token = normalizedTokens[t];

						if (!token)
							continue;

						var tokenIndex = haystack.indexOf(token);

						if (tokenIndex !== -1) {
							hadDirectMatch = true;
							continue;
						}

						var maxEdits = token.length <= 4 ? 1 : 2;
						var bestDistance = Infinity;
						var bestCandidateLength = 0;
						var candidates = item.searchTokens && item.searchTokens.length ? item.searchTokens : [];

						for (var c = 0; c < candidates.length; c++) {
							var candidate = candidates[c];

							if (!candidate || Math.abs(candidate.length - token.length) > maxEdits)
								continue;

							var distance = levenshteinDistance(token, candidate);

							if (distance < bestDistance) {
								bestDistance = distance;
								bestCandidateLength = candidate.length;

								if (bestDistance === 0)
									break;
							}
						}

						if (bestDistance <= maxEdits) {
							var lengthDelta = Math.abs(bestCandidateLength - token.length);
							fuzzyPenalty += 220 + (bestDistance * 120) + (lengthDelta * 10);
						} else {
							matched = false;
							break;
						}
					}

					if (matched) {
						var firstToken = normalizedTokens[0] || '';
						var primaryIndex = firstToken ? haystack.indexOf(firstToken) : 0;

						if (primaryIndex === -1)
							primaryIndex = 2000;

						if (!hadDirectMatch && primaryIndex < 2000)
							primaryIndex += 400;

						var score = primaryIndex + (item.normalized.length / 300) + fuzzyPenalty;

						matches.push({
							itemIndex: i,
							topic: topic,
							score: score
						});
					}
				}

					matches.sort(function(a, b) {
						return a.score - b.score;
					});

					if (matches.length === 0) {
						clearResults('Aucun résultat');
						return;
					}

					var limit = Math.min(matches.length, 40);
					var frag = '';
					currentMatches = [];

					for (var n = 0; n < limit; n++) {
						var matchIndex = matches[n].itemIndex;
						var matchItem = items[matchIndex];
						var label = matchItem.text;
						var hit = matches[n].topic;
						matchItem.topicPage = hit && !matchItem.normalized.includes(normalizeTerm(query)) ? hit.page : null;
						if (matchItem.topicPage > 1) label += ' · p. ' + matchItem.topicPage;

						frag += '<li id="' + resultsId + '-' + n + '" class="page-search__result" role="option" aria-selected="false" data-result-pos="' + n + '">' +
							'<span class="page-search__result-btn">' +
								'<span class="page-search__label">' + escapeHtml(label) + '</span>' +
							'</span>' +
						'</li>';

						currentMatches.push(matchIndex);
					}

					$status.empty();
					hidePreview();
					$results.html(frag).scrollTop(0);
					$input.attr('aria-expanded', 'true');
					activeIndex = -1;
					setActiveResult(0);
				}

				function setActiveResult(index, pointer) {
					if (activeIndex === index)
						return;

					var $prev = $results.find('.page-search__result.is-active');
					if ($prev.length)
						$prev.removeClass('is-active').attr('aria-selected', 'false');

					activeIndex = -1;
					$input.removeAttr('aria-activedescendant');

					if (index < 0 || index >= currentMatches.length)
						return;

					var $candidate = $results.find('.page-search__result[data-result-pos="' + index + '"]');

					if (!$candidate.length)
						return;

					$candidate.addClass('is-active').attr('aria-selected', 'true');
					$input.attr('aria-activedescendant', $candidate.attr('id'));
					activeIndex = index;
					if (!pointer) ensureActiveVisible();
				}

				function ensureActiveVisible() {
					if (activeIndex < 0)
						return;

					var $active = $results.find('.page-search__result[data-result-pos="' + activeIndex + '"]');

					if (!$active.length)
						return;

					var container = $results.get(0);

					if (!container)
						return;

					var activeTop = $active.get(0).offsetTop;
					var activeBottom = activeTop + $active.outerHeight() + parseFloat($results.css('padding-bottom'));
					var viewTop = container.scrollTop;
					var viewBottom = viewTop + container.clientHeight;

					if (activeTop < viewTop)
						container.scrollTop = activeTop;
					else if (activeBottom > viewBottom)
						container.scrollTop = activeBottom - container.clientHeight;
				}

				function openModal() {
					if (isOpen)
						return;

					isOpen = true;
					previousFocus = document.activeElement;
					if (topicsUrl) {
						var url = topicsUrl;
						topicsUrl = null;
						$.getJSON(url).done(function(index) {
							// Folder PDFs have no individual anchor on the class page.
							Object.keys(index.folders || {}).forEach(function(id) {
								var title = index.folders[id][0];
								var normalized = normalizeTerm(title);
								items.push({ driveId: id, text: title, normalized: normalized, searchTokens: normalized.split(/\s+/) });
							});
							items.forEach(function(item) {
								var entries = item.driveId ? index.folders[item.driveId][1] : index[item.href];
								var seen = new Set();
								item.topics = (entries || []).filter(function(entry) {
									// A repeated label can only ever match at its first page.
									return !seen.has(entry[1]) && seen.add(entry[1]);
								}).map(function(entry) {
									return { page: Number(entry[0]), label: entry[1], normalized: normalizeTerm(entry[1]) };
								});
							});
							if (isOpen && $input.val()) performSearch($input.val());
						}).fail(function() { topicsUrl = url; });
					}

					$container.removeAttr('hidden').addClass('is-visible');
					$body.addClass('is-search-open');

					$(document)
						.on('keydown' + namespace, handleKeydown)
						.on('mousedown' + namespace, handleOutsideMouseDown);

					$input.trigger('focus');

					var existingQuery = ($input.val() || '').trim();

					if (existingQuery.length)
						performSearch(existingQuery);
					else
						clearResults('');
				}

				function closeModal(restoreFocus) {
					if (!isOpen)
						return;

					isOpen = false;
					window.cancelAnimationFrame(searchFrame);
					searchFrame = null;
					clearResults('');
					$container.removeClass('is-visible');
					$body.removeClass('is-search-open');

					$(document)
						.off('keydown' + namespace, handleKeydown)
						.off('mousedown' + namespace, handleOutsideMouseDown);

					$container.attr('hidden', 'hidden');

					if (restoreFocus !== false && previousFocus)
						$(previousFocus).trigger('focus');
				}

				function handleKeydown(event) {
					if (!isOpen)
						return;

					var key = event.key || event.originalEvent && event.originalEvent.key;
					var keyCode = event.keyCode;

					if (key === 'Escape' || keyCode === 27) {
						event.preventDefault();
						closeModal();
						return;
					}

					if (key === 'Tab' || keyCode === 9) {
						var $focusables = $panel.find(focusableSelector).filter(':visible');

						if ($focusables.length === 0)
							return;

						var first = $focusables.get(0);
						var last = $focusables.get($focusables.length - 1);

						if (event.shiftKey) {
							if (event.target === first) {
								event.preventDefault();
								last.focus();
							}
						}

						else if (event.target === last) {
							event.preventDefault();
							first.focus();
						}
					}
				}

				function handleOutsideMouseDown(event) {
					if (!isOpen)
						return;

					var $target = $(event.target);

					if ($target.closest('.page-search__panel').length === 0 && $target.closest('[data-search-target="' + containerId + '"]').length === 0)
						closeModal();
				}

				$trigger.on('click' + namespace, function(event) {
					event.preventDefault();
					openModal();
				});

				$trigger.on('keydown' + namespace, function(event) {
					var key = event.key || event.originalEvent && event.originalEvent.key;
					var keyCode = event.keyCode;

					if (key === 'Enter' || keyCode === 13 || key === ' ' || keyCode === 32) {
						event.preventDefault();
						openModal();
					}
				});

				$container.on('click' + namespace, '[data-search-close]', function(event) {
					event.preventDefault();
					closeModal();
				});

				$input.on('input' + namespace, function() {
					if (searchFrame === null)
						searchFrame = window.requestAnimationFrame(function() { performSearch($input.val()); });
				});

				$input.on('keydown' + namespace, function(event) {
					var key = event.key || event.originalEvent && event.originalEvent.key;
					var keyCode = event.keyCode;
					if (event.originalEvent && event.originalEvent.isComposing) return;
					if (searchFrame !== null && (key === 'Enter' || key === 'ArrowDown' || key === 'ArrowUp'))
						performSearch($input.val());

					if ((key === 'ArrowDown' || keyCode === 40) && currentMatches.length) {
						event.preventDefault();
						var next = activeIndex >= 0 ? (activeIndex + 1) % currentMatches.length : 0;
						setActiveResult(next);
						showPreview();
					}

					else if ((key === 'ArrowUp' || keyCode === 38) && currentMatches.length) {
						event.preventDefault();
						var prev = activeIndex <= 0 ? currentMatches.length - 1 : activeIndex - 1;
						setActiveResult(prev);
						showPreview();
					}

					else if (key === 'Enter' || keyCode === 13) {
						if (activeIndex >= 0 && currentMatches[activeIndex] != null) {
							event.preventDefault();
							openResult(items[currentMatches[activeIndex]]);
						}
					}
				});

				$results.on('pointermove' + namespace, '.page-search__result', function(event) {
					if (event.originalEvent.pointerType === 'touch') return;
					setActiveResult(Number(this.dataset.resultPos), true);
					showPreview(event);
				}).on('pointerleave' + namespace, hidePreview);
				$results.on('scroll' + namespace, function() {
					if (preview.style.transform) hidePreview();
				});

				$results.on('click' + namespace, '.page-search__result', function() {
					openResult(items[currentMatches[this.dataset.resultPos]]);
				});

				$(document).on('keydown' + shortcutNamespace, function(event) {
					if (event.defaultPrevented)
						return;

					var key = event.key || event.originalEvent && event.originalEvent.key;

					if (!key)
						return;

					if ((event.metaKey || event.ctrlKey) && !event.altKey && key.toLowerCase() === 'k') {
						event.preventDefault();

						if (isOpen)
							$input.trigger('focus');
						else
							openModal();
					}
				});

			});

		})();

})(jQuery);
