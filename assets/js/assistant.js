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
  const micBtn = document.getElementById('mk-mic');
  const speakBtn = document.getElementById('mk-speak');
  const VOICE = window.MAHKI_VOICE || {};

  if (!log || !form || !input) return;

  const state = { messages: [], streaming: false, controller: null, mode: 'fast', speakReplies: true, voiceReplyPending: false };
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
        // شبكة div بدل <table> حتى لا تفرض عرضًا أدنى يتجاوز الشاشة.
        const headRow = '<div class="mk-tr mk-thead" role="row">' +
          head.map(function (c) {
            return '<span class="mk-th" role="columnheader">' + inline(c) + '</span>';
          }).join('') + '</div>';

        const bodyRows = rows.map(function (r) {
          return '<div class="mk-tr" role="row">' + r.map(function (c, idx) {
            const label = (head[idx] || '').replace(/"/g, '');
            return '<span class="mk-td" role="cell" data-label="' + label + '">' + inline(c) + '</span>';
          }).join('') + '</div>';
        }).join('');

        out.push('<div class="mk-table-wrap" role="table">' + headRow + bodyRows + '</div>');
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
    node.content.innerHTML = render(text);
    atBottom();
  }

  // اقتراحات متابعة تحت الجواب، تأتي محسوبة من الخادم من بيانات المعجم.
  function addFollowUps(node, list) {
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
    if (micBtn && !recording) micBtn.disabled = busy || transcribing;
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

  // ---------------- الصوت: تسجيل ← تفريغ على VPS ← إرسال ← نطق الجواب ----------------
  let recorder = null;
  let recording = false;
  let transcribing = false;
  let audioPlayer = null;
  let audioUrl = '';

  function voiceAvailable() {
    return Boolean(VOICE.baseUrl && VOICE.key && navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  }

  function updateVoiceUI() {
    if (micBtn) {
      micBtn.classList.toggle('is-recording', recording);
      micBtn.disabled = transcribing || state.streaming;
      micBtn.setAttribute('aria-label', recording ? 'أوقف التسجيل' : 'اسأل بصوتك');
      micBtn.title = recording ? 'أوقف التسجيل' : 'اسأل بصوتك';
    }
    if (speakBtn) speakBtn.setAttribute('aria-pressed', state.speakReplies ? 'true' : 'false');
  }

  function stopSpeech() {
    if (!audioPlayer) return;
    try { audioPlayer.pause(); } catch (error) { /* تجاهل */ }
    audioPlayer = null;
    if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = ''; }
  }

  function speechText(content) {
    if (!content) return '';
    const clone = content.cloneNode(true);
    clone.querySelectorAll('.mk-link-btn, .mk-followups, .mk-note').forEach(function (el) { el.remove(); });
    const parts = [];
    Array.from(clone.children).forEach(function (el) {
      if (el.classList.contains('mk-table-wrap')) {
        el.querySelectorAll('.mk-tr').forEach(function (row) {
          const cells = Array.from(row.querySelectorAll('.mk-th, .mk-td'))
            .map(function (cell) { return (cell.textContent || '').trim(); })
            .filter(Boolean);
          if (cells.length) parts.push(cells.join('، '));
        });
      } else {
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) parts.push(text);
      }
    });
    return parts.join('. ').replace(/\*\*/g, '').slice(0, 1700);
  }

  async function speakAnswer(node) {
    if (!state.speakReplies || !VOICE.baseUrl || !VOICE.key) return;
    const text = speechText(node && node.content);
    if (!text) return;
    try {
      stopSpeech();
      const response = await fetch(VOICE.baseUrl + '/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Voice-Key': VOICE.key },
        body: JSON.stringify({ text: text, voice: VOICE.voice || '' })
      });
      if (!response.ok) return;
      const blob = await response.blob();
      audioUrl = URL.createObjectURL(blob);
      audioPlayer = new Audio(audioUrl);
      audioPlayer.play().catch(function () { /* المتصفح منع التشغيل التلقائي */ });
    } catch (error) {
      /* النطق اختياري */
    }
  }

  async function transcribeAudio(blob) {
    transcribing = true;
    updateVoiceUI();
    const previousPlaceholder = input.getAttribute('placeholder') || '';
    input.setAttribute('placeholder', 'جارٍ تفريغ الصوت…');
    try {
      const response = await fetch(VOICE.baseUrl + '/stt', {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'audio/webm', 'X-Voice-Key': VOICE.key },
        body: blob
      });
      if (!response.ok) throw new Error('stt ' + response.status);
      const data = await response.json();
      const text = String((data && data.text) || '').trim();
      if (!text) {
        showAlert('لم أسمع سؤالًا واضحًا؛ أعد المحاولة.');
        return;
      }
      input.value = text;
      autosize();
      if (!state.speakReplies) state.speakReplies = true;
      state.voiceReplyPending = true;
      updateVoiceUI();
      send(text);
    } catch (error) {
      showAlert('تعذّر تفريغ الصوت؛ حاول مرة أخرى.');
    } finally {
      transcribing = false;
      input.setAttribute('placeholder', previousPlaceholder);
      updateVoiceUI();
    }
  }

  async function toggleRecording() {
    if (transcribing) return;
    if (recording && recorder) {
      try { recorder.stop(); } catch (error) { /* تجاهل */ }
      return;
    }
    if (state.streaming) return;
    stopSpeech();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true }
      });
    } catch (error) {
      showAlert('تعذّر الوصول إلى الميكروفون؛ تحقّق من إذن المتصفح.');
      return;
    }
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const mime = candidates.find(function (type) {
      return window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(type);
    }) || '';
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch (error) {
      stream.getTracks().forEach(function (track) { track.stop(); });
      showAlert('تعذّر بدء التسجيل على هذا المتصفح.');
      return;
    }
    const chunks = [];
    recorder.ondataavailable = function (event) {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    recorder.onstop = function () {
      stream.getTracks().forEach(function (track) { track.stop(); });
      recording = false;
      updateVoiceUI();
      const blob = new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' });
      if (blob.size > 400) transcribeAudio(blob);
      else showAlert('التسجيل قصير جدًا؛ اضغط الميكروفون وتحدّث.');
    };
    recorder.start();
    recording = true;
    state.speakReplies = true;
    updateVoiceUI();
    announce('جارٍ التسجيل…');
  }

  function initVoice() {
    if (!voiceAvailable() || !micBtn) return;
    micBtn.hidden = false;
    if (speakBtn) speakBtn.hidden = false;
    micBtn.addEventListener('click', toggleRecording);
    if (speakBtn) {
      speakBtn.addEventListener('click', function () {
        state.speakReplies = !state.speakReplies;
        if (!state.speakReplies) stopSpeech();
        updateVoiceUI();
      });
    }
    updateVoiceUI();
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
      if (state.voiceReplyPending) {
        state.voiceReplyPending = false;
        speakAnswer(node);
      }
    } catch (error) {
      state.voiceReplyPending = false;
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
      stopSpeech();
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
      stopSpeech();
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
  initVoice();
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
