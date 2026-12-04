/* المساعد — محادثة مع وسيط Supabase (بثّ SSE) */
(function () {
  'use strict';

  const CONFIG = window.MAHKI_ASSISTANT || {};
  const ENDPOINT = CONFIG.endpoint || '';
  const API_KEY = CONFIG.apiKey || '';
  const MAX_HISTORY = CONFIG.maxHistory || 10;

  const { escapeHtml } = window.Lisan;

  const log = document.getElementById('chat-log');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const sendBtn = document.getElementById('chat-send');
  const stopBtn = document.getElementById('chat-stop');
  const statusEl = document.getElementById('chat-status');
  const suggestions = document.getElementById('chat-suggestions');

  if (!log || !form || !input) return;

  const state = { messages: [], streaming: false, controller: null };

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function render(text) {
    const safe = escapeHtml(text)
      .replace(/\n{2,}/g, '</p><p>')
      .replace(/\n/g, '<br>');
    return '<p>' + safe + '</p>';
  }

  function addBubble(role, text) {
    const bubble = document.createElement('div');
    bubble.className = 'msg ' + role;
    bubble.innerHTML = text
      ? render(text)
      : '<span class="typing"><i></i><i></i><i></i></span>';
    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;
    return bubble;
  }

  function updateBubble(bubble, text) {
    bubble.innerHTML = render(text);
    log.scrollTop = log.scrollHeight;
  }

  function setBusy(busy) {
    state.streaming = busy;
    input.disabled = busy;
    if (sendBtn) sendBtn.disabled = busy;
    if (stopBtn) stopBtn.hidden = !busy;
    if (!busy) input.focus();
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

  async function send(text) {
    const question = String(text || '').trim();
    if (!question || state.streaming) return;

    if (!ENDPOINT || !API_KEY) {
      addBubble('bot', 'لم تُضبط خدمة المساعد بعد.');
      return;
    }

    addBubble('user', question);
    state.messages.push({ role: 'user', content: question });
    input.value = '';
    setBusy(true);
    setStatus('جارٍ البحث في المعجم…');

    const bubble = addBubble('bot', '');
    let answer = '';
    let started = false;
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
        let detail = '';
        try {
          const data = await response.json();
          detail = data && data.error ? String(data.error) : '';
        } catch (error) {
          /* ليس JSON */
        }
        throw new Error(detail || 'تعذّر إرسال الطلب (' + response.status + ')');
      }

      if (!response.body) throw new Error('تعذّر قراءة الرد.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });

        buffer = parseEvents(buffer, function (event, payload) {
          if (event === 'answer' && payload.delta) {
            if (!started) {
              started = true;
              setStatus('يكتب…');
            }
            answer += payload.delta;
            updateBubble(bubble, answer);
          } else if (event === 'error') {
            failure = payload.message || 'تعذّر توليد الرد.';
          } else if (event === 'done') {
            setStatus('يجيب من معجم محكي عُمان، ويذكر مصدر كل مفردة.');
          }
        });
      }

      if (failure) throw new Error(failure);

      if (!answer.trim()) {
        updateBubble(bubble, 'لم يصل رد. حاول مرة أخرى.');
      } else {
        state.messages.push({ role: 'assistant', content: answer });
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        if (answer.trim()) {
          state.messages.push({ role: 'assistant', content: answer });
          setStatus('أوقفت الرد.');
        } else {
          bubble.remove();
          setStatus('أوقفت الطلب.');
        }
      } else {
        updateBubble(bubble, (error && error.message) || 'تعذّر إكمال الطلب.');
        setStatus('تعذّر الاتصال بالمساعد. حاول مرة أخرى.');
      }
    } finally {
      setBusy(false);
      state.controller = null;
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    send(input.value);
  });

  if (stopBtn) {
    stopBtn.addEventListener('click', function () {
      if (state.controller) state.controller.abort();
    });
  }

  if (suggestions) {
    suggestions.addEventListener('click', function (event) {
      const btn = event.target.closest('button');
      if (btn) send(btn.textContent.trim());
    });
  }

  addBubble('bot', 'مرحبًا. اسألني عن مفردة عمانية: معناها، وأصلها اللغوي، والمنطقة التي وُثّقت فيها. أجيب من معجم محكي عُمان وأذكر المصدر.');
})();
