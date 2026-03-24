const state = {
  token: localStorage.getItem('trendpilot_token') || '',
  user: null,
  plans: {},
  trackers: [],
  insights: [],
  metrics: null,
  trackerLimit: 0,
  trackerCount: 0,
  authMode: 'login',
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const els = {
  marketingView: $('#marketing-view'),
  appView: $('#app-view'),
  pricingMarketing: $('#marketing-pricing'),
  welcomeText: $('#welcome-text'),
  currentPlanPill: $('#current-plan-pill'),
  tabs: $$('.tab'),
  tabPanels: {
    overview: $('#overview-tab'),
    trackers: $('#trackers-tab'),
    insights: $('#insights-tab'),
    billing: $('#billing-tab'),
  },
  overviewMetrics: $('#overview-metrics'),
  trackersList: $('#trackers-list'),
  insightsList: $('#insights-list'),
  trackerForm: $('#tracker-form'),
  trackerLimitNote: $('#tracker-limit-note'),
  billingPlans: $('#billing-plans'),
  logoutBtn: $('#logout-btn'),
  authModal: $('#auth-modal'),
  closeAuthModal: $('#close-auth-modal'),
  authForm: $('#auth-form'),
  authTitle: $('#auth-title'),
  authName: $('#auth-name'),
  authSubmitBtn: $('#auth-submit-btn'),
  switchAuthMode: $('#switch-auth-mode'),
  toast: $('#toast'),
  navLoginBtn: $('#nav-login-btn'),
  navStartBtn: $('#nav-start-btn'),
  heroStartBtn: $('#hero-start-btn'),
  heroDemoBtn: $('#hero-demo-btn'),
};

const api = async (path, options = {}) => {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || 'Something went wrong.');
  }

  return payload;
};

const showToast = (message, type = 'success') => {
  els.toast.textContent = message;
  els.toast.className = `toast ${type}`;
  els.toast.classList.remove('hidden');

  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2600);
};

const setAuthMode = (mode) => {
  state.authMode = mode;
  const isSignup = mode === 'signup';

  els.authTitle.textContent = isSignup ? 'Create Workspace' : 'Welcome Back';
  els.authSubmitBtn.textContent = isSignup ? 'Create Account' : 'Sign In';
  els.authName.classList.toggle('hidden', !isSignup);
  els.authName.required = isSignup;

  els.switchAuthMode.innerHTML = isSignup
    ? 'Already have an account? <button type="button" id="auth-mode-switch">Sign In</button>'
    : 'New to TrendPilot? <button type="button" id="auth-mode-switch">Create account</button>';

  const modeSwitch = $('#auth-mode-switch');
  modeSwitch.addEventListener('click', () => setAuthMode(isSignup ? 'login' : 'signup'));
};

const openAuthModal = (mode = 'login') => {
  setAuthMode(mode);
  els.authModal.classList.remove('hidden');
};

const closeAuthModal = () => {
  els.authModal.classList.add('hidden');
  els.authForm.reset();
};

const renderMarketingPricing = () => {
  const cards = Object.entries(state.plans).map(([planKey, plan]) => {
    const priceLabel = plan.price === 0 ? '$0' : `$${plan.price}`;
    return `
      <article class="price-card">
        <div>
          <h3>${plan.name}</h3>
          <div class="price-row">
            <span class="price">${priceLabel}</span>
            <span class="price-meta">/month</span>
          </div>
          <p class="hint">${plan.description}</p>
        </div>
        <ul>
          ${plan.features.map((feature) => `<li>${feature}</li>`).join('')}
        </ul>
        <button class="btn ${planKey === 'free' ? 'ghost' : 'primary'}" data-launch-plan="${planKey}">
          ${planKey === 'free' ? 'Start Free' : `Choose ${plan.name}`}
        </button>
      </article>
    `;
  }).join('');

  els.pricingMarketing.innerHTML = cards;
  $$('[data-launch-plan]').forEach((btn) => {
    btn.addEventListener('click', () => openAuthModal('signup'));
  });
};

