(() => {
  const storageKey = 'hackscope-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let choice;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark') choice = saved;
  } catch {}
  const effective = () => choice || (system.matches ? 'dark' : 'light');
  function paint() {
    const theme = effective();
    root.dataset.theme = theme;
    document.getElementById('theme-toggle')?.setAttribute('aria-pressed',String(theme==='dark'));
  }
  paint();
  system.addEventListener('change',paint);
  document.addEventListener('DOMContentLoaded',()=>{
    const toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    paint();
    toggle.hidden = false;
    toggle.addEventListener('click',()=>{
      choice = effective()==='dark' ? 'light' : 'dark';
      try { localStorage.setItem(storageKey,choice); } catch {}
      paint();
    });
  },{once:true});
})();
