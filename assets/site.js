/* West Hollywood College Preparatory School — shared site script.
   Each page is a real HTML file now, so there is no client-side router. */
(function () {
  'use strict';

  /* Old bookmarks like /#calendar or /?p=... from the single-page version: send to the real page. */
  var ROUTES = ["about", "accessibility", "admissions", "after-school", "calendar", "careers", "contact", "early-childhood", "elementary", "giving", "home", "individual", "international", "middle-high", "mission", "parents", "principals-message", "privacy", "programs", "students", "terms", "transcripts", "tutoring"];
  var SHEET_URL = "https://script.google.com/macros/s/AKfycbxJmwCwu1NM00LCD87KhHaC608bkLGOoXIZK-ZNzmGt0DYXbrO9MFa7IINx9oaTvTSHiw/exec";  // Google Apps Script web app (set in build.py); empty = off
  var h = location.hash.replace(/^#\/?/, '');
  if (h === 'k-elementary') h = 'elementary';  // route was renamed
  if (h && h !== 'app' && ROUTES.indexOf(h) !== -1) {
    location.replace(h === 'home' ? '/' : '/' + h);
    return;
  }

  /* Masthead shadow on scroll */
  var masthead = document.getElementById('masthead');
  if (masthead) {
    window.addEventListener('scroll', function () {
      masthead.classList.toggle('scrolled', window.scrollY > 8);
    }, { passive: true });
  }

  /* Mobile menu */
  var burger = document.getElementById('burger');
  var mobnav = document.getElementById('mobnav');
  if (burger && mobnav) {
    burger.addEventListener('click', function () {
      var open = mobnav.classList.toggle('open');
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
    });
  }

  /* Hero slideshow (home page only) */
  // Which slides show today (Los Angeles date):
  //   data-from / data-until or data-when="MM-DD:MM-DD,MM-DD:MM-DD" limit a slide to those dates;
  //   data-group="program" slides take turns: one in-season program slide shows at a time;
  //   dots are made for whatever is left.
  (function () {
    var box = document.getElementById('heroSlides');
    if (!box) return;
    var la = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    var pad = function (n) { return ('0' + n).slice(-2); };
    var md = pad(la.getMonth() + 1) + '-' + pad(la.getDate());
    var today = la.getFullYear() + '-' + md;
    var inSeason = function (s) {
      var when = s.getAttribute('data-when');
      if (!when && s.getAttribute('data-from')) when = s.getAttribute('data-from') + ':' + s.getAttribute('data-until');
      if (!when) return true;
      return when.split(',').some(function (r) { var x = r.split(':'); return md >= x[0] && md <= x[1]; });
    };
    var drop = function (s) { s.parentNode.removeChild(s); };
    var slides = Array.prototype.slice.call(box.querySelectorAll('.hero-slide'));
    var programs = [], fallback = null;
    slides.forEach(function (s) {
      if (s.getAttribute('data-group') === 'program') {
        if (s.hasAttribute('data-fallback')) fallback = s;
        else if (inSeason(s)) programs.push(s); else drop(s);
      } else if (!inSeason(s)) drop(s);
    });
    // When several program slides are in season, they take turns week by week.
    if (programs.length) {
      var week = Math.floor(Date.UTC(la.getFullYear(), la.getMonth(), la.getDate()) / 6048e5);
      var keep = programs[week % programs.length];
      programs.forEach(function (s) { if (s !== keep) drop(s); });
      if (fallback) drop(fallback);
    }
    Array.prototype.forEach.call(box.querySelectorAll('[data-year]'), function (el) { el.textContent = la.getFullYear(); });
    var ind = document.getElementById('heroInd');
    if (ind) {
      ind.innerHTML = '';
      Array.prototype.forEach.call(box.querySelectorAll('.hero-slide'), function (s, i) {
        var bt = document.createElement('button'); bt.type = 'button'; bt.setAttribute('aria-label', 'Slide ' + (i + 1));
        if (i === 0) bt.className = 'active';
        ind.appendChild(bt);
      });
    }
  })();
  var slides = document.querySelectorAll('#heroSlides .hero-slide');
  var dots = document.querySelectorAll('#heroInd button');
  var hero = document.querySelector('.hero');
  var current = 0, timer = null;
  function goSlide(n, manual) {
    if (!slides.length) return;
    slides[current].classList.remove('active');
    if (dots[current]) dots[current].classList.remove('active');
    current = n % slides.length;
    slides[current].classList.add('active');
    if (dots[current]) dots[current].classList.add('active');
    // A slide with its own words (like the toy drive) hides the usual welcome text while it shows.
    var own = slides[current].classList.contains('hero-slide--own');
    if (hero) hero.classList.toggle('hero--own', own);
    if (hero) hero.classList.toggle('hero--dark', own && slides[current].classList.contains('is-dark'));
    Array.prototype.forEach.call(slides, function (s, i) { if (s.classList.contains('hero-slide--own')) { s.setAttribute('aria-hidden', i === current ? 'false' : 'true'); if (i === current) s.removeAttribute('inert'); else s.setAttribute('inert', ''); } });
    restart();
  }
  // Each slide shows for 6.5 seconds; data-hold="2" keeps one up twice as long (the toy drive).
  function restart() {
    if (timer) clearTimeout(timer);
    var hold = +(slides[current].getAttribute('data-hold') || 1);
    timer = setTimeout(function () { goSlide(current + 1); }, 6500 * hold);
  }
  if (slides.length) {
    dots.forEach(function (b, i) { b.addEventListener('click', function () { goSlide(i, true); }); });
    restart();
  }

  /* Toy drive slide: a gift jumps, pops its lid and sparkles when the mouse goes over it (or it's tapped) */
  var giftArt = document.querySelector('.toy-gifts');
  if (giftArt) {
    var popGift = function (g) {
      if (g.classList.contains('pop')) return;
      var key = (g.getAttribute('class').match(/\bg\d\b/) || [''])[0];
      var moving = [g];
      if (key === 'g2') { var top = giftArt.querySelector('.gift.g1'); if (top) moving.push(top); }   // the bottom box carries the one stacked on it
      var burst = giftArt.querySelector('.burst.b-' + key);
      moving.forEach(function (m) { m.classList.add('pop'); });
      if (burst) burst.classList.add('pop');
      setTimeout(function () { moving.forEach(function (m) { m.classList.remove('pop'); }); if (burst) burst.classList.remove('pop'); }, 950);
    };
    var onGift = function (e) { var g = e.target.closest && e.target.closest('.gift'); if (g) popGift(g); };
    giftArt.addEventListener('pointerover', onGift);
    giftArt.addEventListener('click', onGift);
  }

  /* "How did you hear about us?": show the details box for referrals and Other */
  document.querySelectorAll('select[data-more]').forEach(function (sel) {
    var wrap = document.getElementById(sel.getAttribute('data-more'));
    if (!wrap) return;
    var update = function () {
      wrap.hidden = !/referral|other/i.test(sel.value);
      if (wrap.hidden) wrap.querySelector('input').value = '';
    };
    sel.addEventListener('change', update);
    sel.form.addEventListener('reset', function () { setTimeout(update, 0); });
  });

  /* Copy each inquiry into the school's Google Sheet (fire-and-forget; Formspree email still sends) */
  function sendToSheet(form, type) {
    if (!SHEET_URL) return;
    var p = new URLSearchParams();
    new FormData(form).forEach(function (v, k) { if (k.charAt(0) !== '_') p.append(k, v); });
    if (!p.has('newsletter_opt_in')) p.append('newsletter_opt_in', 'No');
    p.append('form', type);
    p.append('page', location.pathname);
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(SHEET_URL, p))) {
        fetch(SHEET_URL, { method: 'POST', mode: 'no-cors', body: p, keepalive: true });
      }
    } catch (err) { /* never block the form */ }
  }

  /* Forms (Formspree) */
  document.addEventListener('submit', async function (e) {
    var form = e.target;
    if (form.id !== 'contact-form' && form.id !== 'admissions-form') return;
    e.preventDefault();
    var isAdm = form.id === 'admissions-form';
    if (!form.querySelector('[name="_gotcha"]').value) sendToSheet(form, isAdm ? 'Admissions' : 'Contact');
    var btn = form.querySelector('[type="submit"]');
    var status = document.getElementById(isAdm ? 'admissions-status' : 'contact-status');
    var idle = isAdm ? 'Submit Inquiry' : 'Send Message';
    btn.disabled = true;
    btn.textContent = 'Sending…';
    status.className = 'form-status';
    try {
      var res = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) throw new Error();
      status.textContent = isAdm
        ? "Thank you for your inquiry. We'll be in touch within 1–2 business days."
        : "Thank you for reaching out. We'll be in touch within 1–2 business days.";
      status.className = 'form-status ok';
      form.reset();
    } catch (err) {
      status.textContent = 'Something went wrong. Please call us at (323) 822-7900.';
      status.className = 'form-status err';
    }
    btn.disabled = false;
    btn.textContent = idle;
  });
})();