const renderOverview = () => {
  const metrics = state.metrics || {
    activeTrackers: 0,
    trackerLimit: 0,
    avgScore: 0,
    avgMomentum: 0,
    highPriority: 0,
    plan: state.user?.plan || 'free',
  };

  els.overviewMetrics.innerHTML = `
    <article class="metric-tile">
      <div class="label">Active Trackers</div>
      <div class="value">${metrics.activeTrackers}</div>
    </article>
    <article class="metric-tile">
      <div class="label">Tracker Capacity</div>
      <div class="value">${metrics.activeTrackers}/${metrics.trackerLimit}</div>
    </article>
    <article class="metric-tile">
      <div class="label">Avg Trend Score</div>
      <div class="value">${metrics.avgScore}</div>
    </article>
    <article class="metric-tile">
      <div class="label">Avg Momentum</div>
      <div class="value">${metrics.avgMomentum > 0 ? '+' : ''}${metrics.avgMomentum}%</div>
    </article>
    <article class="metric-tile">
      <div class="label">High Priority Signals</div>
      <div class="value">${metrics.highPriority}</div>
    </article>
    <article class="metric-tile">
      <div class="label">Current Plan</div>
      <div class="value" style="text-transform: capitalize;">${metrics.plan}</div>
    </article>
  `;
};

const renderTrackers = () => {
  els.trackerLimitNote.textContent = `Usage: ${state.trackerCount}/${state.trackerLimit} trackers`;

  if (state.trackers.length === 0) {
    els.trackersList.innerHTML = '<p class="hint">No trackers yet. Add your first keyword above.</p>';
    return;
  }

  els.trackersList.innerHTML = state.trackers.map((tracker) => `
    <article class="row-card">
      <div class="row-main">
        <div class="row-title">${tracker.keyword}</div>
        <div class="row-sub">${tracker.platform} | ${tracker.region} | ${tracker.sentiment_target}</div>
      </div>
      <div class="row-actions">
        <button class="btn danger small" data-delete-tracker="${tracker.id}">Delete</button>
      </div>
    </article>
  `).join('');

  $$('[data-delete-tracker]').forEach((button) => {
    button.addEventListener('click', () => deleteTracker(Number(button.dataset.deleteTracker)));
  });
};

const badgeClass = (urgency) => {
  if (urgency === 'High') return 'high';
  if (urgency === 'Medium') return 'medium';
  return 'low';
};

const renderInsights = () => {
  if (state.insights.length === 0) {
    els.insightsList.innerHTML = '<p class="hint">No insights yet. Add trackers to generate AI signal narratives.</p>';
    return;
  }

  els.insightsList.innerHTML = state.insights.map((insight) => `
    <article class="row-card">
      <div class="row-main">
        <div class="row-title">${insight.keyword} <span class="badge ${badgeClass(insight.urgency)}">${insight.urgency}</span></div>
        <div class="row-sub">${insight.platform} | ${insight.region} | Score ${insight.score} | Momentum ${insight.momentum > 0 ? '+' : ''}${insight.momentum}%</div>
        <div class="row-sub">${insight.narrative}</div>
      </div>
    </article>
  `).join('');
};

const renderBilling = () => {
  els.billingPlans.innerHTML = Object.entries(state.plans).map(([key, plan]) => {
    const isCurrent = state.user?.plan === key;
    return `
      <article class="price-card ${isCurrent ? 'current' : ''}">
        <div>
          <h3>${plan.name}</h3>
          <div class="price-row">
            <span class="price">${plan.price === 0 ? '$0' : `$${plan.price}`}</span>
            <span class="price-meta">/month</span>
          </div>
          <p class="hint">${plan.description}</p>
        </div>
        <ul>${plan.features.map((feature) => `<li>${feature}</li>`).join('')}</ul>
        <button class="btn ${isCurrent ? 'ghost' : 'primary'}" data-plan-upgrade="${key}" ${isCurrent ? 'disabled' : ''}>
          ${isCurrent ? 'Current Plan' : `Upgrade to ${plan.name}`}
        </button>
      </article>
    `;
  }).join('');

  $$('[data-plan-upgrade]').forEach((button) => {
    button.addEventListener('click', () => upgradePlan(button.dataset.planUpgrade));
  });
};

const switchTab = (tabKey) => {
  els.tabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === tabKey));
  Object.entries(els.tabPanels).forEach(([key, panel]) => {
    panel.classList.toggle('hidden', key !== tabKey);
  });
};

const setAuthenticatedView = (isAuthed) => {
  els.marketingView.classList.toggle('hidden', isAuthed);
  els.appView.classList.toggle('hidden', !isAuthed);
};

