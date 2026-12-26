/* Подсветка Python, номера строк и автоотступ поверх обычного textarea#code. */
(() => {
    'use strict';
    const token = new RegExp([
        /(?<comment>#.*)/, /(?<string>(?:\b[rbfuRBFU]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))/,
        /(?<keyword>\b(?:and|as|assert|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b)/,
        /(?<constant>\b(?:True|False|None)\b)/,
        /(?<builtin>\b(?:abs|bool|dict|enumerate|float|input|int|len|list|max|min|print|range|reversed|round|set|sorted|str|sum|tuple|type|zip)\b(?=\s*\())/,
        /(?<number>\b\d[\d_]*(?:\.\d+)?\b)/
    ].map(part => part.source).join('|'), 'g');

    window.highlightPython = (source, target) => {
        target.textContent = '';
        let start = 0;
        for (const match of source.matchAll(token)) {
            const kind = Object.keys(match.groups).find(name => match.groups[name] !== undefined);
            const node = document.createElement('span');
            node.className = 'py-' + kind;
            node.textContent = match[0];
            target.append(source.slice(start, match.index), node);
            start = match.index + match[0].length;
        }
        target.append(source.slice(start));
    };
    document.querySelectorAll('.course-code code').forEach(node => {
        if (!node.childElementCount) window.highlightPython(node.textContent, node);
    });

    document.addEventListener('DOMContentLoaded', () => {
        const code = document.querySelector('textarea#code');
        if (!code) return;
        const frame = document.createElement('div'), gutter = document.createElement('div'), layer = document.createElement('pre'), text = document.createElement('code');
        frame.className = 'code-frame';
        gutter.className = 'code-gutter';
        layer.className = 'code-layer';
        gutter.setAttribute('aria-hidden', 'true');
        layer.setAttribute('aria-hidden', 'true');
        layer.append(text);
        code.before(frame);
        frame.append(layer, gutter, code);
        code.wrap = 'off';
        let badLine = 0, shown = null;

        function paint() {
            const value = code.value;
            if (value !== shown) {
                shown = value;
                window.highlightPython(value + '\n', text);
            }
            const count = value.split('\n').length;
            if (gutter.childElementCount !== count) {
                gutter.replaceChildren(...Array.from({length: count}, (_, i) => {
                    const line = document.createElement('span');
                    line.textContent = i + 1;
                    return line;
                }));
            }
            [...gutter.children].forEach((line, i) => line.classList.toggle('bad', i + 1 === badLine));
        }
        function scroll() {
            text.style.transform = `translate(${-code.scrollLeft}px, ${-code.scrollTop}px)`;
            gutter.style.setProperty('--shift', -code.scrollTop + 'px');
        }
        // Уроки меняют code.value из своих скриптов, событие input при этом не приходит.
        const native = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
        Object.defineProperty(code, 'value', {
            configurable: true,
            get() { return native.get.call(this); },
            set(next) { native.set.call(this, next); badLine = 0; paint(); scroll(); }
        });
        const setRange = code.setRangeText;
        code.setRangeText = function (...args) { setRange.apply(this, args); paint(); };
        code.addEventListener('input', () => { badLine = 0; paint(); scroll(); });
        code.addEventListener('scroll', scroll, {passive: true});
        document.addEventListener('python:start', () => { badLine = 0; paint(); });
        document.addEventListener('python:finish', event => {
            const {line, source} = event.detail;
            badLine = source === code.value && line ? line : 0;
            paint();
        });

        code.addEventListener('keydown', event => {
            if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            const before = code.value.slice(0, code.selectionStart).split('\n').pop();
            const indent = before.match(/^ */)[0] + (/:\s*(#.*)?$/.test(before) ? '    ' : '');
            if (!indent) return;
            event.preventDefault();
            // insertText сохраняет отмену через Ctrl+Z и вызывает input.
            if (!document.execCommand('insertText', false, '\n' + indent)) {
                code.setRangeText('\n' + indent, code.selectionStart, code.selectionEnd, 'end');
                code.dispatchEvent(new Event('input', {bubbles: true}));
            }
        });
        paint();
    }, {once: true});
})();