/* Gentle reveal: section headings and blocks fade up as they scroll into view. Off for reduced motion. */
(function(){
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var els = document.querySelectorAll('main .sec .wrap > *, .sec .wrap > .eyebrow, .sec .wrap > .h2');
  if (!els.length) return;
  document.documentElement.classList.add('js-reveal');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach(function (el, i) {
    var r = el.getBoundingClientRect();
    if (r.top < innerHeight) return;           // already on screen: never hide it
    el.classList.add('rv');
    io.observe(el);
  });
})();

/* match the top bounce to whatever sits at the very top (navy bar on wide screens, white header otherwise) */
(function(){var t=document.querySelector('.topbar');function f(){document.documentElement.style.setProperty('--edge-top',t&&t.offsetHeight?'var(--navy-deep)':'var(--paper)')}f();addEventListener('resize',f)})();

/* lazy photos fade in once loaded instead of popping in */
(function(){document.querySelectorAll('main img[loading="lazy"]').forEach(function(i){if(i.complete&&i.naturalWidth)return;i.classList.add('fade');function d(){i.classList.add('in')}i.addEventListener('load',d,{once:true});i.addEventListener('error',d,{once:true})})})();

/* phones: footer link groups fold open on tap */
(function(){var mq=matchMedia('(max-width:600px)');document.querySelectorAll('.foot-col h2').forEach(function(h){var c=h.parentNode;function sync(){if(mq.matches){h.setAttribute('role','button');h.tabIndex=0;h.setAttribute('aria-expanded',c.classList.contains('open')?'true':'false')}else{h.removeAttribute('role');h.removeAttribute('tabindex');h.removeAttribute('aria-expanded')}}function t(){if(!mq.matches)return;c.classList.toggle('open');sync()}h.addEventListener('click',t);h.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();t()}});mq.addEventListener('change',sync);sync()})})();

