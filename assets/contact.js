// Contact page: send the message without leaving the page.
(() => {
  const form = document.getElementById('contact');
  if (!form) return;
  form.noValidate = true; // an empty box just gets focus, no browser warning
  const box = form.elements.message, email = form.elements.email, button = form.querySelector('button'),
        status = form.querySelector('.contact-status');

  const reset = () => {
    if (button.textContent === 'Sent') { button.textContent = 'Send'; button.disabled = false; }
    status.textContent = '';
  };
  box.addEventListener('input', reset);
  email.addEventListener('input', reset);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!box.value.trim()) { box.focus(); return; }
    if (!email.value.trim() || !email.checkValidity()) {
      email.focus(); status.textContent = 'Please add your email.'; return;
    }
    if (form.elements.botcheck.checked) return;
    button.disabled = true; button.textContent = 'Sending';
    status.textContent = '';
    try {
      const data = Object.fromEntries(new FormData(form));
      delete data.botcheck;
      const r = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const j = await r.json();
      if (!r.ok || !j.success) throw new Error(j.message);
      box.value = '';
      button.textContent = 'Sent';
    } catch (err) {
      button.disabled = false; button.textContent = 'Send';
      status.textContent = 'That didn’t send. Please try again.';
    }
  });
})();
