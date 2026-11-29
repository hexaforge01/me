(() => {
  'use strict';

  const body = document.body;
  const menuToggle = document.querySelector('.menu-toggle');
  const navigation = document.getElementById('site-nav');
  const navLinks = [...document.querySelectorAll('.site-nav a')];
  const mobileMenu = window.matchMedia('(max-width: 760px)');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.documentElement.classList.add('js');

  const menuIsOpen = () => mobileMenu.matches && body.classList.contains('menu-open');

  const setMenuOpen = (open, restoreFocus = false) => {
    const isOpen = Boolean(open && mobileMenu.matches);
    body.classList.toggle('menu-open', isOpen);
    menuToggle?.setAttribute('aria-expanded', String(isOpen));
    menuToggle?.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
    if (navigation) navigation.inert = mobileMenu.matches && !isOpen;
    if (restoreFocus) menuToggle?.focus();
  };

  menuToggle?.addEventListener('click', () => setMenuOpen(!menuIsOpen()));
  navLinks.forEach((link) => link.addEventListener('click', (event) => {
    const wasOpen = menuIsOpen();
    setMenuOpen(false);
    if (!wasOpen) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    window.history.pushState(null, '', link.hash);
    target.scrollIntoView({ behavior: motionPreference.matches ? 'instant' : 'smooth' });
    const focusTarget = target?.querySelector('h1, h2, h3') || target;
    if (focusTarget) {
      if (!focusTarget.hasAttribute('tabindex')) focusTarget.setAttribute('tabindex', '-1');
      focusTarget.focus({ preventScroll: true });
    }
  }));
  mobileMenu.addEventListener('change', () => setMenuOpen(false));
  setMenuOpen(false);

  document.addEventListener('keydown', (event) => {
    if (!menuIsOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setMenuOpen(false, true);
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = [...navLinks, menuToggle].filter((element) => (
      element && !element.hasAttribute('disabled') && element.getClientRects().length > 0
    ));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (!focusable.includes(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const header = document.querySelector('.site-header');
  const progress = document.querySelector('.scroll-progress');
  const sectionLinks = [...document.querySelectorAll('[data-section]')];
  const sections = [...new Set(sectionLinks.map((link) => (
    document.getElementById(link.dataset.section)
  )).filter(Boolean))].sort((a, b) => (
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  ));
  let currentSection = null;

  const updateActiveSection = () => {
    if (!sections.length) return;
    const guide = window.innerHeight * 0.32;
    let selected = null;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= guide) selected = section;
    }
    const pageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
    if (pageBottom) selected = sections[sections.length - 1];
    const selectedId = selected?.id || '';
    if (selectedId === currentSection) return;
    currentSection = selectedId;
    sectionLinks.forEach((link) => {
      if (link.dataset.section === currentSection) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };

  const updateScroll = () => {
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    const fraction = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0;
    header?.classList.toggle('is-scrolled', window.scrollY > 16);
    progress?.style.setProperty('--scroll-progress', String(fraction));
    updateActiveSection();
  };

  let scrollFrame = null;
  const scheduleScrollUpdate = () => {
    if (scrollFrame !== null) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = null;
      updateScroll();
    });
  };
  window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
  window.addEventListener('resize', scheduleScrollUpdate, { passive: true });
  window.addEventListener('hashchange', scheduleScrollUpdate);

  if ('IntersectionObserver' in window && sections.length) {
    const sectionObserver = new IntersectionObserver(updateActiveSection, {
      rootMargin: '-15% 0px -65% 0px',
      threshold: 0,
    });
    sections.forEach((section) => sectionObserver.observe(section));
  }
  updateScroll();

  const revealItems = [...document.querySelectorAll('.reveal')];
  let revealObserver = null;

  const revealAll = () => {
    revealObserver?.disconnect();
    revealItems.forEach((item) => {
      item.classList.remove('reveal-pending');
      item.classList.add('is-visible');
    });
  };

  const updateMotion = () => {
    body.classList.toggle('reduced-motion', motionPreference.matches);
    if (motionPreference.matches) revealAll();
  };
  motionPreference.addEventListener('change', updateMotion);
  updateMotion();

  if (!motionPreference.matches && 'IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove('reveal-pending');
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });

    revealItems.forEach((item) => {
      if (item.getBoundingClientRect().top >= window.innerHeight) {
        item.classList.add('reveal-pending');
        revealObserver.observe(item);
      } else {
        item.classList.add('is-visible');
      }
    });
  } else {
    revealAll();
  }

  const localTime = document.getElementById('local-time');
  const year = document.getElementById('year');
  const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const yearFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent', year: 'numeric',
  });
  const updateClock = () => {
    const now = new Date();
    if (localTime) localTime.textContent = timeFormat.format(now);
    if (year) year.textContent = yearFormat.format(now);
  };

  let clockTimer = null;
  const updateVisibility = () => {
    body.classList.toggle('page-hidden', document.hidden);
    window.clearInterval(clockTimer);
    if (!document.hidden) {
      updateClock();
      scheduleScrollUpdate();
      clockTimer = window.setInterval(updateClock, 60_000);
    }
  };
  document.addEventListener('visibilitychange', updateVisibility);
  updateClock();
  updateVisibility();
})();