/* phones: make the hero tall enough for its tallest slide, so nothing is cut off */
(function(){var h=document.querySelector('.hero');if(!h)return;var mq=matchMedia('(max-width:600px)');function fit(){if(!mq.matches){h.style.minHeight='';return}var m=0;h.querySelectorAll('.hero-slide .wrap, .hero-content').forEach(function(w){m=Math.max(m,w.scrollHeight)});h.style.minHeight=m?Math.max(560,m+56)+'px':''}fit();addEventListener('resize',fit);addEventListener('load',fit);document.fonts&&document.fonts.ready.then(fit)})();

/* label each table cell with its column name, so phone tables can stack */
(function(){document.querySelectorAll('table.tuition').forEach(function(t){var h=[].map.call(t.querySelectorAll('thead th'),function(x){return x.textContent.trim()});t.querySelectorAll('tbody tr').forEach(function(r){[].forEach.call(r.children,function(c,i){if(h[i])c.setAttribute('data-label',h[i])})})})})();


/* ===== Privacy choices + ad and traffic measurement =====
   California-style opt-out: measurement runs unless the visitor opts out here or their browser sends
   Global Privacy Control (GPC), which we always honor. Nothing loads until IDs are set in build.py. */
(function(){
  var T={"meta": "", "ga": "G-9JB6RXJQ1P", "ads": ""}, KEY='whcp-privacy';
  function get(){try{return localStorage.getItem(KEY)}catch(e){return null}}
  function set(v){try{localStorage.setItem(KEY,v)}catch(e){}}
  var gpc=navigator.globalPrivacyControl===true, choice=get(), out=gpc||choice==='out', on=!!(T.meta||T.ga||T.ads);
  function load(src){var s=document.createElement('script');s.async=true;s.src=src;document.head.appendChild(s)}
  if(on&&!out){
    if(T.ga||T.ads){window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());if(T.ga)gtag('config',T.ga);if(T.ads)gtag('config',T.ads);load('https://www.googletagmanager.com/gtag/js?id='+(T.ga||T.ads))}
    if(T.meta){var f=window.fbq=function(){f.callMethod?f.callMethod.apply(f,arguments):f.queue.push(arguments)};if(!window._fbq)window._fbq=f;f.push=f;f.loaded=true;f.version='2.0';f.queue=[];load('https://connect.facebook.net/en_US/fbevents.js');fbq('init',T.meta);fbq('track','PageView')}
  }
  /* the moments that matter for ads: someone reaches out */
  function mark(name,ga){if(out)return;if(window.fbq)fbq('track',name);if(window.gtag)gtag('event',ga)}
  document.addEventListener('submit',function(e){var f=e.target;if(f&&f.tagName==='FORM')mark('Lead','generate_lead')},true);
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;var h=a.getAttribute('href')||'';if(h.indexOf('tel:')===0)mark('Contact','click_to_call');else if(h.indexOf('mailto:')===0)mark('Contact','click_to_email');else if(/\/admissions$/.test(h)&&/apply/i.test(a.textContent))mark('ViewContent','apply_click')},true);

  /* "Your Privacy Choices" panel, opened from the footer link or the notice */
  function panel(){
    var d=document.getElementById('pc-panel');if(d){d.showModal();return}
    d=document.createElement('dialog');d.id='pc-panel';d.className='pc-panel';d.setAttribute('aria-labelledby','pc-h');
    var cur=out?'out':'in';
    d.innerHTML='<form method="dialog"><h2 id="pc-h">Your Privacy Choices</h2>'+
      (gpc?'<p class="pc-gpc">Your browser&rsquo;s privacy setting is on, so we&rsquo;re honoring it and not sharing your information.</p>':
      '<p>This site uses cookies to improve your experience. You can change your choice at any time.</p>'+
      '<label class="pc-opt"><input type="radio" name="pc" value="in"'+(cur==='in'?' checked':'')+'> Allow</label>'+
      '<label class="pc-opt"><input type="radio" name="pc" value="out"'+(cur==='out'?' checked':'')+'> Do not sell or share my personal information</label>')+
      '<p class="pc-small">See our <a href="/privacy#cookies">Privacy Policy</a>.</p>'+
      '<div class="pc-btns">'+(gpc?'':'<button class="btn" value="save">Save</button>')+'<button class="btn btn--line" value="close">Close</button></div></form>';
    document.body.appendChild(d);
    d.addEventListener('close',function(){if(d.returnValue!=='save')return;var v=(d.querySelector('input[name=pc]:checked')||{}).value;if(!v)return;var was=out;set(v);hideNotice();if(v==='out'&&!was)location.reload();else if(v==='in'&&was&&!gpc)location.reload()});
    d.showModal();
  }
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-privacy-choices]');if(a){e.preventDefault();panel()}});

  /* one small notice on the first visit (not shown when GPC already decided it) */
  function hideNotice(){var n=document.getElementById('pc-note');if(n)n.remove()}
  if(on&&!gpc&&!choice){
    var n=document.createElement('div');n.id='pc-note';n.className='pc-note';n.setAttribute('role','region');n.setAttribute('aria-label','Cookie notice');
    n.innerHTML='<p>This site uses cookies to improve your experience.</p><div class="pc-note-btns"><button type="button" data-v="choices">Privacy Choices</button><button type="button" data-v="in">OK</button></div>';
    n.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var v=b.getAttribute('data-v');if(v==='choices'){panel();return}set(v);hideNotice()});
    document.body.appendChild(n);
  }
})();

