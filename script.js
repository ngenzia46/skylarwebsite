// Skylar Solutions - Shared site behavior

const LANGUAGE_STORAGE_KEY = 'language';
const LANGUAGE_CODES = ['en', 'fr'];

function getSavedLanguage() {
  const requested = new URLSearchParams(location.search).get('lang');
  if (LANGUAGE_CODES.includes(requested)) return requested;
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (LANGUAGE_CODES.includes(stored)) return stored;
  } catch {
    // Storage can be disabled by the browser.
  }
  return navigator.languages?.map(code => code.split('-')[0])
    .find(code => LANGUAGE_CODES.includes(code)) || 'en';
}

function resolveTitleVariant(lang) {
  const html = document.documentElement;
  const body = document.body;
  const titleNode = document.querySelector('title');

  const attribute = 'data-title-' + lang;
  const titleByLang = html.getAttribute(attribute) ||
    body.getAttribute(attribute) || titleNode?.getAttribute('data-lang-' + lang);

  return titleByLang || null;
}

function updateDocumentTitle(lang) {
  const nextTitle = resolveTitleVariant(lang);

  if (nextTitle) {
    document.title = nextTitle;
  }
}

function setLanguageVisibility(lang) {
  document.querySelectorAll('[data-lang-en], [data-lang-fr]').forEach((element) => {
    const showInEn = element.hasAttribute('data-lang-en');
    const showInFr = element.hasAttribute('data-lang-fr');
    const isVisible = (lang === 'en' && showInEn) || (lang === 'fr' && showInFr);

    element.hidden = !isVisible;
    element.setAttribute('aria-hidden', String(!isVisible));
  });

  document.querySelectorAll('.language-content').forEach((section) => {
    const isVisible = section.id === `content-${lang}`;
    section.hidden = !isVisible;
    section.setAttribute('aria-hidden', String(!isVisible));
  });
}

function updateLanguageControls(lang) {
  document.querySelectorAll('.language-switcher [data-lang]').forEach((control) => {
    const isActive = control.getAttribute('data-lang') === lang;

    control.classList.toggle('active', isActive);
    control.setAttribute('aria-pressed', String(isActive));

    if (control.tagName === 'BUTTON') {
      control.type = 'button';
    }
  });

  const langToggleButton = document.getElementById('lang-toggle');
  if (langToggleButton) {
    langToggleButton.textContent = lang === 'en' ? 'FR' : 'EN';
    langToggleButton.setAttribute('data-lang', lang);
  }
}

function updateLanguageContent(lang) {
  document.documentElement.setAttribute('lang', lang);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Preserve the language on internal page links when browser storage is unavailable.
    document.querySelectorAll('a[href]').forEach(link => {
      const raw = link.getAttribute('href');
      if (raw.startsWith('#') || link.hasAttribute('download')) return;
      const url = new URL(raw, location.href);
      if (url.origin !== location.origin || !/(\.html|\/)$/.test(url.pathname)) return;
      if (url.searchParams.has('lang') && !link.hasAttribute('data-carried-language')) return;
      url.searchParams.set('lang', lang);
      link.href = url.href;
      link.dataset.carriedLanguage = '';
    });
  }
  document.querySelectorAll('img[data-alt-en][data-alt-fr]').forEach(image => {
    image.alt = image.getAttribute('data-alt-' + lang);
  });
  document.querySelectorAll('header a[data-lang-en][data-lang-fr]').forEach(link => {
    const label = link.getAttribute(`data-lang-${lang}`);
    const text = Array.from(link.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
    if (label && text) text.nodeValue = label + ' ';
  });
  updateDocumentTitle(lang);
  setLanguageVisibility(lang);
  updateLanguageControls(lang);
  updateEnquiryFields(lang);
}

