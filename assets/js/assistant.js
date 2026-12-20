/* المساعد — محادثة مع وسيط Supabase (بثّ SSE) على نمط واجهة ابن فارس */
(function () {
  'use strict';

  const CONFIG = window.MAHKI_ASSISTANT || {};
  const ENDPOINT = CONFIG.endpoint || '';
  const API_KEY = CONFIG.apiKey || '';
  const MAX_HISTORY = CONFIG.maxHistory || 10;

  const main = document.getElementById('mk-main');
  const log = document.getElementById('mk-messages');
  const empty = document.getElementById('mk-empty');
  const form = document.getElementById('mk-form');
  const input = document.getElementById('mk-input');
  const sendBtn = document.getElementById('mk-send');
  const stopBtn = document.getElementById('mk-stop');
  const alertBox = document.getElementById('mk-alert');
  const alertText = document.getElementById('mk-alert-text');
  const suggestions = document.getElementById('mk-suggestions');
  const newBtn = document.getElementById('mk-new');
  const live = document.getElementById('mk-live');
  const quotaNote = document.getElementById('mk-disclaimer-sub');

  if (!log || !form || !input) return;

  const state = { messages: [], streaming: false, controller: null, mode: 'fast' };
  const modelBtn = document.getElementById('mk-model-btn');
  const modelMenu = document.getElementById('mk-model-menu');
  const modelLabel = document.getElementById('mk-model-label');
  const modelOptions = Array.from(document.querySelectorAll('.mk-model-option'));
  const MODE_KEY = 'mahki.assistant.mode.v1';
  const DEFAULT_NOTE = quotaNote ? quotaNote.textContent : '';
  const DISCLAIMER_TEXT = 'ابن فارس في محكي عُمان قد تنتج عنه أخطاء.';
  const STORE_KEY = 'mahki.assistant.thread.v1';
  const THREAD_TTL_MS = 24 * 60 * 60 * 1000; // تنتهي صلاحية المحادثة المحفوظة بعد يوم

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inline(text) {
    const links = [];
    let out = String(text).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
      links.push({ label: label, href: safeHref(href) });
      return '\u0000' + (links.length - 1) + '\u0000';
    });
    out = escapeHtml(out).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return out.replace(/\u0000(\d+)\u0000/g, function (_, index) {
      const link = links[Number(index)];
      if (!link) return '';
      if (!link.href) return escapeHtml(link.label);
      return '<a class="mk-link-btn" href="' + escapeHtml(link.href) + '">' + escapeHtml(link.label) + '</a>';
    }).replace(/<\/a>\s*[،,·]\s*(?=<a class="mk-link-btn")/g, '</a> ');
  }

  // روابط داخلية فقط (/path/) أو خارجية http(s)؛ وما سواها يُعرض نصًّا.
  function safeHref(href) {
    const value = String(href || '').trim();
    if (/^\/(?!\/)/.test(value)) return value;
    if (/^https?:\/\//i.test(value)) return value;
    if (/^[a-z0-9-]+(\/[a-z0-9-]+)*\/?$/i.test(value)) return '/' + value.replace(/^\/+/, '');
    return '';
  }

  function cells(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) {
      return c.trim();
    });
  }

  // يعرض جدول Markdown وحده؛ ما سواه فقرات. السطر الفاصل (|---|) شرط الجدول.
  function render(text) {
    const lines = String(text || '').split(/\r?\n/);
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i] || '';
      const next = lines[i + 1] || '';
      const isRow = /^\s*\|.*\|\s*$/.test(line);
      const isSep = /^\s*\|[\s:|-]+\|\s*$/.test(next) && /-/.test(next);

      if (isRow && isSep) {
        const head = cells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          rows.push(cells(lines[i]));
          i += 1;
        }
        // جدول HTML عادي (قابل للتمرير أفقيًا على الهاتف)
        const headRow = '<thead><tr>' +
          head.map(function (c) {
            return '<th>' + inline(c) + '</th>';
          }).join('') + '</tr></thead>';

        const bodyRows = '<tbody>' + rows.map(function (r) {
          return '<tr>' + r.map(function (c) {
            return '<td>' + inline(c) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody>';

        out.push('<div class="mk-table-scroll"><table class="mk-table">' + headRow + bodyRows + '</table></div>');
        continue;
      }

      if (!line.trim()) { i += 1; continue; }

      // قائمة قصيرة: سطر يبدأ بشرطة أو نقطة.
      if (/^\s*[-•]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-•]\s+/, ''));
          i += 1;
        }
        out.push('<ul>' + items.map(function (item) {
          return '<li>' + inline(item) + '</li>';
        }).join('') + '</ul>');
        continue;
      }

      // أي سطر آخر — حتى لو بدأ بأنبوب بلا سطر فاصل — يُعرض نصًّا.
      const buf = [];
      while (i < lines.length && (lines[i] || '').trim()) {
        buf.push(lines[i]);
        i += 1;
      }
      if (!buf.length) { i += 1; continue; }
      out.push('<p>' + buf.map(inline).join('<br>') + '</p>');
    }

    return '<div class="mk-md">' + out.join('') + '</div>';
  }

  // نلتصق بأسفل الصفحة فقط إن كان المستخدم قريبًا منها، حتى لا نخطف تمريره.
  function nearBottom() {
    const gap = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
    return gap < 220;
  }

  function atBottom(force) {
    if (!force && !nearBottom()) return;
    window.scrollTo(0, document.documentElement.scrollHeight);
  }

  function hideEmpty() {
    if (empty && !empty.hidden) empty.hidden = true;
  }

  function showEmpty() {
    if (empty) empty.hidden = false;
  }

  function createMessage(role, text) {
    const article = document.createElement('article');
    article.className = 'mk-msg mk-msg-' + role;

    const body = document.createElement('div');
    body.className = 'mk-msg-body';

    if (role === 'assistant') {
      const label = document.createElement('div');
      label.className = 'mk-answer-label';
      label.textContent = 'الإجابة';
      body.appendChild(label);
    }

    const content = document.createElement('div');
    content.className = 'mk-content';
    content.innerHTML = text ? render(text) : '<span class="mk-typing"><i></i><i></i><i></i></span>';

    body.appendChild(content);

    if (role === 'assistant') {
      const disclaimer = document.createElement('p');
      disclaimer.className = 'mk-msg-disclaimer';
      disclaimer.textContent = DISCLAIMER_TEXT;
      body.appendChild(disclaimer);
    }

    article.appendChild(body);
    log.appendChild(article);
    atBottom();
    return { el: article, content: content };
  }

  function updateMessage(node, text, streaming) {
    node.answerText = text;
    node.content.innerHTML = render(text);
    atBottom();
  }

  // هل ينتهي الرد بسؤال جوابه نعم/لا؟ (مثل: هل تريد أن نتعرف على مفردات أخرى؟)
  function asksYesNo(text) {
    const clean = String(text || '').replace(/\*\*/g, '').trim();
    if (!clean) return false;
    const parts = clean.split(/(?=\n)|(?<=[؟?!.])/).map(function (x) { return x.trim(); }).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const sentence = parts[i];
      if (sentence.indexOf('؟') === -1 && sentence.indexOf('?') === -1) continue;
      return /(^|[\s«"'(])هل(\s|$)|^(?:أ|ا)(?:تريد|تحب|تود|ود|حب|ريد)(\s|$)/.test(sentence);
    }
    return false;
  }

  // اقتراحات متابعة تحت الجواب، تأتي محسوبة من الخادم من بيانات المعجم.
  function addFollowUps(node, list) {
    if (asksYesNo(node.answerText)) list = ['نعم', 'لا'];
    if (!Array.isArray(list) || !list.length) return;
    const wrap = document.createElement('div');
    wrap.className = 'mk-followups';
    list.slice(0, 3).forEach(function (question) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mk-suggestion mk-followup';
      btn.textContent = String(question);
      btn.addEventListener('click', function () { send(question); });
      wrap.appendChild(btn);
    });
    node.el.querySelector('.mk-msg-body').appendChild(wrap);
    keepDisclaimerLast(node);
  }

  // استبدال الاقتراحات إن وصلت نسخة سياقية أحدث من الخادم بعد ظهور الأولى.
  function setFollowUps(node, list) {
    if (asksYesNo(node.answerText)) list = ['نعم', 'لا'];
    if (!Array.isArray(list) || !list.length) return;
    const body = node.el.querySelector('.mk-msg-body');
    if (!body) return;
    const next = list.slice(0, 3).map(String);
    const current = Array.from(body.querySelectorAll('.mk-followups .mk-followup')).map(function (btn) {
      return btn.textContent;
    });
    if (current.length === next.length && current.every(function (text, i) { return text === next[i]; })) return;
    body.querySelectorAll('.mk-followups').forEach(function (el) { el.remove(); });
    addFollowUps(node, list);
  }

  // تنبيه الخطأ يبقى في آخر الرد بعد رقاع المتابعة والملاحظات.
  function keepDisclaimerLast(node) {
    const body = node.el.querySelector('.mk-msg-body');
    const disclaimer = body && body.querySelector('.mk-msg-disclaimer');
    if (body && disclaimer && body.lastElementChild !== disclaimer) body.appendChild(disclaimer);
  }

  function setBusy(busy) {
    state.streaming = busy;
    input.disabled = busy;
    if (sendBtn) sendBtn.disabled = busy;
    if (stopBtn) stopBtn.hidden = !busy;
    if (!busy) autosize();
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 168) + 'px';
  }

  function showAlert(message, quota) {
    if (!alertBox) return;
    alertText.textContent = message;
    alertBox.classList.toggle('is-quota', !!quota);
    alertBox.hidden = false;
  }

  function hideAlert() {
    if (alertBox) alertBox.hidden = true;
  }

  function announce(text) {
    if (live) live.textContent = text;
  }

  // حفظ صامت لآخر محادثة على الجهاز، واستعادتها عند العودة.
  function saveThread() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        v: 1,
        at: Date.now(),
        messages: state.messages.slice(-24)
      }));
    } catch (error) {
      /* التخزين ممتلئ أو محجوب */
    }
  }

  function clearThread() {
    try { localStorage.removeItem(STORE_KEY); } catch (error) { /* تجاهل */ }
  }

  function restoreThread() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    } catch (error) {
      return;
    }
    if (!saved || !Array.isArray(saved.messages) || !saved.messages.length) return;
    if (!saved.at || Date.now() - Number(saved.at) > THREAD_TTL_MS) {
      clearThread();
      return;
    }

    state.messages = saved.messages
      .filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'; })
      .slice(-24);
    if (!state.messages.length) return;

    hideEmpty();
    state.messages.forEach(function (message) {
      const node = createMessage(message.role, message.content);
      if (message.role === 'assistant') updateMessage(node, message.content, false);
    });
    atBottom(true);
  }

  function buildHistory() {
    return state.messages.slice(-MAX_HISTORY).map(function (message) {
      return { role: message.role, content: message.content };
    });
  }

  function parseEvents(buffer, onEvent) {
    const parts = buffer.split('\n\n');
    const rest = parts.pop() || '';
    parts.forEach(function (block) {
      let event = 'message';
      let data = '';
      block.split('\n').forEach(function (line) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      });
      if (!data) return;
      try {
        onEvent(event, JSON.parse(data));
      } catch (error) {
        /* سطر غير مكتمل */
      }
    });
    return rest;
  }

  function errorMessage(raw) {
    const text = String(raw || '');
    if (/budget|حد الخدمة/i.test(text)) {
      return { text: 'بلغ المساعد حد الخدمة العامة. شكرًا لاستعمالك مساعد محكي عُمان.', quota: true };
    }
    if (/origin/i.test(text)) {
      return { text: 'هذا النطاق غير مسموح له بالوصول إلى خدمة ابن فارس.', quota: false };
    }
    if (/upstream/i.test(text)) {
      return { text: 'خدمة ابن فارس الرئيسة لم تستجب الآن؛ أعد المحاولة بعد لحظات.', quota: false };
    }
    if (/rate|busy/i.test(text)) {
      return { text: 'خدمة ابن فارس الرئيسة مزدحمة الآن؛ أعد المحاولة بعد لحظات.', quota: false };
    }
    if (/service_not_configured|invalid_api_key|method_not_allowed|invalid_json|invalid_messages|HTTP 5|status 5|1200/i.test(text)) {
      return { text: 'توقفت الخدمة عن العمل (خطأ 1200).', quota: false };
    }
    if (/fetch|network/i.test(text)) {
      return { text: 'تعذر الوصول إلى الخدمة؛ تحقق من اتصالك بالإنترنت وأعد المحاولة.', quota: false };
    }
    return { text: 'تعذر إكمال الطلب. أعد المحاولة بعد لحظات.', quota: false };
  }

  async function send(text) {
    const question = String(text || '').trim();
    if (!question || state.streaming) return;

    hideAlert();
    if (!ENDPOINT || !API_KEY) {
      showAlert('لم تضبط خدمة المساعد بعد.');
      return;
    }

    hideEmpty();
    createMessage('user', question);
    atBottom(true);
    state.messages.push({ role: 'user', content: question });
    saveThread();

    input.value = '';
    autosize();
    atBottom();
    setBusy(true);
    announce('جارٍ البحث في المعجم…');

    const node = createMessage('assistant', '');
    let answer = '';
    let failure = '';
    let followUps = [];

    const controller = new AbortController();
    state.controller = controller;

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: API_KEY
        },
        body: JSON.stringify({ messages: buildHistory(), mode: state.mode }),
        signal: controller.signal
      });

      if (!response.ok) {
        let code = '';
        try {
          const data = await response.json();
          code = data && (data.error || data.code) ? String(data.error || data.code) : '';
        } catch (error) {
          /* ليس JSON */
        }
        throw new Error(code || ('HTTP ' + response.status));
      }

      if (!response.body) throw new Error('stream');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let cutShort = false;

      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        buffer = parseEvents(buffer, function (event, payload) {
          if (event === 'answer' && payload.delta) {
            answer += payload.delta;
            updateMessage(node, answer, true);
          } else if (event === 'done') {
            if (payload && payload.truncated) cutShort = true;
            if (payload && Array.isArray(payload.followups)) {
              followUps = payload.followups;
              setFollowUps(node, followUps);
            }
          } else if (event === 'followups') {
            if (payload && Array.isArray(payload.followups)) {
              followUps = payload.followups;
              setFollowUps(node, followUps);
            }
          } else if (event === 'error') {
            failure = (payload && (payload.error || payload.message)) || 'error';
          }
        });
      }

      if (failure) throw new Error(failure);
      if (!answer) throw new Error('empty');

      updateMessage(node, answer, false);
      setFollowUps(node, followUps);
      if (cutShort) {
        const note = document.createElement('p');
        note.className = 'mk-note';
        note.textContent = 'اقتصر الرد على الحد الأقصى.';
        node.querySelector('.mk-msg-body').appendChild(note);
        keepDisclaimerLast(node);
      }
      state.messages.push({ role: 'assistant', content: answer });
      saveThread();
      announce('انتهت الإجابة.');
    } catch (error) {
      if (error && error.name === 'AbortError') {
        if (answer) {
          updateMessage(node, answer, false);
          state.messages.push({ role: 'assistant', content: answer });
        } else {
          node.el.remove();
        }
        announce('تم إيقاف الطلب.');
      } else {
        const failureInfo = errorMessage(error && error.message);
        if (answer) {
          // نُبقي ما وصل من الرد بدل إخفائه كله.
          updateMessage(node, answer, false);
          state.messages.push({ role: 'assistant', content: answer });
          saveThread();
          showAlert('انقطع الرد لسبب مجهول.', failureInfo.quota);
        } else {
          node.el.remove();
          if (state.messages.length && state.messages[state.messages.length - 1].role === 'user') {
            state.messages.pop();
          }
          showAlert(failureInfo.text, failureInfo.quota);
          if (!log.children.length) showEmpty();
        }
      }
    } finally {
      state.controller = null;
      setBusy(false);
      input.focus();
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    send(input.value);
  });

  input.addEventListener('input', autosize);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send(input.value);
    }
  });

  if (stopBtn) {
    stopBtn.addEventListener('click', function () {
      if (state.controller) state.controller.abort();
    });
  }

  // أسئلة البداية: أسئلة حقيقية تُختار عشوائيًا من المعجم وتتغير مع كل زيارة
  function stripDiacritics(value) {
    return String(value || '').replace(/[\u064B-\u0652\u0640]/g, '').trim();
  }

  function isNearPair(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var previous = [];
    var current = [];
    for (var j = 0; j <= b.length; j += 1) current[j] = j;
    for (var i = 1; i <= a.length; i += 1) {
      previous = current.slice();
      current[0] = i;
      var rowMin = current[0];
      for (var k = 1; k <= b.length; k += 1) {
        var cost = a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1;
        current[k] = Math.min(previous[k] + 1, current[k - 1] + 1, previous[k - 1] + cost);
        if (current[k] < rowMin) rowMin = current[k];
      }
      if (rowMin > 1) return false;
    }
    return current[b.length] <= 1;
  }

  function hashSeed(text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  // مولّد عشوائي ثابت البذرة: نفس اليوم يعطي الأسئلة نفسها حتى منتصف الليل
  function seededRandom(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function muscatDayKey(date) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Muscat', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(date);
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function msUntilMuscatMidnight() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Muscat', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
      }).formatToParts(new Date());
      var value = function (type) {
        var part = parts.find(function (item) { return item.type === type; });
        return part ? Number(part.value) : 0;
      };
      var hours = value('hour') % 24;
      return ((23 - hours) * 3600 + (59 - value('minute')) * 60 + (60 - value('second'))) * 1000 + 250;
    } catch (error) {
      return 60 * 60 * 1000;
    }
  }

  function showStarters() {
    if (!suggestions) return;
    suggestions.classList.remove('is-loading', 'is-ready');
    var empty = suggestions.closest('.mk-empty');
    if (empty) empty.classList.remove('is-ready');
    void suggestions.offsetWidth;
    suggestions.classList.add('is-ready');
    if (empty) empty.classList.add('is-ready');
  }

  function refreshStarters() {
    if (!suggestions) return;
    if (!window.Lisan || !window.Lisan.fetchJSON) {
      showStarters();
      return;
    }
    window.Lisan.fetchJSON(window.Lisan.url('data/dialect.json')).then(function (data) {
      var entries = (data && data.entries) || [];
      var words = entries.filter(function (entry) {
        return entry && entry.word && entry.meaning;
      });
      if (!words.length) return;

      var random = seededRandom(hashSeed('kesra:' + muscatDayKey(new Date())));
      var pick = function (list) {
        return list[Math.floor(random() * list.length)];
      };

      var cards = {};

      var meaningWord = pick(words).word;
      cards.meaning = { label: 'معنى ' + meaningWord, ask: 'ما معنى كلمة ' + meaningWord + '؟' };

      var loanWords = words.filter(function (entry) {
        return entry.originLang && entry.originLang !== 'فصيح' && entry.originLang !== 'عامة';
      });
      if (loanWords.length) {
        var originWord = pick(loanWords).word;
        cards.origin = { label: 'أصل ' + originWord, ask: 'من أي لغة جاءت كلمة ' + originWord + '؟' };
      }

      // فضّل الصيغة المعرّفة بـ«ال» عند وجود صورتين لنفس الكلمة (البندر بدل بندر)
      var byBase = {};
      words.forEach(function (entry) {
        var base = stripDiacritics(entry.word).replace(/^ال/, '');
        if (!base) return;
        if (!byBase[base] || (entry.word.indexOf('ال') === 0)) byBase[base] = entry;
      });
      var compareWords = Object.keys(byBase).map(function (k) { return byBase[k]; });

      var pairs = [];
      for (var i = 0; i < compareWords.length; i += 1) {
        for (var j = i + 1; j < compareWords.length; j += 1) {
          if (compareWords[i].meaning === compareWords[j].meaning) continue;
          var first = stripDiacritics(compareWords[i].word);
          var second = stripDiacritics(compareWords[j].word);
          if (!first || !second || first === second) continue;
          if (first.length < 3 || second.length < 3) continue;
          if (first.replace(/^ال/, '') === second.replace(/^ال/, '')) continue;
          if (isNearPair(first, second)) pairs.push([compareWords[i].word, compareWords[j].word]);
        }
      }
      if (pairs.length) {
        var pair = pick(pairs);
        cards.compare = {
          label: 'الفرق بين ' + pair[0] + ' و' + pair[1],
          ask: 'الفرق بين ' + pair[0] + ' و' + pair[1] + '؟'
        };
      }

      var regions = [];
      words.forEach(function (entry) {
        if (entry.region && entry.region !== 'عامة' && regions.indexOf(entry.region) === -1) {
          regions.push(entry.region);
        }
      });
      if (regions.length) {
        var region = pick(regions);
        cards.region = { label: 'مفردات ' + region, ask: 'أي المفردات وُثّقت في ' + region + '؟' };
      }

      Array.from(suggestions.querySelectorAll('.mk-suggestion')).forEach(function (btn) {
        var card = cards[btn.getAttribute('data-kind')];
        if (!card) return;
        btn.setAttribute('data-ask', card.ask);
        btn.textContent = card.label;
      });
      showStarters();
    }).catch(function () {
      /* تبقى البطاقات الافتراضية المكتوبة في الصفحة */
      showStarters();
    });
  }

  refreshStarters();

  // تحديث البطاقات تلقائيًا عند منتصف الليل بتوقيت مسقط إن بقيت الصفحة مفتوحة
  (function scheduleMidnightRefresh() {
    setTimeout(function () {
      refreshStarters();
      scheduleMidnightRefresh();
    }, msUntilMuscatMidnight());
  })();

  if (suggestions) {
    suggestions.addEventListener('click', function (event) {
      const btn = event.target.closest('[data-ask]');
      if (!btn) return;
      input.value = btn.getAttribute('data-ask') || '';
      autosize();
      send(input.value);
    });
  }

  if (newBtn) {
    newBtn.addEventListener('click', function () {
      if (state.controller) state.controller.abort();
      state.messages = [];
      clearThread();
      log.innerHTML = '';
      hideAlert();
      if (quotaNote) quotaNote.textContent = DEFAULT_NOTE;
      showEmpty();
      input.value = '';
      autosize();
      // لا نركّز الحقل تلقائيًا: التركيز يفتح لوحة المفاتيح على الهاتف بلا طلب المستخدم.
    });
  }

  function setMenu(open) {
    if (!modelMenu || !modelBtn) return;
    modelMenu.hidden = !open;
    modelBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) return;
    // ننقل القائمة إلى body: الحاوية فيها تمويه/تحويل يجعل position:fixed نسبيًا لها لا للنافذة.
    if (modelMenu.parentElement !== document.body) document.body.appendChild(modelMenu);
    // القائمة تُفتح فوق مربع الكتابة: نحسب موضعها من الزر ونرفعها فوق المحرر كله.
    const anchor = modelBtn.getBoundingClientRect();
    const composer = modelBtn.closest('.mk-composer');
    const width = modelMenu.offsetWidth;
    const height = modelMenu.offsetHeight;
    // القائمة تُحاذى إلى يمين الزر (بداية السطر في RTL) لا إلى يسار المحرر.
    const left = Math.max(10, Math.min(window.innerWidth - width - 10, anchor.right - width));
    // إن كان الزر داخل المحرر تُفتح القائمة فوقه؛ وإن كان في رأس الصفحة فتُفتح تحته مباشرة.
    const top = composer
      ? Math.max(10, composer.getBoundingClientRect().top - height - 8)
      : Math.min(window.innerHeight - height - 10, anchor.bottom + 8);
    modelMenu.style.left = left + 'px';
    modelMenu.style.top = top + 'px';
  }

  function applyMode(mode) {
    state.mode = mode === 'medium' ? 'medium' : 'fast';
    if (modelLabel) modelLabel.textContent = state.mode === 'fast' ? 'سريع' : 'متوسط';
    modelOptions.forEach(function (option) {
      option.setAttribute('aria-checked', option.getAttribute('data-mode') === state.mode ? 'true' : 'false');
    });
  }

  function initMode() {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      applyMode(saved === 'medium' ? 'medium' : 'fast');
    } catch (error) {
      applyMode('fast'); /* التخزين قد يكون معطلًا */
    }

    if (!modelBtn || !modelMenu) return;
    modelBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      setMenu(modelMenu.hidden);
    });
    modelOptions.forEach(function (option) {
      option.addEventListener('click', function () {
        applyMode(option.getAttribute('data-mode'));
        try { localStorage.setItem(MODE_KEY, state.mode); } catch (error) { /* تجاهل */ }
        setMenu(false);
        modelBtn.focus();
      });
    });
    document.addEventListener('click', function (event) {
      if (!modelMenu.hidden && !modelMenu.contains(event.target) && !modelBtn.contains(event.target)) {
        setMenu(false);
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modelMenu.hidden) {
        setMenu(false);
        modelBtn.focus();
      }
    });
    // لا تترك القائمة معلّقة في مكانها عند تغيّر المقاس أو التمرير.
    window.addEventListener('resize', function () { if (!modelMenu.hidden) setMenu(false); });
    window.addEventListener('scroll', function () { if (!modelMenu.hidden) setMenu(false); }, true);
  }

  initMode();
  autosize();
  restoreThread();

  // فتح المساعد من صفحة مفردة أو مثل: محادثة جديدة يبدأها السؤال الجاهز من الرابط.
  (function seedFromQuery() {
    let seed = '';
    try {
      seed = (new URLSearchParams(location.search).get('ask') || '').trim();
    } catch (error) {
      return;
    }
    if (!seed) return;
    if (state.controller) state.controller.abort();
    state.messages = [];
    clearThread();
    log.innerHTML = '';
    hideAlert();
    if (quotaNote) quotaNote.textContent = DEFAULT_NOTE;
    showEmpty();
    input.value = '';
    autosize();
    // يُزال المعامل من العنوان كي لا يتكرر الإرسال عند إعادة التحميل.
    try { history.replaceState(null, '', location.pathname); } catch (error) { /* تجاهل */ }
    send(seed);
  })();

  announce('المساعد جاهز.');
})();
