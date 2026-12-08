(function initDriverRegister() {
    const form = document.getElementById('driverRegisterForm');
    const statusEl = document.getElementById('registerStatus');

    function showStatus(message, isError = false) {
        if (!statusEl) return;
        statusEl.textContent = message;
        statusEl.className = isError
            ? 'text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 block'
            : 'text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 block';
    }

    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const password = form.querySelector('[name="password"]')?.value || '';
        const confirmPassword = form.querySelector('[name="confirmPassword"]')?.value || '';

        if (password !== confirmPassword) {
            showStatus('Passwords do not match. Please re-enter both password fields.', true);
            return;
        }

        const formData = new FormData(form);
        formData.set('role', 'driver');

        const submitBtn = form.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Creating Responder Account...';
        }

        try {
            const res = await fetch('/api/auth/driver/register', {
                method: 'POST',
                body: formData
            });

            const contentType = res.headers.get('content-type') || '';
            const data = contentType.includes('application/json')
                ? await res.json()
                : { error: await res.text() };

            if (!res.ok) {
                throw new Error(data.error || data.message || `Registration failed (HTTP ${res.status}).`);
            }

            if (data.user) {
                localStorage.setItem('lifeflowUser', JSON.stringify(data.user));
            }

            showStatus('Responder account created! Opening driver console...');
            setTimeout(() => {
                window.location.href = '/driver.html';
            }, 600);
        } catch (err) {
            showStatus(err.message || 'Network error while registering responder.', true);
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalBtnText || 'Create Responder Account & Open Console 🚑';
            }
        }
    });
})();