function showFormMessage(form, message, type) {
  let messageElement =
    form.querySelector('.form-message') || document.getElementById('formMessage');

  if (!messageElement) {
    messageElement = document.createElement('div');
    messageElement.className = 'form-message';
    form.appendChild(messageElement);
  }

  const recovery = form.querySelector('#delivery-recovery');
  if (recovery) recovery.hidden = type !== 'error';
  messageElement.textContent = message;
  messageElement.className = `form-message ${type}`;
  messageElement.style.display = 'block';
  messageElement.setAttribute('role', 'status');
  messageElement.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  if (type !== 'pending' && (document.activeElement === document.body ||
      document.activeElement.matches('button[type="submit"]'))) {
    messageElement.focus({ preventScroll: true });
    messageElement.scrollIntoView({ block: 'nearest' });
  }
}

function chooseLanguage(lang) {
  if (!LANGUAGE_CODES.includes(lang)) return;
  const url = new URL(location.href);
  url.searchParams.set('lang', lang);
  history.replaceState(history.state, '', url);
  updateLanguageContent(lang);
}

function setupLanguageControls(initialLanguage) {
  document.querySelectorAll('.language-switcher [data-lang]').forEach((control) => {
    if (control.tagName === 'A') {
      control.setAttribute('role', 'button');
      control.setAttribute('tabindex', '0');
    }

    const changeLanguage = (event) => {
      event.preventDefault();
      chooseLanguage(control.getAttribute('data-lang') || initialLanguage);
    };

    control.addEventListener('click', changeLanguage);
    control.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        changeLanguage(event);
      }
    });
  });

  const langToggleButton = document.getElementById('lang-toggle');
  if (langToggleButton) {
    langToggleButton.addEventListener('click', () => {
      const nextLanguage =
        (langToggleButton.getAttribute('data-lang') || initialLanguage) === 'en'
          ? 'fr'
          : 'en';
      chooseLanguage(nextLanguage);
    });
  }
}

