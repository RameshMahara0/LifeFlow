(function initDriverLogin() {
    const form = document.getElementById('driverLoginForm');
    const statusEl = document.getElementById('driverLoginStatus');

    function showStatus(message, isError = false) {
        if (!statusEl) return;
        statusEl.textContent = message;
        statusEl.className = isError
            ? 'text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 block'
            : 'text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2 block';
    }

    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const identifier = (
            form.querySelector('[name="identifier"]')?.value ||
            form.querySelector('[name="emailOrPhone"]')?.value ||
            ''
        ).trim();
        const password = form.querySelector('[name="password"]')?.value || '';
        const vehicleNumber = (form.querySelector('[name="vehicleNumber"]')?.value || '').trim().toUpperCase();

        if (!identifier || !password) {
            showStatus('Please enter your registered email/phone number and password.', true);
            return;
        }

        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Signing In...';
        }

        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier,
                    password,
                    role: 'driver',
                    vehicleNumber: vehicleNumber || undefined
                })
            });
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || data.message || 'Invalid driver credentials.');
            }

            const user = { ...(data.user || {}) };
            if (user.role !== 'driver') {
                throw new Error('This account is not registered as an ambulance driver.');
            }
            if (vehicleNumber) {
                user.vehicleNumber = vehicleNumber;
            }

            const serialized = JSON.stringify(user);

            // Clear stale request/driver keys so the newly signed-in driver always loads
            sessionStorage.removeItem('lifeflowActiveRequestId');
            localStorage.removeItem('lifeflowActiveRequestId');
            ['lifeflowUser', 'lifeflow_user', 'currentUser', 'user', 'lifeflow_driver'].forEach((k) => {
                localStorage.removeItem(k);
            });

            sessionStorage.setItem('lifeflow_tab_driver_user', serialized);
            localStorage.setItem('lifeflow_driver_user', serialized);
            localStorage.setItem('lifeflowUser', serialized);

            showStatus('Responder sign-in verified! Opening driver console...');
            setTimeout(() => {
                window.location.href = '/driver.html';
            }, 500);
        } catch (err) {
            showStatus(err.message, true);
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Sign In as Ambulance Driver';
            }
        }
    });
})();