(() => {
  const form = document.getElementById('launch-notify-form');
  if (!form) return;
  const status = document.getElementById('launch-notify-status');
  const submit = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    submit.disabled = true;
    status.textContent = 'Sending your request…';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'compass-launch-notification',
          email: form.elements.email.value,
          consent: form.elements.consent.checked,
          website: form.elements.website.value
        })
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) throw new Error(result.message || 'Unable to send your request.');
      status.textContent = 'Thank you. We have received your request to be notified when Compass launches.';
      form.reset();
    } catch (error) {
      status.textContent = 'Your request could not be sent. Please try again, or manually email enquire@theevolvefoundation.com with the subject Compass launch notification.';
    } finally {
      submit.disabled = false;
    }
  });
})();