function setupNavigation() {
  const navbarToggle = document.querySelector('.navbar-toggle');
  const mobileNav = document.querySelector('.nav-menu') || document.querySelector('.navbar');

  const servicesToggle = document.querySelector('.services-toggle');
  const dropdown = servicesToggle?.closest('.dropdown');

  function setMenu(open) {
    mobileNav.classList.toggle('active', open);
    navbarToggle.classList.toggle('active', open);
    navbarToggle.setAttribute('aria-expanded', String(open));
    if (!open) {
      dropdown?.classList.remove('active');
      servicesToggle?.setAttribute('aria-expanded', 'false');
      mobileNav.scrollTop = 0;
    }
  }

  if (navbarToggle && mobileNav) {
    navbarToggle.addEventListener('click', () => setMenu(!mobileNav.classList.contains('active')));
    const closeOutside = event => {
      if (mobileNav.classList.contains('active') && !mobileNav.contains(event.target)
        && !navbarToggle.contains(event.target)) setMenu(false);
    };
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('click', closeOutside);
    window.matchMedia('(max-width: 1024px)').addEventListener('change', () => setMenu(false));
    window.addEventListener('pageshow', event => {
      if (event.persisted) setMenu(false);
    });
  }

  servicesToggle?.addEventListener('click', () => {
    const expanded = dropdown.classList.toggle('active');
    servicesToggle.setAttribute('aria-expanded', String(expanded));
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !mobileNav?.classList.contains('active')) return;
    if (dropdown?.classList.contains('active')) {
      dropdown.classList.remove('active');
      servicesToggle.setAttribute('aria-expanded', 'false');
      servicesToggle.focus();
    } else {
      setMenu(false);
      navbarToggle.focus();
    }
  });

  mobileNav?.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]') && mobileNav.classList.contains('active')) {
      navbarToggle?.click();
    }
  });

  const currentPath = window.location.pathname.replace(/\/$/, '') || '/';
  document.querySelectorAll('.navbar a, .nav-menu a').forEach((link) => {
    const href = link.getAttribute('href');

    if (!href || href.startsWith('#') || href.startsWith('http')) {
      return;
    }

    const linkPath = new URL(href, window.location.href).pathname.replace(/\/$/, '') || '/';
    const isIndex = currentPath === '/' && (linkPath === '/' || linkPath.endsWith('/index.html'));
    const isCurrent = linkPath === currentPath || isIndex;

    link.classList.toggle('active', isCurrent);
    if (isCurrent) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

const enquiryTopics = new Map([
  ['ai-consultation', ['AI project consultation', 'Consultation sur un projet IA']],
  ['microsoft365-migration', ['Microsoft 365 migration', 'Migration vers Microsoft 365']],
  ['odoo-implementation', ['Odoo implementation', 'Mise en place d’Odoo']],
  ['consultation', ['Project consultation', 'Échange sur un projet']],
  ['app-development', ['Application development', 'Développement d’applications']],
  ['ai-data-sciences', ['AI and data science', 'IA et science des données']],
  ['cyber-security', ['Cybersecurity', 'Cybersécurité']],
  ['collaboration-solutions', ['Collaboration tools', 'Outils collaboratifs']],
  ['blockchain-nft', ['Blockchain and NFT', 'Blockchain et NFT']],
  ['support', ['IT support', 'Assistance informatique']],
  ['insight-updates', ['Research updates', 'Actualités et études']],
  ['ai-enterprise-solutions', ['Brief on enterprise AI', 'Note sur l’IA en entreprise']],
  ['cybersecurity-practices', ['Brief on cybersecurity practices', 'Note sur la cybersécurité']],
  ['cloud-computing-strategy', ['Brief on cloud strategy', 'Note sur la stratégie cloud']],
  ['digital-transformation-success-stories', ['Digital transformation projects', 'Projets de transformation numérique']],
  ['machine-learning-business-intelligence', ['Machine learning and reporting', 'Apprentissage automatique et reporting']],
  ['software-development-methodologies', ['Software development methods', 'Méthodes de développement logiciel']],
]);

// Edition identifiers and topic pairs come from the links in the published articles.
const fieldEditions = new Map([
  ['drc-inspection-follow-up', ['app-development', 'Inspection follow-up', 'Suivi des inspections']],
  ['senegal-offline-collection', ['app-development', 'Offline field collection', 'Collecte de terrain hors ligne']],
  ['kenya-mpesa-reconciliation', ['ai-data-sciences', 'M-PESA reconciliation', 'Rapprochement des paiements M-PESA']],
  ['togo-multilingual-service-desk', ['ai-data-sciences', 'Multilingual service desk', 'Accueil multilingue']],
  ['ghana-supplier-payment-checks', ['cyber-security', 'Supplier payment checks', 'Vérification des paiements fournisseurs']],
  ['cote-ivoire-purchasing-approvals', ['collaboration-solutions', 'Purchasing approvals', 'Validation des achats']],
  ['uganda-coffee-lot-traceability', ['blockchain-nft', 'Coffee lot traceability', 'Traçabilité des lots de café']],
  ['zambia-depot-recovery-drill', ['support', 'Depot recovery drill', 'Exercice de reprise dans un dépôt']],
]);

function getEnquiryContext() {
  const params = new URLSearchParams(location.search);
  const selectedService = document.getElementById('enquiry-service')?.value;
  if (projectQuestions.has(selectedService)) {
    return { topic: selectedService, labels: enquiryTopics.get(selectedService) };
  }
  const topic = params.get('topic');
  const edition = params.get('edition');
  const fieldExample = fieldEditions.get(edition);
  if (fieldExample && fieldExample[0] === topic) {
    return { topic, edition, labels: fieldExample.slice(1) };
  }
  return { topic: enquiryTopics.has(topic) ? topic : 'general', labels: enquiryTopics.get(topic) };
}

const projectQuestions = new Map([
  ['app-development', ['Which workflow should the application support, and who will use it?', 'Quel processus l’application doit-elle prendre en charge et qui l’utilisera ?']],
  ['ai-data-sciences', ['What decision or task should the pilot improve? Which data is available?', 'Quelle décision ou tâche le pilote doit-il améliorer ? De quelles données disposez-vous ?']],
  ['cyber-security', ['Which systems should the review cover, and what decision will it inform?', 'Quels systèmes la revue doit-elle couvrir et quelle décision doit-elle éclairer ?']],
  ['collaboration-solutions', ['Which tools do you use today and which teams would move first?', 'Quels outils utilisez-vous et quelles équipes participeraient à la première phase ?']],
  ['blockchain-nft', ['What needs to be traced, and which organisations need to verify it?', 'Que souhaitez-vous retracer et quels organismes doivent pouvoir le vérifier ?']],
  ['support', ['Which applications need support and during which hours?', 'Quelles applications nécessitent une assistance et sur quelles plages horaires ?']],
]);

const guideQuestions = new Map([
  ['ai-consultation', ['What task are you testing and which pilot assumption would you like to check?', 'Quelle tâche testez-vous et quelle hypothèse du pilote souhaitez-vous vérifier ?']],
  ['microsoft365-migration', ['How many people are moving and which tools are you replacing?', 'Combien de personnes sont concernées et quels outils souhaitez-vous remplacer ?']],
  ['odoo-implementation', ['Which business process would you move to Odoo first?', 'Quel processus métier souhaitez-vous transférer en premier vers Odoo ?']],
  ['insight-updates', ['Which topics or markets would you like to hear about?', 'Quels sujets ou marchés souhaitez-vous suivre ?']],
]);

const projectTiming = new Map([
  ['', ['To be decided', 'À définir']],
  ['within-1-month', ['Within a month', 'Dans le mois']],
  ['1-3-months', ['In 1 to 3 months', 'Dans 1 à 3 mois']],
  ['later', ['In more than 3 months', 'Dans plus de 3 mois']],
]);

function updateEnquiryFields(lang) {
  const form = document.getElementById('contactForm');
  if (!form) return;
  const index = lang === 'fr' ? 1 : 0;
  const { topic, labels } = getEnquiryContext();
  const select = form.querySelector('#enquiry-service');
  const originalTopic = new URLSearchParams(location.search).get('topic');
  // An article or service link already specifies the subject of the enquiry.
  const offerChoice = !enquiryTopics.has(originalTopic) || originalTopic === 'consultation';
  if (select) {
    const selected = select.value;
    if (offerChoice) {
      select.replaceChildren(new Option(index ? 'À préciser ensemble' : 'Help me choose', ''));
      for (const service of projectQuestions.keys()) {
        select.add(new Option(enquiryTopics.get(service)[index], service));
      }
      select.value = selected;
    }
    select.closest('.form-group').hidden = !offerChoice;
  }
  const timeline = form.querySelector('#timeline');
  if (timeline) {
    const current = timeline.value;
    timeline.replaceChildren(...Array.from(projectTiming, ([value, names]) => new Option(names[index], value)));
    timeline.value = current;
    timeline.closest('.form-group').hidden = !projectQuestions.has(topic)
      && !['general', 'consultation', 'ai-consultation', 'microsoft365-migration', 'odoo-implementation'].includes(topic);
    timeline.disabled = timeline.closest('.form-group').hidden;
  }
  const subject = form.elements.subject;
  const suggested = labels?.[index] || '';
  if (subject.value === subject.defaultValue) subject.value = suggested;
  subject.defaultValue = suggested;

  const hint = document.getElementById('message-hint')?.querySelector(`[data-lang-${lang}]`);
  if (hint) {
    hint.dataset.original ??= hint.textContent;
    const questions = projectQuestions.get(topic) || guideQuestions.get(topic);
    hint.textContent = questions?.[index] || hint.dataset.original;
  }
}

function setupEnquiryRecovery(form) {
  const recovery = form.querySelector('#delivery-recovery');
  if (!recovery) return;
  const manual = recovery.querySelector('.manual-copy');
  const status = recovery.querySelector('.copy-status');
  const field = manual.querySelector('textarea');
  recovery.querySelector('button').addEventListener('click', async () => {
    const lines = ['subject', 'message', 'name', 'email', 'phone', 'company']
      .map(name => form.elements.namedItem(name).value.trim()).filter(Boolean);
    const timeline = form.elements.timeline;
    if (timeline?.value && !timeline.disabled) {
      const prefix = document.documentElement.lang === 'fr' ? 'Démarrage souhaité' : 'Preferred start';
      lines.push(prefix + ' — ' + timeline.selectedOptions[0].text);
    }
    const content = lines.join('\n\n');
    try {
      await navigator.clipboard.writeText(content);
      status.textContent = document.documentElement.lang === 'fr' ? 'Demande copiée.' : 'Enquiry copied.';
    } catch {
      manual.hidden = false;
      field.value = content;
      field.focus();
      field.select();
    }
  });
  function clearCopy() {
    manual.hidden = true;
    field.value = '';
    status.textContent = '';
  }
  form.addEventListener('input', clearCopy);
  form.addEventListener('reset', clearCopy);
}

function setupContactForm() {
  const contactForm = document.querySelector('.contact-form');
  if (!contactForm) {
    return;
  }

  setupEnquiryRecovery(contactForm);
  contactForm.querySelector('#enquiry-service')?.addEventListener('change', () => {
    updateEnquiryFields(document.documentElement.lang);
  });
  contactForm.addEventListener('input', event => event.target.setCustomValidity?.(''));
  let sending = false;
  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (sending) return;
    for (const field of contactForm.querySelectorAll('[required]')) {
      if (field.type !== 'checkbox' && !field.value.trim()) {
        field.setCustomValidity(document.documentElement.lang === 'fr'
          ? 'Veuillez renseigner ce champ.' : 'Please complete this field.');
      }
    }
    if (!contactForm.reportValidity()) return;

    sending = true;
    const formData = new FormData(contactForm);
    const { topic, edition } = getEnquiryContext();
    const language = document.documentElement.lang;
    if (!formData.get('timeline')) formData.delete('timeline');
    formData.set('topic', topic);
    formData.set('reply_language', language);
    if (edition) formData.set('article', edition);
    let editedDuringSend = false;
    const markEdited = () => { editedDuringSend = true; };
    contactForm.addEventListener('input', markEdited);
    const submitButtons = contactForm.querySelectorAll('button[type="submit"]');
    submitButtons.forEach(button => { button.disabled = true; });
    contactForm.setAttribute('aria-busy', 'true');
    showFormMessage(contactForm, document.documentElement.lang === 'fr'
      ? 'Envoi en cours…' : 'Sending…', 'pending');

    function fail(reason) {
      const fr = document.documentElement.lang === 'fr';
      const messages = {
        rejected: fr
          ? 'Envoi refusé. Vérifiez vos coordonnées ou envoyez votre demande par courriel.'
          : 'Submission declined. Check your details or send your enquiry by email.',
        busy: fr
          ? 'Trop de tentatives. Veuillez réessayer plus tard ou nous écrire par courriel.'
          : 'Too many attempts. Please try again later or send your enquiry by email.',
      };
      const fallback = fr
        ? 'Envoi non confirmé. Votre texte est conservé. Vous pouvez réessayer ou nous écrire par courriel.'
        : 'Delivery is unconfirmed. Your text is still here. You can retry or contact us by email.';
      showFormMessage(contactForm, messages[reason] || fallback, 'error');
      contactForm.dispatchEvent(new CustomEvent('enquiry-failed', {
        bubbles: true,
        detail: { reason, language },
      }));
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(contactForm.action, {
        method: 'POST',
        signal: controller.signal,
        body: formData,
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        if (response.status === 429) fail('busy');
        else fail(response.status >= 500 ? 'unavailable' : 'rejected');
        return;
      }
      // A proxy or challenge can return HTML with a 200 status. Keep the
      // enquiry until the submission endpoint confirms it in JSON.
      const data = await response.json();
      const confirmed = data?.ok === true || (typeof data?.next === 'string' && data.next.length > 0);
      if (!confirmed || data.ok === false || data.error || data.errors?.length) {
        fail('unconfirmed');
        return;
      }
      showFormMessage(
        contactForm,
        editedDuringSend
          ? (document.documentElement.lang === 'fr'
            ? 'Message envoyé. Vos modifications ultérieures sont conservées ci-dessous et restent à envoyer.'
            : 'Message sent. Your later edits are still in the form and have not been sent.')
          : (document.documentElement.lang === 'fr'
            ? 'Merci pour votre message. Nous reviendrons vers vous sous peu.'
            : 'Thank you for your message. We will get back to you shortly.'),
        'success'
      );
      if (!editedDuringSend) {
        contactForm.reset();
        updateEnquiryFields(document.documentElement.lang);
      }
      contactForm.dispatchEvent(new CustomEvent('enquiry-sent', {
        bubbles: true,
        detail: { topic, edition, language },
      }));
    } catch (error) {
      fail(error.name === 'AbortError' ? 'timeout' : error.name === 'SyntaxError' ? 'unconfirmed' : 'network');
    } finally {
      contactForm.removeEventListener('input', markEdited);
      window.clearTimeout(timeout);
      sending = false;
      contactForm.removeAttribute('aria-busy');
      submitButtons.forEach(button => { button.disabled = false; });
    }
  });
}

function setupHoverTransitions() {
  document
    .querySelectorAll('.btn, .service-card, .blog-card, .testimonial-card')
    .forEach((element) => {
      element.addEventListener('mouseenter', () => {
        element.style.transition = 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
      });

      element.addEventListener('mouseleave', () => {
        element.style.transition = 'all 0.3s ease';
      });
    });
}

function setupBackToTopButton() {
  const backToTopButton = document.querySelector('.back-to-top');

  if (!backToTopButton) {
    return () => {};
  }

  const updateBackToTopButton = () => {
    backToTopButton.classList.toggle('visible', window.pageYOffset > 300);
  };

  backToTopButton.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  return updateBackToTopButton;
}

function setupReveal() {
  const animateElements = document.querySelectorAll('.animate');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if ('IntersectionObserver' in window && !motion.matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('awaiting-reveal');
          observer.unobserve(entry.target);
        }
      });
    });
    animateElements.forEach(element => {
      element.classList.add('awaiting-reveal');
      observer.observe(element);
    });
  }
}

