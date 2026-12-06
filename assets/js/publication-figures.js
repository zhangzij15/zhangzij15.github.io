// Enhance full-size figure links with a native, keyboard-accessible modal with captions and gallery navigation.
(() => {
  'use strict';

  const viewer = document.getElementById('publication-figure-viewer');
  if (!viewer || typeof viewer.showModal !== 'function') return;

  const stage = viewer.querySelector('.figure-viewer__stage');
  const image = viewer.querySelector('.figure-viewer__image');
  const title = viewer.querySelector('.figure-viewer__title');
  const caption = viewer.querySelector('.figure-viewer__caption');
  const status = viewer.querySelector('.figure-viewer__status');
  const closeButton = viewer.querySelector('.figure-viewer__close');
  const allLinks = Array.from(document.querySelectorAll('.publication-image-link'));
  let opener = null;
  let pressedOnBackdrop = false;
  let galleryLinks = [];
  let galleryIndex = -1;

  allLinks.forEach(link => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', viewer.id);
  });

  function getVisibleLinks() {
    return allLinks.filter(link => {
      const entry = link.closest('.publication-entry');
      const section = link.closest('.publication-section');
      return (!entry || !entry.hidden) && (!section || !section.hidden);
    });
  }

  function buildCaption(link, thumbnail) {
    const textWrap = document.createElement('div');
    textWrap.className = 'figure-viewer__caption-text';
    const sourceCaption = link.closest('figure') && link.closest('figure').querySelector('figcaption');
    const sourceAnchor = sourceCaption && sourceCaption.querySelector('a');
    const description = ((sourceAnchor && sourceAnchor.getAttribute('title')) || thumbnail.alt || '').trim();

    if (description) {
      textWrap.append(document.createTextNode(description));
    }
    if (sourceCaption) {
      if (description) textWrap.append(document.createTextNode(' · '));
      sourceCaption.childNodes.forEach(node => {
        const clone = node.cloneNode(true);
        if (clone.nodeType === 1 && clone.tagName === 'A') {
          clone.removeAttribute('title');
          clone.target = '_blank';
          clone.rel = 'noopener';
        }
        textWrap.append(clone);
      });
    }

    const nodes = [textWrap];
    if (galleryLinks.length > 1) {
      const nav = document.createElement('nav');
      nav.className = 'figure-viewer__nav';
      nav.setAttribute('aria-label', 'Figure navigation');
      nav.innerHTML =
        '<button type="button" class="figure-viewer__step" data-dir="-1" aria-label="Previous figure">‹ Prev</button>' +
        '<span class="figure-viewer__counter" aria-live="polite" aria-atomic="true"></span>' +
        '<button type="button" class="figure-viewer__step" data-dir="1" aria-label="Next figure">Next ›</button>';
      const [prevBtn, counter, nextBtn] = nav.children;
      prevBtn.disabled = galleryIndex <= 0;
      nextBtn.disabled = galleryIndex >= galleryLinks.length - 1;
      counter.textContent = `${galleryIndex + 1} / ${galleryLinks.length}`;
      prevBtn.addEventListener('click', () => stepGallery(-1, prevBtn));
      nextBtn.addEventListener('click', () => stepGallery(1, nextBtn));
      nodes.push(nav);
    }
    return nodes;
  }

  function showFigure(link, preserveFocusTarget) {
    const thumbnail = link && link.querySelector('img');
    if (!thumbnail) return;
    opener = link;
    const paper = link.closest('.publication-entry');
    const paperTitle = paper && paper.querySelector('.publication-title');
    title.textContent = paperTitle ? paperTitle.textContent.trim() : 'Publication figure';
    caption.replaceChildren(...buildCaption(link, thumbnail));

    viewer.dispatchEvent(new CustomEvent('viewer:reset-zoom'));
    status.textContent = 'Loading figure…';
    status.hidden = false;
    image.hidden = true;
    image.alt = thumbnail.alt;
    image.src = link.href;

    if (preserveFocusTarget) {
      const dir = preserveFocusTarget.dataset.dir;
      const replacement = viewer.querySelector(`.figure-viewer__step[data-dir="${dir}"]`);
      const fallback = viewer.querySelector(`.figure-viewer__step[data-dir="${dir === '-1' ? '1' : '-1'}"]`);
      if (replacement && !replacement.disabled) replacement.focus();
      else if (fallback && !fallback.disabled) fallback.focus();
    }
  }

  function stepGallery(delta, triggerButton) {
    if (!viewer.open || galleryLinks.length <= 1) return;
    const nextIndex = galleryIndex + delta;
    if (nextIndex < 0 || nextIndex >= galleryLinks.length) return;
    galleryIndex = nextIndex;
    showFigure(galleryLinks[galleryIndex], triggerButton || null);
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('.publication-image-link');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const thumbnail = link.querySelector('img');
    if (!thumbnail || viewer.open) return;
    event.preventDefault();

    galleryLinks = getVisibleLinks();
    galleryIndex = galleryLinks.indexOf(link);
    if (galleryIndex === -1) {
      galleryLinks = [link];
      galleryIndex = 0;
    }

    document.documentElement.classList.add('figure-viewer-open');
    viewer.showModal();
    showFigure(link, null);
  });

  image.addEventListener('load', () => {
    if (!viewer.open) return;
    status.hidden = true;
    image.hidden = false;
  });

  image.addEventListener('error', () => {
    if (!viewer.open) return;
    image.hidden = true;
    status.textContent = 'The figure could not be loaded. Please close this window and try again.';
    status.hidden = false;
  });

  closeButton.addEventListener('click', () => viewer.close());

  // Keyboard navigation: Tab trapping + Left/Right gallery stepping when not zoomed.
  viewer.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      const controls = viewer.querySelectorAll('button:not([disabled]), a[href]');
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        !(stage && stage.classList.contains('is-enlarged'))) {
      const activeTag = document.activeElement && document.activeElement.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (galleryLinks.length > 1) {
        event.preventDefault();
        stepGallery(event.key === 'ArrowLeft' ? -1 : 1, null);
      }
    }
  });

  const isOutside = event => {
    const bounds = viewer.getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX > bounds.right ||
           event.clientY < bounds.top || event.clientY > bounds.bottom;
  };
  viewer.addEventListener('pointerdown', event => {
    pressedOnBackdrop = isOutside(event);
  });
  viewer.addEventListener('click', event => {
    if (pressedOnBackdrop && isOutside(event)) viewer.close();
    pressedOnBackdrop = false;
  });

  // Native Escape cancellation also emits close, so every exit follows this path.
  viewer.addEventListener('close', () => {
    if (viewer.open) return;
    document.documentElement.classList.remove('figure-viewer-open');
    image.removeAttribute('src');
    image.alt = '';
    galleryLinks = [];
    galleryIndex = -1;
    pressedOnBackdrop = false;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
})();
