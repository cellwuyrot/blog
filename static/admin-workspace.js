(() => {
  'use strict';
  const sections = {
    overview: ['overview'],
    posts: ['publications', 'book'],
    blocks: ['copy', 'visual', 'about_photos'],
    settings: ['seo', 'contacts', 'spotify', 'media']
  };
  const sectionButtons = [...document.querySelectorAll('[data-section]')];
  const paneButtons = [...document.querySelectorAll('[data-pane]')];
  const workspaces = document.querySelectorAll('[data-workspace]');
  const subnavs = document.querySelectorAll('[data-subnav]');
  const selected = new Map();
  const period = document.getElementById('overview-period');
  const status = document.getElementById('overview-status');
  const total = document.getElementById('overview-total');
  const breakdown = document.getElementById('overview-breakdown');
  const analytics = document.getElementById('overview-analytics');
  const list = document.getElementById('overview-files');
  let pending;
  const format = new Intl.NumberFormat('ru-RU');

  async function loadOverview() {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    status.textContent = 'Загрузка…';
    list.replaceChildren();
    total.textContent = '—';
    breakdown.textContent = '';
    try {
      const response = await fetch('/api/admin/overview?days=' + period.value, {signal: controller.signal});
      if (!response.ok) throw new Error('Не удалось получить статистику.');
      const data = await response.json();
      if (controller.signal.aborted) return;
      total.textContent = format.format(data.total);
      breakdown.textContent = `Посты: ${format.format(data.totals.publication || 0)} · VPN: ${format.format(data.totals.vpn || 0)}`;
      const providers = [];
      if (data.analytics.ga) providers.push('Google Analytics');
      if (data.analytics.ym) providers.push('Яндекс Метрика');
      analytics.textContent = providers.length
        ? `${providers.join(' и ')}: счётчик настроен, импорт отчётов в мастерскую не подключён.`
        : 'Счётчик Google Analytics или Яндекс Метрики не настроен.';
      list.replaceChildren(...data.files.map(file => {
        const row = document.createElement('li');
        const name = document.createElement('span');
        const count = document.createElement('strong');
        name.textContent = `${file.name} · ${file.kind === 'vpn' ? 'VPN' : 'Пост'}`;
        count.textContent = format.format(file.count);
        row.append(name, count);
        return row;
      }));
      status.textContent = data.files.length ? '' : 'За этот период выдач не было.';
    } catch (error) {
      if (!controller.signal.aborted) status.textContent = error.message;
    }
  }

  function show(section, pane) {
    selected.set(section, pane);
    for (const button of sectionButtons) {
      if (button.dataset.section === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    for (const nav of subnavs) nav.hidden = nav.dataset.subnav !== section;
    for (const button of paneButtons) {
      const active = button.dataset.pane === pane;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    for (const workspace of workspaces) workspace.hidden = workspace.dataset.workspace !== pane;
    if (pane === 'overview') loadOverview();
  }

  function paneSection(pane) {
    return Object.keys(sections).find(section => sections[section].includes(pane));
  }

  for (const button of paneButtons) button.addEventListener('click', () => {
    const pane = button.dataset.pane;
    show(paneSection(pane), pane);
    history.replaceState(null, '', '#' + pane);
  });
  for (const button of sectionButtons) button.addEventListener('click', () => {
    const section = button.dataset.section;
    const pane = selected.get(section) || sections[section][0];
    if (pane === 'overview') {
      show(section, pane);
      history.replaceState(null, '', '#overview');
    } else {
      paneButtons.find(item => item.dataset.pane === pane).click();
    }
  });
  function restorePane() {
    const pane = location.hash.slice(1);
    const button = paneButtons.find(item => item.dataset.pane === pane);
    if (button) button.click();
    else show('overview', 'overview');
  }
  period.addEventListener('change', loadOverview);
  window.addEventListener('hashchange', restorePane);
  restorePane();
})();