/* footer year follows the visitor's calendar, so it turns over at midnight on New Year's without a rebuild */
(function(){var y=String(new Date().getFullYear());document.querySelectorAll('[data-year]').forEach(function(e){if(e.textContent!==y)e.textContent=y})})();

/* footer owl easter egg: three quick clicks and it flies a lap with a gold trail */
(function(){var w=document.querySelector('.foot-seal'),o=w&&w.querySelector('span'),say=w&&w.querySelector('.owl-say');if(!o)return;
  var n=0,t,busy=false,lines=['Hoo, me?','Hoo hoo!','Whoo-hoo!'];
  o.addEventListener('click',function(){if(busy)return;n++;clearTimeout(t);t=setTimeout(function(){n=0;say.textContent=lines[0]},1200);say.textContent=lines[Math.min(n,2)];
    if(n<3)return;n=0;busy=true;say.textContent='Go WHCP!';say.classList.add('on');o.classList.add('fly');
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){var k=0,iv=setInterval(function(){var r=o.getBoundingClientRect(),b=w.getBoundingClientRect(),p=document.createElement('i');p.className='owl-spark';p.style.left=(r.left-b.left+r.width/2)+'px';p.style.top=(r.top-b.top+r.height/2)+'px';p.style.setProperty('--dx',(Math.random()*40-20)+'px');p.style.setProperty('--dy',(Math.random()*30+10)+'px');w.appendChild(p);setTimeout(function(){p.remove()},900);if(++k>30)clearInterval(iv)},70)}
    setTimeout(function(){o.classList.remove('fly');say.classList.remove('on');say.textContent=lines[0];busy=false},2500)});
})();
