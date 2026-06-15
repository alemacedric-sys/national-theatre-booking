/**
 * Shared utilities: API wrapper, current-user state, navbar rendering.
 * Loaded on every page before page-specific scripts.
 */

const API_BASE = '/api';

/**
 * Wrapper around fetch that:
 * - Sends/receives cookies (for JWT auth)
 * - Parses JSON responses
 * - Throws an Error with the server's error message on non-2xx responses
 */
async function apiRequest(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

  let data;
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const message =
      (data.errors && data.errors.map((e) => e.msg).join(' ')) ||
      data.error ||
      `Request failed with status ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

/** Fetches the current logged-in user, or null if not authenticated. */
async function getCurrentUser() {
  try {
    const { user } = await apiRequest('/auth/me');
    return user;
  } catch {
    return null;
  }
}

/** Renders the shared navbar into #navbar, adapting links to the user's role. */
async function renderNavbar() {
  const navEl = document.getElementById('navbar');
  if (!navEl) return;

  const user = await getCurrentUser();

  let links = `<a href="/index.html">Events</a>`;

  if (user) {
    links += `<a href="/my-bookings.html">My Bookings</a>`;
    if (user.role === 'admin' || user.role === 'manager') {
      links += `<a href="/dashboard.html">Dashboard</a>`;
      links += `<a href="/manage-events.html">Manage Events</a>`;
    }
    if (user.role === 'admin') {
      links += `<a href="/manage-users.html">Users</a>`;
    }
    links += `<span class="role-badge">${user.role}</span>`;
    links += `<span class="text-muted">${user.name}</span>`;
    links += `<button id="logoutBtn">Logout</button>`;
  } else {
    links += `<a href="/login.html">Login</a>`;
    links += `<a href="/register.html">Register</a>`;
  }

  navEl.innerHTML = `
    <div class="container">
      <a href="/index.html" class="navbar-brand">National Theatre</a>
      <div class="navbar-links">${links}</div>
    </div>
  `;

  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await apiRequest('/auth/logout', { method: 'POST' });
      window.location.href = '/index.html';
    });
  }

  return user;
}

/** Redirects to login if not authenticated. Returns the user if authenticated. */
async function requireAuth(allowedRoles = null) {
  const user = await getCurrentUser();
  if (!user) {
    window.location.href = '/login.html';
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    window.location.href = '/index.html';
    return null;
  }
  return user;
}

/** Shows an alert message in the given container element. */
function showAlert(container, message, type = 'error') {
  container.innerHTML = `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
}

/** Basic HTML escaping for user-supplied text rendered into the DOM. */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Formats a number as Ugandan Shillings. */
function formatUGX(amount) {
  return 'UGX ' + Number(amount).toLocaleString('en-UG', { maximumFractionDigits: 0 });
}

/** Formats an ISO date string for display. */
function formatDateTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString('en-GB', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
