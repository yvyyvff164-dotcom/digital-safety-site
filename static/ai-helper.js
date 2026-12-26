/* Помощник по Python: видит урок, код и результат, помнит разговор до закрытия вкладки. */
(() => {
    'use strict';
    const t = window.courseText;
    const $ = id => document.getElementById(id);
    const chat = $('ai-chat-window'), toggle = $('ai-toggle-btn'), log = $('ai-chat-messages');
    const form = $('ai-chat-input-area'), input = $('ai-user-input'), send = $('ai-send-btn');
    const code = document.querySelector('textarea#code'), output = $('output');
    const storeKey = 'pls_ai_chat_v1';
    const limit = 30;
    let history = [];
    let pending = null;
    let lastRun = null;
    try {
        const saved = JSON.parse(sessionStorage.getItem(storeKey));
        if (Array.isArray(saved)) history = saved.filter(item => ['user', 'assistant'].includes(item?.role) && typeof item.content === 'string');
    } catch {}

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function button(text, className, action) {
        const node = element('button', className, text);
        node.type = 'button';
        node.addEventListener('click', action);
        return node;
    }

    // Ответ модели выводится только текстовыми узлами, HTML из него не исполняется.
    function inline(text, target) {
        let start = 0;
        for (const match of text.matchAll(/`[^`]+`|\*\*[^*]+\*\*/g)) {
            target.append(text.slice(start, match.index));
            const part = match[0];
            target.append(part[0] === '`' ? element('code', '', part.slice(1, -1)) : element('strong', '', part.slice(2, -2)));
            start = match.index + part.length;
        }
        target.append(text.slice(start));
    }
    function codeBlock(source, language) {
        const box = element('div', 'ai-code'), pre = element('pre'), actions = element('div', 'ai-code-actions');
        const body = element('code');
        const python = /^(python|py|python3)$/i.test(language);
        if (python && window.highlightPython) window.highlightPython(source, body);
        else body.textContent = source;
        pre.append(body);
        pre.tabIndex = 0;
        const copy = button(t('Көшіру', 'Копировать'), '', async () => {
            try {
                await navigator.clipboard.writeText(source);
                copy.textContent = t('Көшірілді', 'Скопировано');
            } catch { copy.textContent = t('Көшіру мүмкін болмады', 'Не удалось скопировать'); }
            setTimeout(() => { copy.textContent = t('Көшіру', 'Копировать'); }, 1800);
        });
        actions.append(copy);
        if (python && code) {
            let before = null;
            const insertLabel = t('Редакторға қою', 'В редактор');
            const insert = button(insertLabel, '', () => {
                const next = before ?? source;
                before = before === null ? code.value : null;
                code.value = next;
                code.dispatchEvent(new Event('input', {bubbles: true}));
                insert.textContent = before === null ? insertLabel : t('Менің кодымды қайтару', 'Вернуть мой код');
            });
            actions.append(insert);
        }
        box.append(pre, actions);
        return box;
    }
    function render(text, target) {
        target.textContent = '';
        const lines = text.replace(/\r/g, '').split('\n');
        let paragraph = null, list = null;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const fence = line.match(/^\s*```\s*(\w*)/), item = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/), heading = line.match(/^#{1,6}\s+(.*)/);
            if (fence) {
                const source = [];
                while (++i < lines.length && !/^\s*```/.test(lines[i])) source.push(lines[i]);
                target.append(codeBlock(source.join('\n'), fence[1]));
                paragraph = list = null;
            } else if (item) {
                const tag = item[1] ? 'ol' : 'ul';
                if (list?.localName !== tag) {
                    list = element(tag);
                    if (item[1]) list.start = Number(item[1]);
                    target.append(list);
                }
                const row = element('li');
                inline(item[2], row);
                list.append(row);
                paragraph = null;
            } else if (heading) {
                const title = element('p');
                title.append(element('strong', '', heading[1].replace(/\*\*/g, '')));
                target.append(title);
                paragraph = list = null;
            } else if (!line.trim()) {
                paragraph = null;
            } else {
                if (paragraph) paragraph.append(document.createElement('br'));
                else { paragraph = element('p'); target.append(paragraph); list = null; }
                inline(line, paragraph);
            }
        }
    }

    function addMessage(role, text) {
        const node = element('div', role === 'user' ? 'ai-message ai-message-user' : 'ai-message');
        if (role === 'user') node.textContent = text;
        else render(text, node);
        log.append(node);
        return node;
    }
    const scrollDown = () => { log.scrollTop = log.scrollHeight; };
    function save() {
        history = history.slice(-limit);
        try { sessionStorage.setItem(storeKey, JSON.stringify(history)); } catch {}
    }

    function quickQuestions() {
        const box = element('div', 'ai-quick');
        const items = code
            ? [[t('Кодымды түсіндір', 'Объясни мой код'), 'explain'], [t('Кеңес бер', 'Дай подсказку'), 'hint'], [t('Шешімімді тексер', 'Проверь моё решение'), 'review']]
            : [[t('Python үйренуді неден бастаймын?', 'С чего начать учить Python?'), 'ask'], [t('Маған шағын тапсырма бер', 'Придумай мне маленькое задание'), 'ask']];
        for (const [label, mode] of items) box.append(button(label, '', () => ask(label, mode)));
        return box;
    }
    function draw() {
        log.textContent = '';
        addMessage('assistant', code
            ? t('Сабақты, кодыңызды және соңғы нәтижені көріп тұрмын. Не түсініксіз?', 'Я вижу урок, ваш код и последний результат. Что непонятно?')
            : t('Python бойынша сұрағыңызды жазыңыз.', 'Задайте вопрос о Python.'));
        for (const item of history) addMessage(item.role, item.content);
        log.append(quickQuestions());
        $('ai-clear-btn').hidden = !history.length;
        scrollDown();
    }

    function lessonContext() {
        const context = {page: location.pathname.replace(/\/$/, '')};
        const task = document.querySelector('.course-practice');
        if (task) {
            const copy = task.cloneNode(true);
            copy.querySelectorAll('.editor-container, .btn-row, .editor-drafts, .hint, .course-output-label, #output, details, label, script, form, svg').forEach(node => node.remove());
            context.task = copy.textContent.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
        }
        if (code) context.code = code.value;
        if (lastRun && output) {
            context.output = (code && lastRun.source !== code.value ? t('(код содан бері өзгерді)\n', '(код с тех пор изменился)\n') : '') + output.textContent;
        }
        return context;
    }
    function setBusy(busy) {
        const label = busy ? t('Тоқтату', 'Стоп') : t('Жіберу', 'Отправить');
        send.lastChild.textContent = ' ' + label;
        send.setAttribute('aria-label', label);
        send.classList.toggle('is-stop', busy);
        log.setAttribute('aria-busy', String(busy));
        log.querySelectorAll('.ai-quick button').forEach(node => { node.disabled = busy; });
    }

    async function ask(message, mode = 'ask') {
        if (pending) return;
        log.querySelector('.ai-quick')?.remove();
        const sent = history.slice(-10);
        addMessage('user', message);
        const reply = addMessage('assistant', t('Жауап дайындалып жатыр…', 'Готовлю ответ…'));
        reply.classList.add('ai-waiting');
        scrollDown();
        const controller = pending = new AbortController();
        setBusy(true);
        let answer = '', problem = '';
        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({message, mode, history: sent, context: lessonContext()}),
                signal: controller.signal
            });
            const data = await response.json();
            answer = response.ok && typeof data.response === 'string' ? data.response : '';
            problem = answer ? '' : data.error || t('Жауап алу мүмкін болмады. Қайта көріңіз.', 'Не удалось получить ответ. Попробуйте ещё раз.');
        } catch (error) {
            problem = error.name === 'AbortError' ? t('Тоқтатылды.', 'Остановлено.')
                : t('Байланыс қатесі. Қайта көріңіз.', 'Не удалось подключиться. Попробуйте ещё раз.');
        }
        pending = null;
        reply.classList.remove('ai-waiting');
        if (answer) {
            render(answer, reply);
            history.push({role: 'user', content: message}, {role: 'assistant', content: answer});
            save();
            $('ai-clear-btn').hidden = false;
            log.append(quickQuestions());
            // Длинный ответ удобнее читать с начала.
            log.scrollTop = Math.min(log.scrollHeight, reply.offsetTop - log.offsetTop - 60);
        } else {
            reply.textContent = problem;
            reply.append(element('br'), button(t('Қайталау', 'Повторить'), 'ai-retry', () => {
                reply.previousElementSibling?.remove();
                reply.remove();
                ask(message, mode);
            }));
            scrollDown();
        }
        setBusy(false);
    }

    function setChat(open, focus = true) {
        chat.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        if (open) scrollDown();
        if (focus) (open ? input : toggle).focus();
    }
    toggle.addEventListener('click', () => setChat(chat.hidden));
    $('ai-close-btn').addEventListener('click', () => setChat(false));
    $('ai-clear-btn').addEventListener('click', () => {
        if (pending) return;
        history = [];
        save();
        draw();
        input.focus();
    });
    chat.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        setChat(false);
    });

    function fit() {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight + 2, 130) + 'px';
        input.style.overflowY = input.scrollHeight > 130 ? 'auto' : 'hidden';
    }
    input.addEventListener('input', fit);
    input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        if (!pending) form.requestSubmit();
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (pending) return pending.abort();
        const message = input.value.trim();
        if (!message) return;
        input.value = '';
        fit();
        ask(message);
    });

    // После ошибки в программе под результатом появляется кнопка разбора.
    const explain = button(t('Қатені көмекшімен талдау', 'Разобрать ошибку с помощником'), 'btn-clear ai-explain', () => {
        setChat(true);
        ask(t('Қатемді түсіндір', 'Объясни мою ошибку'), 'error');
    });
    explain.hidden = true;
    output?.after(explain);
    document.addEventListener('python:start', () => { explain.hidden = true; });
    document.addEventListener('python:finish', event => {
        lastRun = event.detail;
        explain.hidden = !event.detail.error || event.detail.stopped;
    });
    if (output) new MutationObserver(() => {
        if (!output.classList.contains('error')) explain.hidden = true;
    }).observe(output, {attributes: true, attributeFilter: ['class']});

    draw();
})();
