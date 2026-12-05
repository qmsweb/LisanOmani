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

  const state = { messages: [], streaming: false, controller: null };
  const DEFAULT_NOTE = quotaNote ? quotaNote.textContent : '';

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function render(text) {
    const safe = escapeHtml(text)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n{2,}/g, '</p><p>')
      .replace(/\n/g, '<br>');
    return '<div class="mk-md"><p>' + safe + '</p></div>';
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
    article.appendChild(body);
    log.appendChild(article);
    atBottom();
    return { el: article, content: content };
  }

  function updateMessage(node, text, streaming) {
    node.content.innerHTML = render(text) +
      (streaming ? '<span class="mk-caret" aria-hidden="true"></span>' : '');
    atBottom();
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
    const quota = /quota|حصت|سقف/i.test(text);
    if (quota) {
      return { text: 'انتهت حصة اليوم من الأسئلة. تتجدد غدًا.', quota: true };
    }
    if (/origin/i.test(text)) {
      return { text: 'هذا النطاق غير مسموح له باستخدام المساعد.', quota: false };
    }
    if (/upstream/i.test(text)) {
      return { text: 'خدمة النموذج لم تستجب الآن؛ أعد المحاولة بعد لحظات.', quota: false };
    }
    if (/rate|busy/i.test(text)) {
      return { text: 'الخدمة مزدحمة الآن؛ أعد المحاولة بعد لحظات.', quota: false };
    }
    if (/fetch|network/i.test(text)) {
      return { text: 'تعذّر الوصول إلى الخدمة؛ تحقّق من اتصالك وأعد المحاولة.', quota: false };
    }
    return { text: 'تعذّر إكمال الطلب. أعد المحاولة بعد لحظات.', quota: false };
  }

  async function send(text) {
    const question = String(text || '').trim();
    if (!question || state.streaming) return;

    hideAlert();
    if (!ENDPOINT || !API_KEY) {
      showAlert('لم تُضبط خدمة المساعد بعد.');
      return;
    }

    hideEmpty();
    createMessage('user', question);
    atBottom(true);
    state.messages.push({ role: 'user', content: question });

    input.value = '';
    autosize();
    atBottom();
    setBusy(true);
    announce('جارٍ البحث في المعجم…');

    const node = createMessage('assistant', '');
    let answer = '';
    let failure = '';

    const controller = new AbortController();
    state.controller = controller;

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: API_KEY
        },
        body: JSON.stringify({ messages: buildHistory() }),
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

      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        buffer = parseEvents(buffer, function (event, payload) {
          if (event === 'answer' && payload.delta) {
            answer += payload.delta;
            updateMessage(node, answer, true);
          } else if (event === 'quota' && payload.quota) {
            const left = payload.quota.remaining;
            if (quotaNote && typeof left === 'number') {
              quotaNote.textContent = 'بقي اليوم ' + left + ' سؤالًا من الحصة.';
            }
          } else if (event === 'done') {
            const left = payload && payload.quota && payload.quota.remaining;
            if (quotaNote && typeof left === 'number') {
              quotaNote.textContent = 'بقي اليوم ' + left + ' سؤالًا من الحصة.';
            }
          } else if (event === 'error') {
            failure = (payload && (payload.error || payload.message)) || 'error';
          }
        });
      }

      if (failure) throw new Error(failure);
      if (!answer) throw new Error('empty');

      updateMessage(node, answer, false);
      state.messages.push({ role: 'assistant', content: answer });
      announce('انتهت الإجابة.');
    } catch (error) {
      if (error && error.name === 'AbortError') {
        if (answer) {
          updateMessage(node, answer, false);
          state.messages.push({ role: 'assistant', content: answer });
        } else {
          node.el.remove();
        }
        announce('أُوقف الطلب.');
      } else {
        const failureInfo = errorMessage(error && error.message);
        if (answer) {
          // نُبقي ما وصل من الرد بدل إخفائه كله.
          updateMessage(node, answer, false);
          state.messages.push({ role: 'assistant', content: answer });
          showAlert('انقطع الرد: ' + failureInfo.text, failureInfo.quota);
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
      log.innerHTML = '';
      hideAlert();
      if (quotaNote) quotaNote.textContent = DEFAULT_NOTE;
      showEmpty();
      input.value = '';
      autosize();
      input.focus();
    });
  }

  autosize();
  announce('المساعد جاهز.');
})();