const syncUserUI = () => {
  if (!state.user) return;

  const planName = state.plans[state.user.plan]?.name || state.user.plan;
  els.welcomeText.textContent = `${state.user.name} | ${state.user.email}`;
  els.currentPlanPill.textContent = `${planName} Plan`;
};

const refreshData = async () => {
  const [me, trackerRes, insightRes, summaryRes] = await Promise.all([
    api('/api/auth/me'),
    api('/api/trackers'),
    api('/api/insights'),
    api('/api/analytics/summary'),
  ]);

  state.user = me.user;
  state.plans = me.plans || state.plans;
  state.trackerLimit = me.trackerLimit;
  state.trackerCount = me.trackerCount;
  state.trackers = trackerRes.trackers;
  state.insights = insightRes.insights;
  state.metrics = summaryRes.metrics;

  syncUserUI();
  renderOverview();
  renderTrackers();
  renderInsights();
  renderBilling();
};

const bootstrap = async () => {
  try {
    const plansRes = await api('/api/plans');
    state.plans = plansRes.plans;
    renderMarketingPricing();

    if (state.token) {
      await refreshData();
      setAuthenticatedView(true);
    } else {
      setAuthenticatedView(false);
    }
  } catch (error) {
    setAuthenticatedView(false);
    showToast(error.message, 'error');
  }
};

const authenticate = async (event) => {
  event.preventDefault();

  const formData = new FormData(els.authForm);
  const payload = {
    email: String(formData.get('email') || '').trim(),
    password: String(formData.get('password') || '').trim(),
  };

  if (state.authMode === 'signup') {
    payload.name = String(formData.get('name') || '').trim();
  }

  const endpoint = state.authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';

  try {
    const data = await api(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    state.token = data.token;
    state.user = data.user;
    state.plans = data.plans || state.plans;
    state.trackerLimit = data.limits || state.trackerLimit;

    localStorage.setItem('trendpilot_token', state.token);

    closeAuthModal();
    await refreshData();
    setAuthenticatedView(true);
    showToast(state.authMode === 'signup' ? 'Workspace created successfully.' : 'Welcome back.');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const logout = () => {
  state.token = '';
  state.user = null;
  state.trackers = [];
  state.insights = [];
  state.metrics = null;

  localStorage.removeItem('trendpilot_token');
  setAuthenticatedView(false);
  showToast('Logged out.');
};

const createTracker = async (event) => {
  event.preventDefault();

  const formData = new FormData(els.trackerForm);
  const payload = {
    keyword: String(formData.get('keyword') || '').trim(),
    platform: String(formData.get('platform') || '').trim(),
    region: String(formData.get('region') || '').trim(),
    sentimentTarget: String(formData.get('sentimentTarget') || '').trim(),
  };

  try {
    await api('/api/trackers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    els.trackerForm.reset();
    await refreshData();
    showToast('Tracker added.');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const deleteTracker = async (id) => {
  try {
    await api(`/api/trackers/${id}`, { method: 'DELETE' });
    await refreshData();
    showToast('Tracker removed.');
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const upgradePlan = async (plan) => {
  try {
    const response = await api('/api/billing/subscribe', {
      method: 'POST',
      body: JSON.stringify({ plan }),
    });

    state.user = response.user;
    state.trackerLimit = response.trackerLimit;

    await refreshData();
    showToast(response.message);
  } catch (error) {
    showToast(error.message, 'error');
  }
};

const bindEvents = () => {
  els.navLoginBtn.addEventListener('click', () => openAuthModal('login'));
  els.navStartBtn.addEventListener('click', () => openAuthModal('signup'));
  els.heroStartBtn.addEventListener('click', () => openAuthModal('signup'));
  els.heroDemoBtn.addEventListener('click', () => {
    document.getElementById('pricing-preview').scrollIntoView({ behavior: 'smooth' });
  });

  els.closeAuthModal.addEventListener('click', closeAuthModal);
  els.authModal.addEventListener('click', (event) => {
    if (event.target === els.authModal) closeAuthModal();
  });

  els.authForm.addEventListener('submit', authenticate);
  els.logoutBtn.addEventListener('click', logout);
  els.trackerForm.addEventListener('submit', createTracker);

  els.tabs.forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
};

bindEvents();
bootstrap();
