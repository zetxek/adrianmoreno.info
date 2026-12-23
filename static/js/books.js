(function () {
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarsePointer = window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches;
  var header = document.getElementById('header');

  function getHeaderRect() {
    return header ? header.getBoundingClientRect() : { height: 0, bottom: 0 };
  }

  function syncHeaderOffset(headerRect) {
    var offset = Math.max(0, Math.floor((headerRect || getHeaderRect()).bottom));
    document.documentElement.style.setProperty('--book-header-offset', offset + 'px');
  }

  syncHeaderOffset();
  // The header animates its height on scroll, so a scroll handler alone reads a
  // value from mid-animation.
  if (header && window.ResizeObserver) {
    new ResizeObserver(function () { syncHeaderOffset(); }).observe(header, { box: 'border-box' });
  }

  // ---------------------------------------------------------------------------
  // 3D Hardcover Covers: spine color sampling + pointer-tracked 3D tilt & sheen
  // ---------------------------------------------------------------------------
  function sampleSpineColor(book) {
    var img = book.querySelector('img');
    if (!img) return;

    function apply() {
      try {
        if (!img.naturalWidth || !img.naturalHeight) return;
        var canvas = document.createElement('canvas');
        canvas.width = 12;
        canvas.height = 16;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        // Sample pixels near the left spine edge (skipping any 1px border artifact)
        var data = ctx.getImageData(1, 1, 3, canvas.height - 2).data;
        var r = 0, g = 0, b = 0, count = 0;
        for (var i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
        if (!count) return;
        r = r / count;
        g = g / count;
        b = b / count;

        // If the cover's left edge is very bright/white (e.g. Build, Rework),
        // give the spine a warm linen-charcoal bookcloth tone so it contrasts
        // crisply against both light and dark page backgrounds.
        var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        var f1 = lum > 215 ? 0.34 : 0.72;
        var f2 = lum > 215 ? 0.2 : 0.42;

        function shade(v, f) {
          return Math.max(18, Math.min(235, Math.round(v * f)));
        }

        var c1 = 'rgb(' + shade(r, f1) + ', ' + shade(g, f1) + ', ' + shade(b, f1) + ')';
        var c2 = 'rgb(' + shade(r, f2) + ', ' + shade(g, f2) + ', ' + shade(b, f2) + ')';
        book.style.setProperty('--spine-c1', c1);
        book.style.setProperty('--spine-c2', c2);
      } catch (e) {
        // Fallback CSS gradient applies
      }
    }

    if (img.complete && img.naturalWidth) {
      if (img.decode) {
        img.decode().then(apply).catch(apply);
      } else {
        apply();
      }
    } else {
      // Drop the previous cover's colors, in case this one never loads.
      book.style.removeProperty('--spine-c1');
      book.style.removeProperty('--spine-c2');
      img.addEventListener('load', function () {
        if (img.decode) {
          img.decode().then(apply).catch(apply);
        } else {
          apply();
        }
      }, { once: true });
    }
  }

  function attach3DTilt(book) {
    var host = book.closest('.book-cover-frame, .book-hero-poster, .book-single-cover-frame, .book-detail-3d-frame') || book;
    var ticking = false;
    var lastEvent = null;

    function update() {
      ticking = false;
      if (!lastEvent) return;
      var rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var nx = Math.min(1, Math.max(0, (lastEvent.clientX - rect.left) / rect.width));
      var ny = Math.min(1, Math.max(0, (lastEvent.clientY - rect.top) / rect.height));

      // Sweep rotateY between -15deg (revealing cream fore-edge pages on right)
      // and +15deg (revealing bound spine on left) as cursor moves across cover.
      var ry = (nx - 0.58) * 28;
      var rx = (0.5 - ny) * 9;

      book.classList.add('is-tilting');
      book.style.setProperty('--book-ry', ry.toFixed(2) + 'deg');
      book.style.setProperty('--book-rx', rx.toFixed(2) + 'deg');
      book.style.setProperty('--sheen-x', (nx * 100).toFixed(1) + '%');
      book.style.setProperty('--sheen-y', (ny * 100).toFixed(1) + '%');
    }

    host.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'touch') return;
      lastEvent = event;
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    });

    host.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'touch') return;
      lastEvent = null;
      book.classList.remove('is-tilting');
      book.style.removeProperty('--book-ry');
      book.style.removeProperty('--book-rx');
      book.style.removeProperty('--sheen-x');
      book.style.removeProperty('--sheen-y');
    });
  }

  function init3DCovers(root) {
    var scope = root || document;
    var books3d = scope.querySelectorAll('[data-book-3d]');
    books3d.forEach(function (book) {
      sampleSpineColor(book);
      if (book.dataset.book3dBound) return;
      book.dataset.book3dBound = '1';
      if (!reduceMotion && !coarsePointer) attach3DTilt(book);
    });
  }

  // ---------------------------------------------------------------------------
  // Sticky category navigation (books list page only)
  // ---------------------------------------------------------------------------
  var nav = document.getElementById('book-nav');
  var refreshNavAfterFilter = function () {};
  var refreshActivePill = function () {};
  var resetFilters = function () {};
  var lastJumpId = null;
  var scrollToCategoryHash = function (hash) {
    if (!hash || hash.charAt(0) !== '#') return false;
    var targetId = hash.slice(1);
    var target = document.getElementById(targetId);
    if (!target) return false;
    // A category link overrides a search or filter that hides its section.
    var section = target.closest('[data-book-section]');
    if (section && section.hidden) resetFilters();
    lastJumpId = targetId;
    // Level headings can share a scroll position, so no scroll event may follow.
    refreshActivePill();
    var headerH = header ? header.getBoundingClientRect().height : 0;
    var navH = nav ? nav.getBoundingClientRect().height : 0;
    var top = target.getBoundingClientRect().top + window.pageYOffset - (headerH + navH + 18);
    window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
    history.pushState(null, '', '#' + targetId);
    return true;
  };

  if (nav) {
    var spacer = document.createElement('div');
    spacer.className = 'book-nav-spacer';
    nav.parentNode.insertBefore(spacer, nav.nextSibling);

    var sentinel = document.createElement('div');
    sentinel.className = 'book-nav-sentinel';
    nav.parentNode.insertBefore(sentinel, nav);

    var navList = nav.querySelector('.book-nav-list');
    var navLinks = Array.prototype.slice.call(nav.querySelectorAll('.book-nav-link'));

    function updateNavOverflow() {
      if (!navList) return;
      var maxScroll = navList.scrollWidth - navList.clientWidth;
      nav.classList.toggle('has-scroll-left', navList.scrollLeft > 4);
      nav.classList.toggle('has-scroll-right', maxScroll - navList.scrollLeft > 4);
    }

    function pin(rect) {
      if (nav.classList.contains('is-pinned')) return;
      rect = rect || nav.getBoundingClientRect();
      spacer.style.height = rect.height + 'px';
      spacer.classList.add('is-active');
      nav.classList.add('is-pinned');
      updateNavOverflow();
    }

    function unpin() {
      if (!nav.classList.contains('is-pinned')) return;
      nav.classList.remove('is-pinned');
      spacer.classList.remove('is-active');
      spacer.style.height = '';
      updateNavOverflow();
    }

    function updatePin() {
      var headerRect = getHeaderRect();
      var sentinelTop = sentinel.getBoundingClientRect().top;
      var shouldPin = sentinelTop <= headerRect.bottom;
      var alreadyPinned = nav.classList.contains('is-pinned');
      var navRect = shouldPin && !alreadyPinned ? nav.getBoundingClientRect() : null;

      syncHeaderOffset(headerRect);
      if (shouldPin) {
        pin(navRect);
        nav.style.setProperty('--book-nav-inset', spacer.getBoundingClientRect().left + 'px');
      } else {
        unpin();
      }
    }

    var pinTicking = false;
    function schedulePinUpdate() {
      if (pinTicking) return;
      pinTicking = true;
      window.requestAnimationFrame(function () {
        updatePin();
        updateNavOverflow();
        pinTicking = false;
      });
    }

    window.addEventListener('scroll', schedulePinUpdate, { passive: true });
    window.addEventListener('resize', schedulePinUpdate);
    if (navList) {
      navList.addEventListener('scroll', updateNavOverflow, { passive: true });
    }

    nav.querySelectorAll('[data-nav-scroll]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!navList) return;
        var dir = parseInt(btn.getAttribute('data-nav-scroll'), 10) || 1;
        var step = Math.max(180, Math.round(navList.clientWidth * 0.65));
        navList.scrollBy({ left: dir * step, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    });

    navLinks.forEach(function (link) {
      link.addEventListener('click', function (event) {
        var href = link.getAttribute('href');
        if (scrollToCategoryHash(href)) {
          event.preventDefault();
        }
      });
    });

    var spyHeads = Array.prototype.slice.call(document.querySelectorAll('h2.book-category[id]'));
    var currentSpyId = null;

    function setActivePill(id) {
      navLinks.forEach(function (link) {
        var isActive = link.getAttribute('href') === '#' + id;
        link.classList.toggle('active', isActive);
        if (isActive && navList) {
          // Scroll the pill list horizontally ONLY — never scroll the page.
          var listRect = navList.getBoundingClientRect();
          var linkRect = link.getBoundingClientRect();
          navList.scrollBy({
            left: linkRect.left + linkRect.width / 2 - (listRect.left + listRect.width / 2),
            behavior: reduceMotion ? 'auto' : 'smooth'
          });
        }
      });
    }

    function updateSpy() {
      var visibleHeads = spyHeads.filter(function (h) {
        var sec = h.closest('[data-book-section]');
        return !sec || !sec.hidden;
      });
      if (!visibleHeads.length) return;

      var line = window.innerHeight * 0.35;
      var candidate = visibleHeads[0];
      for (var i = 0; i < visibleHeads.length; i++) {
        if (visibleHeads[i].getBoundingClientRect().top <= line) candidate = visibleHeads[i];
        else break;
      }
      // Small categories share a row, so their headings are level: prefer the
      // one the reader jumped to, else the first.
      var level = visibleHeads.filter(function (h) {
        return Math.abs(h.getBoundingClientRect().top - candidate.getBoundingClientRect().top) < 2;
      });
      candidate = level.filter(function (h) { return h.id === lastJumpId; })[0] || level[0];
      if (candidate && candidate.id !== currentSpyId) {
        currentSpyId = candidate.id;
        setActivePill(currentSpyId);
      }
    }

    var spyTicking = false;
    window.addEventListener('scroll', function () {
      if (spyTicking) return;
      spyTicking = true;
      window.requestAnimationFrame(function () {
        updateSpy();
        spyTicking = false;
      });
    }, { passive: true });

    refreshActivePill = updateSpy;
    refreshNavAfterFilter = function () {
      currentSpyId = null;
      updateNavOverflow();
      updateSpy();
    };

    updatePin();
    updateNavOverflow();
    updateSpy();
  } else {
    window.addEventListener('resize', function () {
      syncHeaderOffset();
    });
  }

  // ---------------------------------------------------------------------------
  // Two-Column 3D Reading Room Modal + Prev/Next Book Stepper
  // ---------------------------------------------------------------------------
  var bindTriggers = function () {};
  var openBookBySlug = function () { return false; };

  if (window.bootstrap && window.bootstrap.Modal) {
    var modalEl = document.createElement('div');
    modalEl.className = 'modal fade book-detail-modal';
    modalEl.setAttribute('tabindex', '-1');
    modalEl.setAttribute('aria-labelledby', 'book-detail-title');
    modalEl.innerHTML =
      '<div class="modal-dialog modal-lg modal-dialog-scrollable modal-dialog-centered modal-fullscreen-sm-down">' +
        '<div class="modal-content">' +
          '<div class="modal-header">' +
            '<h2 class="modal-title book-detail-title" id="book-detail-title"></h2>' +
            '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>' +
          '</div>' +
          '<div class="modal-body">' +
            '<div class="book-detail-layout">' +
              '<div class="book-detail-cover">' +
                '<div class="book-detail-3d-frame">' +
                  '<span class="book-3d" data-book-3d>' +
                    '<span class="book-3d-shadow" aria-hidden="true"></span>' +
                    '<span class="book-3d-back" aria-hidden="true"></span>' +
                    '<span class="book-3d-pages" aria-hidden="true"></span>' +
                    '<span class="book-3d-spine" aria-hidden="true"></span>' +
                    '<span class="book-3d-cover">' +
                      '<span class="book-3d-cover-face">' +
                        '<img class="book-detail-cover-img" alt="">' +
                      '</span>' +
                    '</span>' +
                  '</span>' +
                '</div>' +
              '</div>' +
              '<div class="book-detail-main">' +
                '<div class="book-detail-meta">' +
                  '<span class="book-badge book-detail-featured" hidden>★ Selection</span>' +
                  '<p class="book-detail-authors"></p>' +
                  '<time class="book-detail-year"></time>' +
                '</div>' +
                '<div class="book-detail-cats" hidden></div>' +
                '<div class="book-detail-content"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="modal-footer">' +
            '<div class="book-detail-stepper">' +
              '<button type="button" class="book-detail-step" data-modal-step="-1" aria-label="Previous book">&lsaquo; Prev</button>' +
              '<span class="book-detail-pos" data-modal-pos></span>' +
              '<button type="button" class="book-detail-step" data-modal-step="1" aria-label="Next book">Next &rsaquo;</button>' +
            '</div>' +
            '<div class="book-detail-links">' +
              '<a class="goodreads-link book-detail-goodreads" target="_blank" rel="noopener noreferrer">' +
                '<img class="goodreads-search" src="/img/goodreads.svg" alt="" width="18" height="18">' +
                'Find on Goodreads' +
              '</a>' +
              '<a class="book-detail-permalink">Book page &rarr;</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modalEl);

    var modal = new window.bootstrap.Modal(modalEl);
    var lastTrigger = null;
    var pendingCategoryHash = null;
    var activeTrigger = null;

    var titleEl = modalEl.querySelector('.book-detail-title');
    var featuredEl = modalEl.querySelector('.book-detail-featured');
    var authorsEl = modalEl.querySelector('.book-detail-authors');
    var yearEl = modalEl.querySelector('.book-detail-year');
    var catsEl = modalEl.querySelector('.book-detail-cats');
    var coverImgEl = modalEl.querySelector('.book-detail-cover-img');
    var modalBook3d = modalEl.querySelector('[data-book-3d]');
    var contentEl = modalEl.querySelector('.book-detail-content');
    var modalBodyEl = modalEl.querySelector('.modal-body');
    var goodreadsEl = modalEl.querySelector('.book-detail-goodreads');
    var permalinkEl = modalEl.querySelector('.book-detail-permalink');
    var prevBtn = modalEl.querySelector('[data-modal-step="-1"]');
    var nextBtn = modalEl.querySelector('[data-modal-step="1"]');
    var posEl = modalEl.querySelector('[data-modal-pos]');
    var stepperEl = modalEl.querySelector('.book-detail-stepper');

    init3DCovers(modalEl);

    function getVisibleUniqueTriggers() {
      var all = Array.prototype.slice.call(document.querySelectorAll('.book-card-link[data-book-trigger]'));
      var seen = {};
      var list = [];
      for (var i = 0; i < all.length; i++) {
        var t = all[i];
        var item = t.closest('[data-book-item]');
        if (item && item.hidden) continue;
        var key = t.getAttribute('href') || t.getAttribute('data-slug') || String(i);
        if (seen[key]) continue;
        seen[key] = true;
        list.push(t);
      }
      return list;
    }

    // Mobile "spine open" FLIP transition (coarse-pointer narrow viewports)
    var spineGhost = null;
    var spineGhostOriginRect = null;

    function removeSpineGhost() {
      if (spineGhost && spineGhost.parentNode) spineGhost.parentNode.removeChild(spineGhost);
      spineGhost = null;
      spineGhostOriginRect = null;
    }

    function cleanupSpineOpen() {
      modalEl.classList.remove('is-opening', 'is-open');
      removeSpineGhost();
    }

    function shouldRunMobileSpineOpen() {
      return coarsePointer && !reduceMotion && window.innerWidth < 768;
    }

    function prepareSpineOpen(trigger) {
      var cardCover = trigger.querySelector('.book-cover');
      if (!cardCover || !cardCover.src) return;

      var rect = cardCover.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      removeSpineGhost();
      spineGhostOriginRect = rect;

      var ghost = document.createElement('img');
      ghost.src = cardCover.currentSrc || cardCover.src;
      ghost.alt = '';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.className = 'book-spine-ghost';
      ghost.style.top = rect.top + 'px';
      ghost.style.left = rect.left + 'px';
      ghost.style.width = rect.width + 'px';
      ghost.style.height = rect.height + 'px';
      document.body.appendChild(ghost);
      spineGhost = ghost;

      modalEl.classList.add('is-opening');
    }

    function runSpineOpen() {
      var ghost = spineGhost;
      var originRect = spineGhostOriginRect;
      if (!ghost || !originRect || !ghost.animate || !coverImgEl.getBoundingClientRect) {
        modalEl.classList.remove('is-opening');
        modalEl.classList.add('is-open');
        removeSpineGhost();
        return;
      }

      var endRect = coverImgEl.getBoundingClientRect();
      if (!endRect.width || !endRect.height) {
        modalEl.classList.remove('is-opening');
        modalEl.classList.add('is-open');
        removeSpineGhost();
        return;
      }

      var deltaX = endRect.left - originRect.left;
      var deltaY = endRect.top - originRect.top;
      var scaleX = endRect.width / originRect.width;
      var scaleY = endRect.height / originRect.height;

      var flight = ghost.animate(
        [
          { transform: 'translate(0px, 0px) scale(1, 1)' },
          { transform: 'translate(' + deltaX + 'px, ' + deltaY + 'px) scale(' + scaleX + ', ' + scaleY + ')' }
        ],
        { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );

      flight.onfinish = function () {
        if (!spineGhost) return;
        runCompactSettleFlight(flight, deltaX, deltaY, scaleX, scaleY, originRect);
      };
    }

    function runCompactSettleFlight(flight, fromDeltaX, fromDeltaY, fromScaleX, fromScaleY, originRect) {
      if (flight.commitStyles) {
        try { flight.commitStyles(); } catch (e) {}
      }
      if (flight.cancel) flight.cancel();

      modalEl.classList.remove('is-opening');
      modalEl.classList.add('is-open');
      void modalEl.offsetHeight;

      var ghost = spineGhost;
      if (!ghost || !ghost.animate) {
        removeSpineGhost();
        return;
      }

      var compactRect = coverImgEl.getBoundingClientRect();
      if (!compactRect.width || !compactRect.height) {
        removeSpineGhost();
        return;
      }

      var toDeltaX = compactRect.left - originRect.left;
      var toDeltaY = compactRect.top - originRect.top;
      var toScaleX = compactRect.width / originRect.width;
      var toScaleY = compactRect.height / originRect.height;

      var settle = ghost.animate(
        [
          { transform: 'translate(' + fromDeltaX + 'px, ' + fromDeltaY + 'px) scale(' + fromScaleX + ', ' + fromScaleY + ') rotate(0deg)' },
          { transform: 'translate(' + toDeltaX + 'px, ' + toDeltaY + 'px) scale(' + toScaleX + ', ' + toScaleY + ') rotate(-10deg)' }
        ],
        { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );

      settle.onfinish = function () {
        if (!spineGhost) return;
        var fade = spineGhost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' });
        fade.onfinish = removeSpineGhost;
      };
    }

    modalEl.addEventListener('shown.bs.modal', function () {
      if (!modalEl.classList.contains('is-opening')) return;
      runSpineOpen();
    });

    modalEl.addEventListener('hide.bs.modal', cleanupSpineOpen);
    modalEl.addEventListener('hidden.bs.modal', function () {
      cleanupSpineOpen();
      if (pendingCategoryHash) {
        var hash = pendingCategoryHash;
        pendingCategoryHash = null;
        if (scrollToCategoryHash(hash)) {
          document.querySelector('.book-category-anchor[href="' + hash + '"]').focus({ preventScroll: true });
          return;
        }
      }
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
      }
    });

    function populateModal(trigger) {
      activeTrigger = trigger;

      var title = trigger.getAttribute('data-title') || '';
      var authors = trigger.getAttribute('data-authors') || '';
      var cover = trigger.getAttribute('data-cover') || '';
      var goodreads = trigger.getAttribute('data-goodreads') || '';
      var year = trigger.getAttribute('data-year') || '';
      var categoriesRaw = trigger.getAttribute('data-categories') || '';
      var categoryIds = (trigger.getAttribute('data-category-ids') || '').split('|');
      var isFeatured = trigger.getAttribute('data-featured') === 'true';
      var permalink = trigger.getAttribute('href') || '';
      var card = trigger.closest('.book-card');
      var contentSource = card ? card.querySelector('.book-detail-content-source') : null;

      titleEl.textContent = title;
      featuredEl.hidden = !isFeatured;

      authorsEl.textContent = authors;
      authorsEl.hidden = !authors;

      yearEl.textContent = year;
      yearEl.dateTime = year;
      yearEl.hidden = !year;

      catsEl.innerHTML = '';
      var cats = categoriesRaw ? categoriesRaw.split('|') : [];
      if (cats.length) {
        cats.forEach(function (cat, i) {
          var slug = categoryIds[i];
          var a = document.createElement('a');
          a.className = 'book-detail-cat';
          a.href = nav ? '#' + slug : '/books/#' + slug;
          a.textContent = cat;
          if (nav) {
            a.addEventListener('click', function (ev) {
              ev.preventDefault();
              modal.hide();
              // Bootstrap ignores hide() while the dialog is still opening.
              if (!modalEl.classList.contains('show')) pendingCategoryHash = '#' + slug;
            });
          }
          catsEl.appendChild(a);
        });
        catsEl.hidden = false;
      } else {
        catsEl.hidden = true;
      }

      coverImgEl.src = cover;
      coverImgEl.alt = authors ? 'Cover of ' + title + ' by ' + authors : 'Cover of ' + title;
      if (modalBook3d) {
        sampleSpineColor(modalBook3d);
      }

      contentEl.innerHTML = '';
      if (contentSource) {
        var frag = contentSource.content.cloneNode(true);
        if (frag.textContent.trim() || frag.querySelector('img, picture, video, audio, iframe, svg')) {
          contentEl.appendChild(frag);
        } else {
          var emptyP = document.createElement('p');
          emptyP.className = 'book-detail-empty-note';
          emptyP.textContent = cats.indexOf('My reading list') !== -1
            ? 'Queued on my reading list — notes coming once I finish it.'
            : 'I have read this one — happy to chat about it anytime.';
          contentEl.appendChild(emptyP);
        }
      }

      if (modalBodyEl) modalBodyEl.scrollTop = 0;

      goodreadsEl.href = goodreads;
      goodreadsEl.hidden = !goodreads;
      permalinkEl.href = permalink;

      // Update Prev / Next stepper state
      var list = getVisibleUniqueTriggers();
      var idx = -1;
      var targetHref = trigger.getAttribute('href');
      for (var i = 0; i < list.length; i++) {
        if (list[i].getAttribute('href') === targetHref) {
          idx = i;
          break;
        }
      }
      if (list.length > 1 && idx !== -1) {
        stepperEl.hidden = false;
        prevBtn.disabled = idx <= 0;
        nextBtn.disabled = idx >= list.length - 1;
        posEl.textContent = (idx + 1) + ' / ' + list.length;
      } else {
        stepperEl.hidden = true;
      }
    }

    function stepModal(delta) {
      if (!activeTrigger) return;
      var list = getVisibleUniqueTriggers();
      var targetHref = activeTrigger.getAttribute('href');
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].getAttribute('href') === targetHref) {
          idx = i;
          break;
        }
      }
      var nextIdx = idx + delta;
      if (idx === -1 || nextIdx < 0 || nextIdx >= list.length) return;
      populateModal(list[nextIdx]);
    }

    prevBtn.addEventListener('click', function () { stepModal(-1); });
    nextBtn.addEventListener('click', function () { stepModal(1); });

    document.addEventListener('keydown', function (event) {
      if (!modalEl.classList.contains('show')) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepModal(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepModal(1);
      }
    });

    function openDetail(trigger, focusReturnEl) {
      lastTrigger = focusReturnEl || trigger;
      populateModal(trigger);
      modal.show();
    }

    openBookBySlug = function (slug, focusReturnEl) {
      if (!slug) return false;
      var match = document.querySelector('.book-card-link[data-book-trigger][data-slug="' + slug + '"]');
      if (!match) return false;
      openDetail(match, focusReturnEl);
      return true;
    };

    bindTriggers = function (root) {
      var scope = root || document;
      var triggers = scope.querySelectorAll('.book-card-link[data-book-trigger]');
      triggers.forEach(function (trigger) {
        if (trigger.dataset.bookTriggerBound) return;
        trigger.dataset.bookTriggerBound = '1';
        trigger.addEventListener('click', function (event) {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          if (event.detail === 0) return;
          event.preventDefault();
          if (shouldRunMobileSpineOpen()) prepareSpineOpen(trigger);
          openDetail(trigger);
        });
      });
    };
  }

  bindTriggers(document);
  init3DCovers(document);

  // ---------------------------------------------------------------------------
  // Interactive Hero Spotlight (15 Featured Selections switcher)
  // ---------------------------------------------------------------------------
  var hero = document.querySelector('[data-book-hero]');
  if (hero) {
    var picks = Array.prototype.slice.call(hero.querySelectorAll('[data-hero-pick]'));
    var heroTrack = hero.querySelector('[data-hero-track]');
    var heroBackdrop = hero.querySelector('[data-hero-backdrop]');
    var heroBook3d = hero.querySelector('.book-hero-poster [data-book-3d]');
    var heroCoverImg = hero.querySelector('.book-hero-poster img');
    var heroCounter = hero.querySelector('[data-hero-counter]');
    var heroTitle = hero.querySelector('[data-hero-title]');
    var heroAuthors = hero.querySelector('[data-hero-authors]');
    var heroSep = hero.querySelector('[data-hero-sep]');
    var heroYear = hero.querySelector('[data-hero-year]');
    var heroCat = hero.querySelector('[data-hero-cat]');
    var heroSummary = hero.querySelector('[data-hero-summary]');
    var heroCta = hero.querySelector('[data-hero-cta]');
    var heroLive = hero.querySelector('[data-hero-live]');
    var heroGoodreads = hero.querySelector('[data-hero-goodreads]');
    var heroIndex = 0;

    function pad2(n) {
      return n < 10 ? '0' + n : String(n);
    }

    function selectHero(idx, keepInStrip) {
      if (!picks.length) return;
      heroIndex = ((idx % picks.length) + picks.length) % picks.length;
      var pick = picks[heroIndex];

      picks.forEach(function (btn, i) {
        var active = i === heroIndex;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      if (keepInStrip && heroTrack && heroTrack.scrollWidth > heroTrack.clientWidth + 4) {
        var tr = heroTrack.getBoundingClientRect();
        var pr = pick.getBoundingClientRect();
        heroTrack.scrollBy({
          left: pr.left + pr.width / 2 - (tr.left + tr.width / 2),
          behavior: reduceMotion ? 'auto' : 'smooth'
        });
      }

      var title = pick.getAttribute('data-title') || '';
      var authors = pick.getAttribute('data-authors') || '';
      var year = pick.getAttribute('data-year') || '';
      var cat = pick.getAttribute('data-cat') || '';
      var catHref = pick.getAttribute('data-cat-href') || '#';
      var summary = pick.getAttribute('data-summary') || '';
      var href = pick.getAttribute('data-href') || '';
      var slug = pick.getAttribute('data-slug') || '';
      var goodreads = pick.getAttribute('data-goodreads') || '';
      var cover1x = pick.getAttribute('data-cover-1x') || '';
      var cover1xW = pick.getAttribute('data-cover-1x-w') || '';
      var cover2x = pick.getAttribute('data-cover-2x') || '';
      var cover2xW = pick.getAttribute('data-cover-2x-w') || '';
      var backdrop = pick.getAttribute('data-backdrop') || '';

      if (heroCounter) heroCounter.textContent = pad2(heroIndex + 1) + ' / ' + pad2(picks.length);
      if (heroTitle) heroTitle.textContent = title;
      if (heroLive) heroLive.textContent = 'Spotlight: ' + title + (authors ? ' by ' + authors : '');
      if (heroAuthors) {
        heroAuthors.textContent = authors;
        heroAuthors.hidden = !authors;
      }
      if (heroYear) {
        heroYear.textContent = year;
        heroYear.hidden = !year;
      }
      if (heroSep) {
        heroSep.hidden = !(authors && year);
      }
      if (heroCat) {
        heroCat.textContent = cat;
        heroCat.setAttribute('href', catHref);
        heroCat.hidden = !cat;
      }
      if (heroSummary) heroSummary.textContent = summary;
      if (heroCta) {
        heroCta.setAttribute('href', href);
        heroCta.setAttribute('data-hero-slug', slug);
      }
      if (heroGoodreads) {
        heroGoodreads.setAttribute('href', goodreads);
        heroGoodreads.hidden = !goodreads;
      }
      if (heroBackdrop && backdrop) {
        heroBackdrop.style.backgroundImage = "url('" + backdrop + "')";
      }
      if (heroCoverImg && cover1x) {
        if (Number(cover2xW) > Number(cover1xW)) {
          heroCoverImg.srcset = cover1x + ' ' + cover1xW + 'w, ' + cover2x + ' ' + cover2xW + 'w';
        } else {
          heroCoverImg.removeAttribute('srcset');
        }
        heroCoverImg.src = cover1x;
        heroCoverImg.alt = authors ? 'Cover of ' + title + ' by ' + authors : 'Cover of ' + title;
        if (heroBook3d) sampleSpineColor(heroBook3d);
      }
    }

    picks.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        selectHero(idx, true);
      });
    });

    hero.querySelectorAll('[data-hero-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var step = parseInt(btn.getAttribute('data-hero-step'), 10) || 1;
        selectHero(heroIndex + step, true);
      });
    });

    if (heroCat) {
      heroCat.addEventListener('click', function (event) {
        if (scrollToCategoryHash(heroCat.getAttribute('href'))) {
          event.preventDefault();
        }
      });
    }

    if (heroCta) {
      heroCta.addEventListener('click', function (event) {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (event.detail === 0) return;
        var slug = heroCta.getAttribute('data-hero-slug');
        if (openBookBySlug(slug, heroCta)) {
          event.preventDefault();
        }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Instant Library Search & Filter Toolbar
  // ---------------------------------------------------------------------------
  var toolbar = document.querySelector('[data-book-toolbar]');
  if (toolbar) {
    var searchInput = document.getElementById('book-search');
    var searchWrap = toolbar.querySelector('.book-search-wrap');
    var clearBtn = toolbar.querySelector('[data-book-search-clear]');
    var filterBtns = Array.prototype.slice.call(toolbar.querySelectorAll('[data-book-filter]'));
    var statusEl = document.getElementById('book-filter-status');
    var emptyEl = document.getElementById('book-empty-state');
    var resetBtn = document.querySelector('[data-book-filter-reset]');
    var sections = Array.prototype.slice.call(document.querySelectorAll('[data-book-section]'));
    var activeFilter = 'all';
    var wasFiltered = false;

    // The results sit below the hero and intro: when filtering starts, move the
    // toolbar up under the header so the first results are on screen.
    function revealResults() {
      var top = toolbar.getBoundingClientRect().top - getHeaderRect().bottom - 16;
      if (top <= 0) return;
      window.scrollBy({ top: top, behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    function applyFilters() {
      var query = searchInput ? searchInput.value.trim().toLowerCase() : '';
      var terms = query ? query.split(/\s+/).filter(Boolean) : [];

      if (searchWrap) searchWrap.classList.toggle('has-query', query.length > 0);
      if (clearBtn) clearBtn.hidden = query.length === 0;

      var uniqueSlugs = {};
      var uniqueCount = 0;
      var visibleSectionCount = 0;

      sections.forEach(function (section) {
        var catSlug = section.getAttribute('data-book-section');
        var items = section.querySelectorAll('[data-book-item]');
        var sectionVisible = 0;

        items.forEach(function (item) {
          var matchesFilter =
            activeFilter === 'all' ||
            (activeFilter === 'featured' && item.getAttribute('data-featured') === 'true') ||
            (activeFilter === 'notes' && item.getAttribute('data-has-note') === 'true');

          var matchesSearch = true;
          if (matchesFilter && terms.length) {
            var haystack = item.getAttribute('data-search') || '';
            for (var i = 0; i < terms.length; i++) {
              if (haystack.indexOf(terms[i]) === -1) {
                matchesSearch = false;
                break;
              }
            }
          }

          var visible = matchesFilter && matchesSearch;
          item.hidden = !visible;
          if (visible) {
            sectionVisible++;
            var slug = item.getAttribute('data-slug') || '';
            if (slug && !uniqueSlugs[slug]) {
              uniqueSlugs[slug] = true;
              uniqueCount++;
            }
          }
        });

        section.hidden = sectionVisible === 0;
        if (sectionVisible > 0) visibleSectionCount++;

        var secCountEl = section.querySelector('[data-section-count]');
        if (secCountEl) secCountEl.textContent = String(sectionVisible);
        var secNounEl = section.querySelector('[data-section-noun]');
        if (secNounEl) secNounEl.textContent = sectionVisible === 1 ? 'book' : 'books';
        section.classList.toggle('book-section--compact', sectionVisible <= 2);

        if (nav && catSlug) {
          var navItem = nav.querySelector('[data-nav-cat="' + catSlug + '"]');
          if (navItem) {
            navItem.classList.toggle('is-empty', sectionVisible === 0);
            var navCountEl = navItem.querySelector('[data-nav-count]');
            if (navCountEl) navCountEl.textContent = String(sectionVisible);
          }
        }
      });

      var isFiltered = activeFilter !== 'all' || terms.length > 0;
      if (statusEl) {
        if (!isFiltered) {
          statusEl.textContent = '';
        } else if (uniqueCount === 0) {
          statusEl.textContent = 'No books match';
        } else {
          statusEl.textContent =
            'Showing ' +
            uniqueCount +
            (uniqueCount === 1 ? ' book' : ' books') +
            ' across ' +
            visibleSectionCount +
            (visibleSectionCount === 1 ? ' category' : ' categories');
        }
      }

      if (emptyEl) {
        emptyEl.hidden = uniqueCount > 0;
      }

      refreshNavAfterFilter();
      if (isFiltered && !wasFiltered) revealResults();
      wasFiltered = isFiltered;
    }

    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeFilter = btn.getAttribute('data-book-filter') || 'all';
        filterBtns.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        applyFilters();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', applyFilters);
      searchInput.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && searchInput.value) {
          event.preventDefault();
          searchInput.value = '';
          applyFilters();
        }
      });
    }

    if (clearBtn && searchInput) {
      clearBtn.addEventListener('click', function () {
        searchInput.value = '';
        applyFilters();
        searchInput.focus();
      });
    }

    resetFilters = function () {
      if (searchInput) searchInput.value = '';
      activeFilter = 'all';
      filterBtns.forEach(function (b) {
        var on = b.getAttribute('data-book-filter') === 'all';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      applyFilters();
    };

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        resetFilters();
        if (searchInput) searchInput.focus();
      });
    }

    // Press `/` anywhere on the page to jump to book search
    document.addEventListener('keydown', function (event) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!searchInput) return;
      var modalOpen = document.querySelector('.book-detail-modal.show');
      if (modalOpen) return;
      var tag = (event.target && event.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (event.target && event.target.isContentEditable)) {
        return;
      }
      event.preventDefault();
      searchInput.focus();
    });
  }

  // ---------------------------------------------------------------------------
  // Seamless scroll-to-next-book navigation (book single pages only)
  // ---------------------------------------------------------------------------
  var viewport = document.getElementById('book-viewport');
  if (viewport && viewport.querySelector('.book-pager')) {
    initBookScrollNav(viewport);
  }

  function initBookScrollNav(initialViewport) {
    var THRESHOLD = 120;
    var navReduceMotion = reduceMotion;

    var state = {
      accum: 0,
      direction: null,
      transitioning: false,
      releaseTimer: null
    };

    var cache = {};

    var liveRegion = document.createElement('div');
    liveRegion.className = 'visually-hidden';
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('role', 'status');
    document.body.appendChild(liveRegion);

    var overlayNext = document.createElement('div');
    overlayNext.className = 'book-scrollnav-overlay book-scrollnav-overlay--next';
    overlayNext.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlayNext);

    var overlayPrev = document.createElement('div');
    overlayPrev.className = 'book-scrollnav-overlay book-scrollnav-overlay--prev';
    overlayPrev.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlayPrev);

    function overlayFor(direction) {
      return direction === 'next' ? overlayNext : overlayPrev;
    }

    function resetOverlay(direction) {
      var overlay = overlayFor(direction);
      overlay.classList.remove('is-tracking');
      overlay.style.transform = direction === 'next' ? 'translateY(100%)' : 'translateY(-100%)';
    }

    function parsePage(html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var newViewport = doc.getElementById('book-viewport');
      var descEl = doc.querySelector('meta[name="description"]');
      return {
        viewportHTML: newViewport ? newViewport.innerHTML : null,
        title: doc.title,
        description: descEl ? descEl.getAttribute('content') : ''
      };
    }

    function fetchAndCache(href) {
      if (cache[href]) return Promise.resolve(cache[href]);
      return fetch(href, { credentials: 'same-origin' })
        .then(function (res) {
          if (!res.ok) throw new Error('Fetch failed: ' + res.status);
          return res.text();
        })
        .then(function (html) {
          var parsed = parsePage(html);
          cache[href] = parsed;
          return parsed;
        });
    }

    function prefetch(href) {
      if (!href || cache[href]) return;
      var run = function () {
        fetchAndCache(href).catch(function () {});
      };
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(run, { timeout: 2000 });
      } else {
        setTimeout(run, 300);
      }
    }

    function refresh(viewportEl) {
      state.accum = 0;
      state.direction = null;

      var nextLink = viewportEl.querySelector('.book-pager-card--next');
      var prevLink = viewportEl.querySelector('.book-pager-card--prev');

      overlayNext.innerHTML = '';
      overlayPrev.innerHTML = '';
      if (nextLink) overlayNext.appendChild(nextLink.cloneNode(true));
      if (prevLink) overlayPrev.appendChild(prevLink.cloneNode(true));

      resetOverlay('next');
      resetOverlay('prev');

      if (!navReduceMotion) {
        if (nextLink) prefetch(nextLink.getAttribute('href'));
        if (prevLink) prefetch(prevLink.getAttribute('href'));
      }
    }

    function isAtBottom() {
      return window.innerHeight + Math.round(window.scrollY) >= document.documentElement.scrollHeight - 2;
    }

    function isAtTop() {
      return window.scrollY <= 0;
    }

    function armReleaseTimer() {
      clearTimeout(state.releaseTimer);
      state.releaseTimer = setTimeout(release, 160);
    }

    function release() {
      if (state.transitioning || !state.direction) return;
      if (state.accum < THRESHOLD) snapBack();
    }

    function snapBack() {
      var direction = state.direction;
      state.accum = 0;
      state.direction = null;
      if (direction) resetOverlay(direction);
    }

    function applyProgress(direction, amount) {
      state.direction = direction;
      state.accum = amount;
      var progress = Math.min(1, amount / THRESHOLD);
      var overlay = overlayFor(direction);
      var link = overlay.querySelector('.book-pager-card');
      if (!link) return;

      overlay.classList.add('is-tracking');
      var pct = direction === 'next' ? 100 - progress * 100 : -100 + progress * 100;
      overlay.style.transform = 'translateY(' + pct + '%)';

      if (progress >= 1 && !state.transitioning) {
        triggerTransition(direction, link.getAttribute('href'));
      }
    }

    function handleOverscrollDelta(delta) {
      if (state.transitioning || !delta) return;

      if (delta > 0 && isAtBottom() && overlayNext.querySelector('.book-pager-card')) {
        applyProgress('next', Math.max(0, (state.direction === 'next' ? state.accum : 0) + delta));
        armReleaseTimer();
      } else if (delta < 0 && isAtTop() && overlayPrev.querySelector('.book-pager-card')) {
        applyProgress('prev', Math.max(0, (state.direction === 'prev' ? state.accum : 0) - delta));
        armReleaseTimer();
      } else if (
        state.direction &&
        ((state.direction === 'next' && delta < 0) || (state.direction === 'prev' && delta > 0))
      ) {
        var next = Math.max(0, state.accum - Math.abs(delta));
        if (next === 0) {
          snapBack();
        } else {
          applyProgress(state.direction, next);
          armReleaseTimer();
        }
      }
    }

    if (!navReduceMotion) {
      window.addEventListener('wheel', function (event) {
        handleOverscrollDelta(event.deltaY);
      }, { passive: true });

      var touchStartY = null;
      window.addEventListener('touchstart', function (event) {
        touchStartY = event.touches[0].clientY;
      }, { passive: true });

      window.addEventListener('touchmove', function (event) {
        if (touchStartY === null) return;
        var y = event.touches[0].clientY;
        var delta = touchStartY - y;
        touchStartY = y;
        handleOverscrollDelta(delta);
      }, { passive: true });

      window.addEventListener('touchend', function () {
        touchStartY = null;
        release();
      });
    }

    function triggerTransition(direction, href) {
      if (!href || state.transitioning) return;
      state.transitioning = true;
      clearTimeout(state.releaseTimer);

      fetchAndCache(href)
        .then(function (parsed) {
          if (!parsed || !parsed.viewportHTML) {
            window.location.href = href;
            return;
          }
          applyPage(href, parsed);
        })
        .catch(function () {
          window.location.href = href;
        });
    }

    function announceAndFocus(viewportEl, fallbackTitle) {
      var heading = viewportEl.querySelector('.book-single-title');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      }
      liveRegion.textContent = 'Now viewing: ' + (heading ? heading.textContent : fallbackTitle);
    }

    function applyPage(href, parsed) {
      var viewportEl = document.getElementById('book-viewport');
      viewportEl.innerHTML = parsed.viewportHTML;

      document.title = parsed.title;
      var descEl = document.querySelector('meta[name="description"]');
      if (descEl) descEl.setAttribute('content', parsed.description || '');

      history.pushState({ bookNav: true }, '', href);
      window.scrollTo(0, 0);

      announceAndFocus(viewportEl, parsed.title);
      bindTriggers(viewportEl);
      init3DCovers(viewportEl);

      state.transitioning = false;
      refresh(viewportEl);
    }

    window.addEventListener('popstate', function () {
      var href = window.location.pathname;
      state.transitioning = true;
      fetchAndCache(href)
        .then(function (parsed) {
          state.transitioning = false;
          if (!parsed || !parsed.viewportHTML) return;
          var viewportEl = document.getElementById('book-viewport');
          viewportEl.innerHTML = parsed.viewportHTML;
          document.title = parsed.title;
          var descEl = document.querySelector('meta[name="description"]');
          if (descEl) descEl.setAttribute('content', parsed.description || '');
          window.scrollTo(0, 0);
          announceAndFocus(viewportEl, parsed.title);
          bindTriggers(viewportEl);
          init3DCovers(viewportEl);
          refresh(viewportEl);
        })
        .catch(function () {
          state.transitioning = false;
        });
    });

    refresh(initialViewport);
  }
})();