function setupTestimonials() {
  const testimonialSlider = document.querySelector('.testimonial-slider');
  if (!testimonialSlider) {
    return;
  }

  const testimonials = testimonialSlider.querySelectorAll('.testimonial');
  const prevButton = testimonialSlider.querySelector('.slider-prev');
  const nextButton = testimonialSlider.querySelector('.slider-next');
  let currentIndex = 0;

  const showTestimonial = (index) => {
    testimonials.forEach((testimonial, testimonialIndex) => {
      testimonial.classList.toggle('active', testimonialIndex === index);
    });
  };

  showTestimonial(currentIndex);

  if (nextButton) {
    nextButton.addEventListener('click', () => {
      currentIndex = (currentIndex + 1) % testimonials.length;
      showTestimonial(currentIndex);
    });
  }

  if (prevButton) {
    prevButton.addEventListener('click', () => {
      currentIndex = (currentIndex - 1 + testimonials.length) % testimonials.length;
      showTestimonial(currentIndex);
    });
  }

  if (testimonials.length > 1) {
    window.setInterval(() => {
      currentIndex = (currentIndex + 1) % testimonials.length;
      showTestimonial(currentIndex);
    }, 5000);
  }
}

function setupFaqItems() {
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach((item) => {
    const question = item.querySelector('.faq-question');
    const answer = item.querySelector('.faq-answer');

    if (!question || !answer) {
      return;
    }

    answer.id ||= 'faq-answer-' + Array.from(faqItems).indexOf(item);
    question.setAttribute('aria-controls', answer.id);
    question.setAttribute('aria-expanded', String(item.classList.contains('active')));
    answer.hidden = !item.classList.contains('active');
    question.setAttribute('role', 'button');
    question.setAttribute('tabindex', '0');

    const toggleItem = () => {
      const isActive = item.classList.contains('active');

      faqItems.forEach((otherItem) => {
        if (otherItem !== item) {
          otherItem.classList.remove('active');
          const otherAnswer = otherItem.querySelector('.faq-answer');
          if (otherAnswer) {
            otherAnswer.hidden = true;
            otherItem.querySelector('.faq-question').setAttribute('aria-expanded', 'false');
          }
        }
      });

      item.classList.toggle('active', !isActive);
      question.setAttribute('aria-expanded', String(!isActive));
      answer.hidden = isActive;
      answer.style.maxHeight = isActive ? '0' : 'none';
    };

    question.addEventListener('click', toggleItem);
    question.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleItem();
      }
    });
  });
}

