/**
 * Shared UI behaviour: bottom sheets (<dialog>), confirmation for destructive
 * forms, toasts. No hover-only interactions anywhere.
 */
import { h, icon, qs, qsa } from './dom.js';
import { reducedMotion } from './motion.js';

export function toast(message, { type = 'ok', action = null, timeout = 3500 } = {}) {
    const host = qs('#toasts');
    if (!host) return;
    const iconName = type === 'bad' ? 'warning' : type === 'warn' ? 'warning' : 'check';
    const node = h('div', { class: `toast toast--${type}` }, icon(iconName), h('span', { text: message }));
    if (action) {
        node.append(h('button', { type: 'button', class: 'btn btn--sm btn--ghost', onClick: () => { action.run(); dismiss(node); } }, action.label));
    }
    host.append(node);
    if (timeout) setTimeout(() => dismiss(node), timeout);
    return node;
}

function dismiss(node) {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 220);
}

export function openSheet(id) {
    const dialog = document.getElementById(id);
    if (dialog && !dialog.open) dialog.showModal();
    return dialog;
}

export function closeSheet(dialog) {
    if (dialog?.open) dialog.close();
}

/** Promise-based confirmation using the shared confirm sheet. */
export function confirmAction(message, { confirmLabel = 'Confirm' } = {}) {
    const dialog = document.getElementById('confirm-sheet');
    if (!dialog) return Promise.resolve(window.confirm(message));
    qs('[data-confirm-message]', dialog).textContent = message;
    const ok = qs('[data-confirm-ok]', dialog);
    const cancel = qs('[data-confirm-cancel]', dialog);
    ok.textContent = confirmLabel;
    return new Promise((resolve) => {
        const finish = (result) => {
            ok.removeEventListener('click', onOk);
            cancel.removeEventListener('click', onCancel);
            dialog.removeEventListener('close', onClose);
            closeSheet(dialog);
            resolve(result);
        };
        const onOk = () => finish(true);
        const onCancel = () => finish(false);
        const onClose = () => finish(false);
        ok.addEventListener('click', onOk);
        cancel.addEventListener('click', onCancel);
        dialog.addEventListener('close', onClose);
        dialog.showModal();
        cancel.focus();
    });
}

/**
 * Numbers marked data-countup="1234" count up from 0 when they scroll into view.
 * The server already renders the final value, so nothing breaks without JS or with
 * reduced motion (where the animation is skipped; see lib/motion.js).
 */
export function initCountUp(root = document) {
    const nodes = qsa('[data-countup]', root);
    if (!nodes.length || reducedMotion()) return;
    const format = new Intl.NumberFormat('en-US');
    const run = (el) => {
        const target = Number(el.dataset.countup);
        if (!Number.isFinite(target) || target <= 0) return;
        const start = performance.now();
        const duration = Math.min(1200, 500 + target * 2);
        const step = (now) => {
            const t = Math.min(1, (now - start) / duration);
            el.textContent = format.format(Math.round(target * (1 - (1 - t) ** 3)));
            if (t < 1) requestAnimationFrame(step);
        };
        el.textContent = '0';
        requestAnimationFrame(step);
    };
    if (typeof IntersectionObserver !== 'function') return nodes.forEach(run);
    const io = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            io.unobserve(entry.target);
            run(entry.target);
        }
    });
    nodes.forEach((n) => io.observe(n));
}

export function initUi() {
    // Sheets: open / close / tap backdrop to close.
    document.addEventListener('click', (event) => {
        const opener = event.target.closest('[data-open-sheet]');
        if (opener) {
            event.preventDefault();
            openSheet(opener.dataset.openSheet);
            return;
        }
        const closer = event.target.closest('[data-close-sheet]');
        if (closer) {
            closeSheet(closer.closest('dialog'));
            return;
        }
        if (event.target instanceof HTMLDialogElement && event.target.classList.contains('sheet')) {
            const rect = event.target.getBoundingClientRect();
            const inside = event.clientY >= rect.top && event.clientY <= rect.bottom && event.clientX >= rect.left && event.clientX <= rect.right;
            if (!inside) closeSheet(event.target);
        }
    });

    // Confirmation only for destructive actions: forms marked data-confirm.
    document.addEventListener('submit', async (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.dataset.confirm || form.dataset.confirmed === '1') return;
        event.preventDefault();
        if (await confirmAction(form.dataset.confirm, { confirmLabel: form.dataset.confirmLabel || 'Delete' })) {
            form.dataset.confirmed = '1';
            form.requestSubmit();
        }
    });

    // Reopen a bottom sheet whose form came back with validation errors.
    qsa('[data-reopen-sheet]').forEach((node) => openSheet(node.dataset.reopenSheet));

    initCountUp();

    // Server flash toasts fade out on their own.
    qsa('[data-autohide]').forEach((node) => setTimeout(() => dismiss(node), 4000));

    // Instant theme / motion preview on the Me screen (the forms still save server-side).
    for (const name of ['theme', 'motion']) {
        qsa(`input[name="${name}"]`).forEach((input) =>
            input.addEventListener('change', () => {
                document.documentElement.dataset[name] = input.value;
            }),
        );
    }

    initGoalFields();
}

/**
 * Profile forms: show only the fields of the chosen goal (surplus for lean bulk; deficit and
 * goal weight for fat loss). Without JavaScript every field stays visible.
 */
function initGoalFields() {
    qsa('[data-goal-picker]').forEach((picker) => {
        const form = picker.closest('form');
        const sync = () => {
            const goal = qs('input[name="goal"]:checked', picker)?.value;
            qsa('[data-goal-field]', form).forEach((field) => { field.hidden = goal !== undefined && field.dataset.goalField !== goal; });
        };
        picker.addEventListener('change', sync);
        sync();
    });
}
