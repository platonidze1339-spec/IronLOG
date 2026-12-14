// =========================================================================
// НАВИГАЦИЯ
// =========================================================================

function renderActiveTab() {
  if (state.activeTab === 'workout') renderWorkoutScreen();
  if (state.activeTab === 'history') renderHistoryScreen();
  if (state.activeTab === 'progress') renderProgressScreen();
  if (state.activeTab === 'volume') renderVolumeScreen();
  if (state.activeTab === 'program') renderProgramScreen();
}

function switchTab(tabName) {
  if (state.activeTab !== tabName) window.scrollTo(0,0);
  state.activeTab = tabName;
  document.querySelectorAll('.tab-section').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.dataset.tab === tabName;
    btn.setAttribute('aria-current', active ? 'page' : 'false');
    btn.className = active
      ? 'nav-btn px-3 py-2 rounded-lg text-sm font-extrabold bg-[#b8ff3b] text-black transition-all'
      : 'nav-btn px-3 py-2 rounded-lg text-sm font-semibold text-zinc-400 hover:text-white transition-all';
  });

  document.querySelectorAll('.nav-btn-mobile').forEach(btn => {
    const active = btn.dataset.tab === tabName;
    btn.setAttribute('aria-current', active ? 'page' : 'false');
    btn.className = active
      ? 'nav-btn-mobile flex flex-col items-center justify-center gap-1 text-[10px] font-extrabold text-[#b8ff3b] transition'
      : 'nav-btn-mobile flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-zinc-500 hover:text-zinc-300 transition';
  });

  renderActiveTab();
}
