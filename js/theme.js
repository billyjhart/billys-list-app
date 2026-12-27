// Runs before the page draws, so dark mode never flashes white.
try { const t = localStorage.getItem('lists-theme'); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; } catch {}