function setupBlogFilters() {
  const filterButtons = document.querySelectorAll('.filter-btn');
  const blogCards = document.querySelectorAll('.blog-card[data-category]');

  const search = document.querySelector('#archive-query');
  if (!filterButtons.length || !search) return;

  const reset = document.querySelector('#archive-reset');
  const count = document.querySelector('#archive-count');
  let category = 'all';
  const normalise = value => value.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const index = Array.from(blogCards, card => ({
    card,
    words: normalise(card.textContent),
  }));

  function filterArchive() {
    const terms = normalise(search.value).split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const { card, words } of index) {
      const visible = (category === 'all' || card.dataset.category === category)
        && terms.every(term => words.includes(term));
      card.hidden = !visible;
      if (visible) matches++;
    }
    filterButtons.forEach(button => {
      const selected = button.dataset.filter === category;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    const fr = document.documentElement.lang === 'fr';
    const plural = matches === 1 ? '' : 's';
    count.textContent = matches === 0
      ? (fr ? 'Aucun article trouvé.' : 'No articles found.')
      : matches + ' article' + plural;
    reset.hidden = category === 'all' && !search.value;
  }

  filterButtons.forEach(button => button.addEventListener('click', () => {
    category = button.dataset.filter;
    filterArchive();
  }));
  search.addEventListener('input', filterArchive);
  reset.addEventListener('click', () => {
    search.value = '';
    category = 'all';
    filterArchive();
    search.focus();
  });
  new MutationObserver(filterArchive).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang'],
  });
  search.closest('.archive-search').hidden = false;
  count.closest('.archive-feedback').hidden = false;
  filterArchive();
}

document.addEventListener('DOMContentLoaded', () => {
  const initialLanguage = getSavedLanguage();
  setupLanguageControls(initialLanguage);
  updateLanguageContent(initialLanguage);
  setupNavigation();
  setupContactForm();
  setupHoverTransitions();
  setupTestimonials();
  setupFaqItems();
  setupBlogFilters();
  const printGuide = document.querySelector('.guide-print');
  if (printGuide) {
    printGuide.hidden = false;
    printGuide.addEventListener('click', () => window.print());
  }

  setupReveal();
  const updateBackToTopButton = setupBackToTopButton();

  updateBackToTopButton();

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) {
      return;
    }

    ticking = true;
    window.requestAnimationFrame(() => {
      updateBackToTopButton();
      ticking = false;
    });
  });
});
