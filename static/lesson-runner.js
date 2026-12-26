/* Общий запуск кода для уроков с обычным редактором. */
(() => {
    'use strict';
    const t = window.courseText;
    const code = document.getElementById('code'), output = document.getElementById('output');
    const run = document.getElementById('run-btn'), clear = document.getElementById('clear-btn'), restore = document.getElementById('restore-btn');
    const starter = code.defaultValue, initialOutput = output.textContent, runLabel = run.textContent;
    let tabLeavesEditor = false;

    async function runCode() {
        if (run.disabled) return;
        run.disabled = true;
        run.textContent = t('Іске қосылуда…', 'Выполняется…');
        output.classList.remove('error');
        output.textContent = '';
        try {
            await window.PythonRuntime.run(code.value, text => { output.textContent += text; });
            if (!output.textContent) output.textContent = t('Код орындалды. Экранға еш мән шықпады.', 'Код выполнен. Программа ничего не вывела.');
        } catch (error) {
            output.classList.add('error');
            output.textContent += (output.textContent ? '\n' : '') + t('Қате: ', 'Ошибка: ') + String(error);
        } finally {
            run.disabled = false;
            run.textContent = runLabel;
        }
    }
    function clearOutput() {
        output.classList.remove('error');
        output.textContent = initialOutput;
    }
    run.addEventListener('click', runCode);
    clear.addEventListener('click', clearOutput);
    restore.addEventListener('click', () => {
        code.value = starter;
        clearOutput();
        code.focus();
    });
    code.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            runCode();
        } else if (event.key === 'Escape') {
            tabLeavesEditor = true;
        } else if (event.key === 'Tab' && !event.shiftKey && !tabLeavesEditor) {
            event.preventDefault();
            code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end');
            code.dispatchEvent(new Event('input', {bubbles: true}));
        }
    });
    code.addEventListener('blur', () => { tabLeavesEditor = false; });
})();
